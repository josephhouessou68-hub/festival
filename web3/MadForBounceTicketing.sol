// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";

/// Billets Mad For Bounce : 1 NFT (ERC-1155, id = catégorie) par billet, identifié par son numéro MDF-XXXXX.
/// Un wallet (compte utilisateur) peut détenir plusieurs billets. Non transférables.
contract MadForBounceTicketing is ERC1155, Ownable2Step, EIP712 {
    using ECDSA for bytes32;

    uint256 public constant TIER_REGULAR = 1;
    uint256 public constant TIER_PREMIUM = 2;
    uint256 public constant TIER_VIP = 3;
    uint256 public constant TIER_APEX_SALON = 4;
    uint256 public constant TIER_STAFF = 5;

    // Fenêtre initiale (Cotonou, WAT = UTC+1) : 19 août 2027 00:00 -> 22 août 2027 00:00
    uint256 public validFrom = 1818630000;
    uint256 public validUntil = 1818889200;

    uint256 public constant MAX_BATCH = 200;
    uint256 public constant MAX_SERIAL_LENGTH = 32;
    uint256 public constant MAX_GATE_ID_LENGTH = 32;
    uint256 public constant MAX_COOLDOWN = 1 days;

    struct TicketTier {
        string name;
        uint256 maxSupply;
        uint256 minted;
        bool isTransferable;
    }

    struct ScanLog {
        uint256 timestamp;
        string gateId;
        address scanner;
    }

    struct TicketInfo {
        string serialNumber; // ex. "MDF-A9X2K"
        address holder;      // wallet du compte utilisateur
        uint256 tierId;      // 1 REGULAR, 2 PREMIUM, 3 VIP, 4 APEX SALON, 5 STAFF
        bool isRegistered;
        bool isBlocked;
        uint256 scanCount;
        uint256 lastScanTime;
        string lastGateId;
    }

    bytes32 private constant SCAN_TYPEHASH =
        keccak256("ScanTicket(bytes32 serialHash,string gateId,uint256 nonce,uint256 deadline)");

    uint256 public antiPassbackCooldown = 0;

    mapping(uint256 => TicketTier) public tiers;
    mapping(bytes32 => TicketInfo) public tickets;          // clé = keccak256(serial)
    mapping(bytes32 => uint256) public nonces;
    mapping(bytes32 => ScanLog[]) private scanHistory;
    mapping(address => bool) public authorizedScanners;
    mapping(address => bool) public authorizedMinters;

    event TicketMinted(address indexed holder, string serialNumber, uint256 indexed tierId);
    event TicketScanned(
        address indexed holder, string serialNumber, uint256 tierId, string gateId, uint256 scanCount, uint256 timestamp
    );
    event TicketStatusChanged(string serialNumber, bool isBlocked);
    event ScannerUpdated(address indexed scanner, bool status);
    event MinterUpdated(address indexed minter, bool status);
    event AntiPassbackCooldownUpdated(uint256 secondsCooldown);
    event ValidWindowUpdated(uint256 validFrom, uint256 validUntil);

    modifier onlyScanner() {
        require(authorizedScanners[msg.sender], "Scanner non autorise");
        _;
    }

    modifier onlyMinter() {
        require(msg.sender == owner() || authorizedMinters[msg.sender], "Minter non autorise");
        _;
    }

    constructor(string memory uri_) ERC1155(uri_) Ownable(msg.sender) EIP712("MadForBounceFestival", "1") {
        _createTier(TIER_REGULAR, "REGULAR", 22350);
        _createTier(TIER_PREMIUM, "PREMIUM", 3000);
        _createTier(TIER_VIP, "VIP", 3000);
        _createTier(TIER_APEX_SALON, "APEX SALON", 100); // Pass Salon : 100 exemplaires
        _createTier(TIER_STAFF, "STAFF", 150);
    }

    function _createTier(uint256 tierId, string memory name, uint256 maxSupply) internal {
        tiers[tierId] = TicketTier({name: name, maxSupply: maxSupply, minted: 0, isTransferable: false});
    }

    // Billets non transférables (le mint, from == 0, reste autorisé)
    function _update(address from, address to, uint256[] memory ids, uint256[] memory values) internal override {
        require(from == address(0), "Billet non transferable");
        super._update(from, to, ids, values);
    }

    function renounceOwnership() public pure override {
        revert("Renonciation desactivee");
    }

    // ---------------- Mint ----------------
    function mintBatch(string[] calldata serials, address[] calldata holders, uint256[] calldata tierIds)
        external
        onlyMinter
    {
        uint256 n = serials.length;
        require(n > 0 && n <= MAX_BATCH, "Taille de lot invalide");
        require(n == holders.length && n == tierIds.length, "Tableaux incompatibles");

        for (uint256 i = 0; i < n; i++) {
            string calldata serial = serials[i];
            address holder = holders[i];
            uint256 tierId = tierIds[i];
            bytes32 key = keccak256(bytes(serial));
            uint256 len = bytes(serial).length;

            require(len > 0 && len <= MAX_SERIAL_LENGTH, "Serial invalide");
            TicketTier storage tier = tiers[tierId];
            require(tier.maxSupply > 0, "Categorie invalide");
            require(tier.minted < tier.maxSupply, "Stock categorie depasse");
            require(holder != address(0) && holder.code.length == 0, "Wallet invalide");
            require(!tickets[key].isRegistered, "Serial deja utilise");

            tier.minted += 1;
            tickets[key] = TicketInfo({
                serialNumber: serial,
                holder: holder,
                tierId: tierId,
                isRegistered: true,
                isBlocked: false,
                scanCount: 0,
                lastScanTime: 0,
                lastGateId: ""
            });
            _mint(holder, tierId, 1, "");
            emit TicketMinted(holder, serial, tierId);
        }
    }

    // ---------------- Scan ----------------
    function isFestivalActive() public view returns (bool) {
        return block.timestamp >= validFrom && block.timestamp < validUntil;
    }

    function _structHash(bytes32 key, string calldata gateId, uint256 nonce, uint256 deadline)
        private
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(SCAN_TYPEHASH, key, keccak256(bytes(gateId)), nonce, deadline));
    }

    /// Digest EIP-712 que le wallet du billet doit signer pour le prochain scan.
    function scanDigest(string calldata serial, string calldata gateId, uint256 deadline)
        external
        view
        returns (bytes32)
    {
        bytes32 key = keccak256(bytes(serial));
        return _hashTypedDataV4(_structHash(key, gateId, nonces[key], deadline));
    }

    function _consumeSignature(
        bytes32 key,
        string calldata gateId,
        uint256 deadline,
        bytes calldata signature,
        address holder
    ) private {
        uint256 nonce = nonces[key];
        address signer = _hashTypedDataV4(_structHash(key, gateId, nonce, deadline)).recover(signature);
        require(signer == holder, "Signature invalide");
        nonces[key] = nonce + 1;
    }

    function scanTicket(
        string calldata serial,
        uint256 requiredTierId,
        string calldata gateId,
        uint256 deadline,
        bytes calldata signature
    ) external onlyScanner returns (uint256) {
        require(isFestivalActive(), "NFTs non utilisables maintenant");
        require(block.timestamp <= deadline, "Signature expiree");
        uint256 gateLen = bytes(gateId).length;
        require(gateLen > 0 && gateLen <= MAX_GATE_ID_LENGTH, "gateId invalide");

        bytes32 key = keccak256(bytes(serial));
        TicketInfo storage t = tickets[key];
        require(t.isRegistered, "Billet inconnu");
        require(!t.isBlocked, "Billet bloque");
        require(balanceOf(t.holder, t.tierId) >= 1, "Aucun billet NFT sur ce wallet");
        if (t.tierId != TIER_STAFF) {
            require(t.tierId == requiredTierId, "Zone non autorisee pour ce billet");
        }
        if (antiPassbackCooldown > 0 && t.scanCount > 0 && keccak256(bytes(t.lastGateId)) == keccak256(bytes(gateId))) {
            require(block.timestamp >= t.lastScanTime + antiPassbackCooldown, "Scan trop rapide a la meme porte");
        }

        _consumeSignature(key, gateId, deadline, signature, t.holder);

        t.scanCount += 1;
        t.lastScanTime = block.timestamp;
        t.lastGateId = gateId;
        scanHistory[key].push(ScanLog({timestamp: block.timestamp, gateId: gateId, scanner: msg.sender}));
        emit TicketScanned(t.holder, t.serialNumber, t.tierId, gateId, t.scanCount, block.timestamp);
        return t.scanCount;
    }

    // ---------------- Lecture ----------------
    function getTicket(string calldata serial)
        external
        view
        returns (TicketInfo memory info, ScanLog[] memory logs, bool currentlyValid)
    {
        bytes32 key = keccak256(bytes(serial));
        info = tickets[key];
        require(info.isRegistered, "Serial introuvable");
        logs = scanHistory[key];
        currentlyValid = isFestivalActive() && !info.isBlocked && balanceOf(info.holder, info.tierId) >= 1;
    }

    function holderOf(string calldata serial) external view returns (address) {
        return tickets[keccak256(bytes(serial))].holder;
    }

    // ---------------- Administration ----------------
    function setScanner(address scanner, bool status) external onlyOwner {
        require(scanner != address(0), "Adresse invalide");
        authorizedScanners[scanner] = status;
        emit ScannerUpdated(scanner, status);
    }

    function setMinter(address minter, bool status) external onlyOwner {
        require(minter != address(0), "Adresse invalide");
        authorizedMinters[minter] = status;
        emit MinterUpdated(minter, status);
    }

    function setTicketBlocked(string calldata serial, bool blocked) external onlyOwner {
        bytes32 key = keccak256(bytes(serial));
        require(tickets[key].isRegistered, "Billet inconnu");
        tickets[key].isBlocked = blocked;
        emit TicketStatusChanged(serial, blocked);
    }

    function setAntiPassbackCooldown(uint256 secondsCooldown) external onlyOwner {
        require(secondsCooldown <= MAX_COOLDOWN, "Cooldown trop long");
        antiPassbackCooldown = secondsCooldown;
        emit AntiPassbackCooldownUpdated(secondsCooldown);
    }

    function setValidWindow(uint256 newFrom, uint256 newUntil) external onlyOwner {
        require(newFrom < newUntil, "Fenetre invalide");
        require(block.timestamp < validUntil, "Fenetre deja terminee");
        require(block.timestamp < newUntil, "Fin dans le passe");
        validFrom = newFrom;
        validUntil = newUntil;
        emit ValidWindowUpdated(newFrom, newUntil);
    }

    function setURI(string calldata newUri) external onlyOwner {
        _setURI(newUri);
    }
}
