// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";

contract MadForBounceTicketing is ERC1155, Ownable2Step, EIP712 {
    using ECDSA for bytes32;

    // Categories officielles (total initial = 30 000 billets)
    uint256 public constant TIER_REGULAR = 1;    // 23 750 billets
    uint256 public constant TIER_PREMIUM = 2;    //  3 000 billets
    uint256 public constant TIER_VIP = 3;        //  3 000 billets
    uint256 public constant TIER_APEX_SALON = 4; //    100 billets
    uint256 public constant TIER_STAFF = 5;      //    150 billets

    // Fenetre initiale (heure de Cotonou, WAT = UTC+1)
    // 19 aout 2027 a 00:00:00 WAT = 1818630000
    // 22 aout 2027 a 00:00:00 WAT = 1818889200
    uint256 private constant INITIAL_VALID_FROM = 1818630000;
    uint256 private constant INITIAL_VALID_UNTIL = 1818889200;

    uint256 public constant MAX_BATCH = 200;
    uint256 public constant MAX_SERIAL_LENGTH = 32;
    uint256 public constant MAX_GATE_ID_LENGTH = 32;
    uint256 public constant MAX_COOLDOWN = 1 days;

    // Modifiable par l'owner (report de l'evenement) tant que la fenetre n'est pas terminee
    uint256 public validFrom = INITIAL_VALID_FROM;
    uint256 public validUntil = INITIAL_VALID_UNTIL;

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

    struct WristbandInfo {
        string serialNumber; // Ex: "MDF26-A9X2K"
        uint256 tierId;      // 1: REGULAR, 2: PREMIUM, 3: VIP, 4: APEX SALON, 5: STAFF
        bool isRegistered;
        bool isBlocked;
        uint256 scanCount;
        uint256 lastScanTime;
        string lastGateId;
    }

    bytes32 private constant SCAN_TYPEHASH =
        keccak256("ScanWristband(address wristband,string gateId,uint256 nonce,uint256 deadline)");

    uint256 public antiPassbackCooldown = 0;

    mapping(uint256 => TicketTier) public tiers;
    mapping(address => WristbandInfo) public wristbands;
    mapping(bytes32 => address) public serialToAddress;
    mapping(address => ScanLog[]) private scanHistory;
    struct TicketRecord { string serialNumber; address owner; uint256 tierId; bool isRegistered; bool isBlocked; uint256 scanCount; uint256 lastScanTime; string lastGateId; }
    mapping(bytes32 => TicketRecord) private ticketsBySerial;
    mapping(bytes32 => ScanLog[]) private scanHistoryBySerial;
    mapping(address => uint256) public nonces;
    mapping(address => bool) public authorizedScanners;

    event TierCreated(uint256 indexed tierId, string name, uint256 maxSupply, bool isTransferable);
    event WristbandMinted(address indexed wristbandAddress, string serialNumber, uint256 indexed tierId);
    event TicketScanned(address indexed wallet, bytes32 indexed serialHash, string serialNumber, uint256 indexed tierId, string gateId, uint256 totalScans, uint256 timestamp);
    event TicketStatusChanged(bytes32 indexed serialHash, bool isBlocked);
    event WristbandScanned(
        address indexed wristbandAddress,
        string serialNumber,
        uint256 indexed tierId,
        string gateId,
        uint256 totalScans,
        uint256 timestamp
    );
    event WristbandStatusChanged(address indexed wristbandAddress, bool isBlocked);
    event ScannerUpdated(address indexed scanner, bool status);
    event AntiPassbackCooldownUpdated(uint256 secondsCooldown);
    event ValidWindowUpdated(uint256 validFrom, uint256 validUntil);

    // Le owner n'est PAS scanner par defaut : il doit s'enregistrer explicitement via setScanner.
    modifier onlyScanner() {
        require(authorizedScanners[msg.sender], "Terminal non autorise");
        _;
    }

    modifier onlyDuringValidWindow() {
        require(block.timestamp >= validFrom, "NFTs pas encore utilisables");
        require(block.timestamp < validUntil, "NFTs expires");
        _;
    }

    constructor(string memory uri_)
        ERC1155(uri_)
        Ownable(msg.sender)
        EIP712("MadForBounceFestival", "1")
    {
        // Repartition exacte sur 30 000 billets
        // Tous les billets sont lies a leur bracelet (non transferables) : le scan exige que le NFT
        // reste sur l'adresse enregistree, donc un transfert rendrait le billet inutilisable.
        _createTier(TIER_REGULAR, "REGULAR", 23750, false);
        _createTier(TIER_PREMIUM, "PREMIUM", 3000, false);
        _createTier(TIER_VIP, "VIP", 3000, false);
        _createTier(TIER_APEX_SALON, "APEX SALON", 100, false);
        _createTier(TIER_STAFF, "STAFF", 150, false);
    }

    function _createTier(
        uint256 tierId,
        string memory name,
        uint256 maxSupply,
        bool isTransferable
    ) internal {
        require(tierId > 0, "tierId invalide");
        require(bytes(name).length > 0, "Nom de categorie vide");
        require(maxSupply > 0, "Offre max invalide");
        require(tiers[tierId].maxSupply == 0, "Categorie deja existante");

        tiers[tierId] = TicketTier({
            name: name,
            maxSupply: maxSupply,
            minted: 0,
            isTransferable: isTransferable
        });

        emit TierCreated(tierId, name, maxSupply, isTransferable);
    }

    // Ajout de categories apres deploiement (ex: 6 = ARTIST, 7 = PRESS, 8 = PARTNER)
    function createTier(
        uint256 tierId,
        string calldata name,
        uint256 maxSupply,
        bool isTransferable
    ) external onlyOwner {
        _createTier(tierId, name, maxSupply, isTransferable);
    }

    // ------------------------------------------------------------------
    // Transferabilite : applique reellement le drapeau isTransferable
    // (mint = from == 0 reste toujours autorise)
    // ------------------------------------------------------------------
    function _update(
        address from,
        address to,
        uint256[] memory ids,
        uint256[] memory values
    ) internal override {
        if (from != address(0)) {
            for (uint256 i = 0; i < ids.length; i++) {
                require(tiers[ids[i]].isTransferable, "Billet non transferable");
            }
        }
        super._update(from, to, ids, values);
    }

    // Empeche de perdre definitivement le controle du contrat
    function renounceOwnership() public pure override {
        revert("Renonciation desactivee");
    }

    // ------------------------------------------------------------------
    // Mint
    // ------------------------------------------------------------------
    function mintAndRegisterBatch(
        string[] calldata serials,
        address[] calldata wristbandAddresses,
        uint256[] calldata tierIds
    ) external onlyOwner {
        uint256 n = serials.length;
        require(n > 0 && n <= MAX_BATCH, "Taille de lot invalide");
        require(
            n == wristbandAddresses.length && n == tierIds.length,
            "Tableaux incompatibles"
        );

        for (uint256 i = 0; i < n; i++) {
            address wb = wristbandAddresses[i];
            string calldata serial = serials[i];
            uint256 tierId = tierIds[i];
            uint256 serialLen = bytes(serial).length;
            bytes32 serialHash = keccak256(bytes(serial));

            require(serialLen > 0 && serialLen <= MAX_SERIAL_LENGTH, "Serial invalide");
            TicketTier storage tier = tiers[tierId];
            require(tier.maxSupply > 0, "Categorie invalide");
            require(tier.minted < tier.maxSupply, "Stock categorie depasse");
            require(wb != address(0), "Adresse invalide");
            require(wb.code.length == 0, "Le bracelet doit etre un EOA");
            require(serialToAddress[serialHash] == address(0), "Serial deja utilise");

            tier.minted += 1;
            if (!wristbands[wb].isRegistered) {
                wristbands[wb] = WristbandInfo({ serialNumber: serial, tierId: tierId, isRegistered: true,
                    isBlocked: false, scanCount: 0, lastScanTime: 0, lastGateId: "" });
            }
            ticketsBySerial[serialHash] = TicketRecord({ serialNumber: serial, owner: wb, tierId: tierId,
                isRegistered: true, isBlocked: false, scanCount: 0, lastScanTime: 0, lastGateId: "" });
            serialToAddress[serialHash] = wb;
            _mint(wb, tierId, 1, "");
            emit WristbandMinted(wb, serial, tierId);
        }
    }

    // ------------------------------------------------------------------
    // Scan
    // ------------------------------------------------------------------
    function isFestivalActive() public view returns (bool) {
        return (block.timestamp >= validFrom && block.timestamp < validUntil);
    }

    function _scanStructHash(
        address wristbandAddress,
        string calldata gateId,
        uint256 nonce,
        uint256 deadline
    ) private pure returns (bytes32) {
        return keccak256(
            abi.encode(SCAN_TYPEHASH, wristbandAddress, keccak256(bytes(gateId)), nonce, deadline)
        );
    }

    // Digest EIP-712 que la puce NFC doit signer (utile pour le firmware / les tests)
    function scanDigest(
        address wristbandAddress,
        string calldata gateId,
        uint256 deadline
    ) external view returns (bytes32) {
        return _hashTypedDataV4(
            _scanStructHash(wristbandAddress, gateId, nonces[wristbandAddress], deadline)
        );
    }

    function _consumeSignature(
        address wristbandAddress,
        string calldata gateId,
        uint256 deadline,
        bytes calldata signature
    ) private {
        uint256 currentNonce = nonces[wristbandAddress];
        address signer = _hashTypedDataV4(
            _scanStructHash(wristbandAddress, gateId, currentNonce, deadline)
        ).recover(signature);
        require(signer == wristbandAddress, "Signature NFC invalide");
        nonces[wristbandAddress] = currentNonce + 1;
    }

    function scanWristband(
        address wristbandAddress,
        uint256 requiredTierId,
        string calldata gateId,
        uint256 deadline,
        bytes calldata signature
    ) external onlyScanner onlyDuringValidWindow returns (uint256 newScanCount) {
        require(block.timestamp <= deadline, "Signature expiree");
        uint256 gateLen = bytes(gateId).length;
        require(gateLen > 0 && gateLen <= MAX_GATE_ID_LENGTH, "gateId invalide");

        WristbandInfo storage wb = wristbands[wristbandAddress];

        require(wb.isRegistered, "Bracelet inconnu");
        require(!wb.isBlocked, "Bracelet bloque");
        require(balanceOf(wristbandAddress, wb.tierId) >= 1, "Aucun billet NFT sur ce wallet");

        if (wb.tierId != TIER_STAFF) {
            require(wb.tierId == requiredTierId, "Zone non autorisee pour ce bracelet");
        }

        if (antiPassbackCooldown > 0 && wb.scanCount > 0) {
            bool sameGate = keccak256(bytes(wb.lastGateId)) == keccak256(bytes(gateId));
            if (sameGate) {
                require(
                    block.timestamp >= wb.lastScanTime + antiPassbackCooldown,
                    "Scan trop rapide a la meme porte"
                );
            }
        }

        _consumeSignature(wristbandAddress, gateId, deadline, signature);

        wb.scanCount += 1;
        wb.lastScanTime = block.timestamp;
        wb.lastGateId = gateId;

        scanHistory[wristbandAddress].push(
            ScanLog({timestamp: block.timestamp, gateId: gateId, scanner: msg.sender})
        );

        emit WristbandScanned(
            wristbandAddress,
            wb.serialNumber,
            wb.tierId,
            gateId,
            wb.scanCount,
            block.timestamp
        );

        return wb.scanCount;
    }

    function scanTicketBySerial(string calldata serial, uint256 requiredTierId, string calldata gateId,
        uint256 deadline, bytes calldata signature) external onlyScanner onlyDuringValidWindow returns (uint256) {
        require(block.timestamp <= deadline, "Signature expiree");
        uint256 gateLen = bytes(gateId).length;
        require(gateLen > 0 && gateLen <= MAX_GATE_ID_LENGTH, "gateId invalide");
        bytes32 serialHash = keccak256(bytes(serial));
        TicketRecord storage ticket = ticketsBySerial[serialHash];
        require(ticket.isRegistered, "Billet inconnu");
        require(!ticket.isBlocked, "Billet bloque");
        require(balanceOf(ticket.owner, ticket.tierId) >= 1, "Aucun billet ERC1155");
        if (ticket.tierId != TIER_STAFF) require(ticket.tierId == requiredTierId, "Zone non autorisee");
        if (antiPassbackCooldown > 0 && ticket.scanCount > 0 &&
            keccak256(bytes(ticket.lastGateId)) == keccak256(bytes(gateId))) {
            require(block.timestamp >= ticket.lastScanTime + antiPassbackCooldown, "Scan trop rapide a la meme porte");
        }
        _consumeSignature(ticket.owner, gateId, deadline, signature);
        ticket.scanCount += 1; ticket.lastScanTime = block.timestamp; ticket.lastGateId = gateId;
        scanHistoryBySerial[serialHash].push(ScanLog({timestamp: block.timestamp, gateId: gateId, scanner: msg.sender}));
        emit TicketScanned(ticket.owner, serialHash, ticket.serialNumber, ticket.tierId, gateId, ticket.scanCount, block.timestamp);
        return ticket.scanCount;
    }

    function getTicketBySerial(string calldata serial)
        external view returns (TicketRecord memory info, ScanLog[] memory logs, bool currentlyValid) {
        bytes32 serialHash = keccak256(bytes(serial));
        info = ticketsBySerial[serialHash];
        require(info.isRegistered, "Serial introuvable");
        logs = scanHistoryBySerial[serialHash];
        currentlyValid = isFestivalActive() && !info.isBlocked && balanceOf(info.owner, info.tierId) >= 1;
    }

    function setTicketBlocked(string calldata serial, bool blocked) external onlyOwner {
        bytes32 serialHash = keccak256(bytes(serial));
        require(ticketsBySerial[serialHash].isRegistered, "Billet inconnu");
        ticketsBySerial[serialHash].isBlocked = blocked;
        emit TicketStatusChanged(serialHash, blocked);
    }

    // ------------------------------------------------------------------
    // Lecture
    // ------------------------------------------------------------------
    function getTier(uint256 tierId) external view returns (TicketTier memory) {
        require(tiers[tierId].maxSupply > 0, "Categorie inexistante");
        return tiers[tierId];
    }

    function getScanHistory(address wristbandAddress) external view returns (ScanLog[] memory) {
        return scanHistory[wristbandAddress];
    }

    function getScanCount(address wristbandAddress) external view returns (uint256) {
        return scanHistory[wristbandAddress].length;
    }

    // Version paginee : evite les lectures non bornees quand l'historique grossit
    function getScanHistoryPage(address wristbandAddress, uint256 offset, uint256 limit)
        external
        view
        returns (ScanLog[] memory page)
    {
        ScanLog[] storage all = scanHistory[wristbandAddress];
        uint256 total = all.length;
        if (offset >= total) {
            return new ScanLog[](0);
        }
        uint256 remaining = total - offset;
        uint256 size = limit > remaining ? remaining : limit;
        page = new ScanLog[](size);
        for (uint256 i = 0; i < size; i++) {
            page[i] = all[offset + i];
        }
    }

    function getWristbandBySerial(string calldata serial)
        external
        view
        returns (address wristbandAddress, WristbandInfo memory info, ScanLog[] memory logs, bool currentlyValid)
    {
        wristbandAddress = serialToAddress[keccak256(bytes(serial))];
        require(wristbandAddress != address(0), "Serial introuvable");
        info = wristbands[wristbandAddress];
        logs = scanHistory[wristbandAddress];
        currentlyValid =
            isFestivalActive() &&
            !info.isBlocked &&
            balanceOf(wristbandAddress, info.tierId) >= 1;
    }

    // ------------------------------------------------------------------
    // Administration
    // ------------------------------------------------------------------
    function setAntiPassbackCooldown(uint256 secondsCooldown) external onlyOwner {
        require(secondsCooldown <= MAX_COOLDOWN, "Cooldown trop long");
        antiPassbackCooldown = secondsCooldown;
        emit AntiPassbackCooldownUpdated(secondsCooldown);
    }

    function setScanner(address scanner, bool status) external onlyOwner {
        require(scanner != address(0), "Adresse invalide");
        authorizedScanners[scanner] = status;
        emit ScannerUpdated(scanner, status);
    }

    function setWristbandBlocked(address wristbandAddress, bool blocked) external onlyOwner {
        require(wristbands[wristbandAddress].isRegistered, "Bracelet inconnu");
        wristbands[wristbandAddress].isBlocked = blocked;
        emit WristbandStatusChanged(wristbandAddress, blocked);
    }

    // Report / ajustement de la fenetre (impossible une fois la fenetre terminee)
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
