// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

/// @title Billets Mad For Bounce (ERC-721, non transférables)
/// @notice 1 NFT par billet. Mint par le serveur (MINTER_ROLE) après paiement validé,
///         validation à l'entrée par un scanner (SCANNER_ROLE). Les billets ne peuvent pas être revendus.
contract MadForBounceTickets is ERC721, AccessControl {
    using Strings for uint256;

    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    bytes32 public constant SCANNER_ROLE = keccak256("SCANNER_ROLE");

    // 0 = Standard, 1 = Premium, 2 = VIP, 3 = Pass Salon
    uint8 public constant TIER_COUNT = 4;

    struct Ticket {
        uint8 tier;
        bool used;
        uint64 usedAt;
        bytes32 ticketRef; // hash de la référence du billet (ex. MFB-XXXXXXX)
    }

    uint256 public nextTokenId = 1;
    string private _baseTokenURI;

    /// @notice Plafond par catégorie (0 = illimité). Pass Salon : 100.
    uint256[TIER_COUNT] public tierCap;
    uint256[TIER_COUNT] public tierMinted;

    mapping(uint256 => Ticket) private _tickets;
    mapping(bytes32 => uint256) public tokenOfReference;

    event TicketMinted(uint256 indexed tokenId, address indexed to, uint8 tier, bytes32 indexed ticketRef);
    event TicketUsed(uint256 indexed tokenId, address indexed scanner, uint64 usedAt);
    event TicketRevoked(uint256 indexed tokenId);

    error InvalidTier();
    error TierSoldOut();
    error ReferenceAlreadyMinted();
    error AlreadyUsed();
    error NonTransferable();
    error UnknownTicket();

    constructor(address admin, address minter, address scanner, string memory baseURI_)
        ERC721("Mad For Bounce 2027", "MFB27")
    {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(MINTER_ROLE, minter);
        _grantRole(SCANNER_ROLE, scanner);
        _baseTokenURI = baseURI_;
        tierCap[3] = 100; // Pass Salon : 100 exemplaires
    }

    function mint(address to, uint8 tier, bytes32 ticketRef) external onlyRole(MINTER_ROLE) returns (uint256 tokenId) {
        if (tier >= TIER_COUNT) revert InvalidTier();
        if (tokenOfReference[ticketRef] != 0) revert ReferenceAlreadyMinted();
        uint256 cap = tierCap[tier];
        if (cap != 0 && tierMinted[tier] >= cap) revert TierSoldOut();

        tokenId = nextTokenId++;
        tierMinted[tier] += 1;
        tokenOfReference[ticketRef] = tokenId;
        _tickets[tokenId] = Ticket({tier: tier, used: false, usedAt: 0, ticketRef: ticketRef});
        _safeMint(to, tokenId);
        emit TicketMinted(tokenId, to, tier, ticketRef);
    }

    /// @notice Marque le billet comme utilisé à l'entrée (une seule fois).
    function use(uint256 tokenId) external onlyRole(SCANNER_ROLE) {
        Ticket storage t = _tickets[tokenId];
        if (_ownerOf(tokenId) == address(0)) revert UnknownTicket();
        if (t.used) revert AlreadyUsed();
        t.used = true;
        t.usedAt = uint64(block.timestamp);
        emit TicketUsed(tokenId, msg.sender, t.usedAt);
    }

    /// @notice Annule un billet (remboursement, fraude). Libère la place dans la catégorie.
    function revoke(uint256 tokenId) external onlyRole(DEFAULT_ADMIN_ROLE) {
        Ticket memory t = _tickets[tokenId];
        if (_ownerOf(tokenId) == address(0)) revert UnknownTicket();
        tierMinted[t.tier] -= 1;
        delete tokenOfReference[t.ticketRef];
        delete _tickets[tokenId];
        _burn(tokenId);
        emit TicketRevoked(tokenId);
    }

    function ticketInfo(uint256 tokenId) external view returns (uint8 tier, bool used, uint64 usedAt, bytes32 ticketRef) {
        if (_ownerOf(tokenId) == address(0)) revert UnknownTicket();
        Ticket memory t = _tickets[tokenId];
        return (t.tier, t.used, t.usedAt, t.ticketRef);
    }

    function setTierCap(uint8 tier, uint256 cap) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (tier >= TIER_COUNT) revert InvalidTier();
        tierCap[tier] = cap;
    }

    function setBaseURI(string calldata baseURI_) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _baseTokenURI = baseURI_;
    }

    function _baseURI() internal view override returns (string memory) {
        return _baseTokenURI;
    }

    /// @dev Billets non transférables : seuls le mint et la révocation (burn) sont permis.
    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        address from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0)) revert NonTransferable();
        return super._update(to, tokenId, auth);
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC721, AccessControl) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
