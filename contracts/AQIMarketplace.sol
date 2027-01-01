// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title AQIMarketplace — Trustless, Non-Custodial ERC-721 Marketplace for PulseChain
/// @notice Supports any ERC-721 NFT including .aqi Names (AQINS).
///         No escrow: NFTs remain in the seller's wallet until purchased.
///         Immutable fee & fee recipient. No admin, no pause, no withdrawals, no upgrades.
interface IERC721Minimal {
    function ownerOf(uint256 tokenId) external view returns (address);
    function getApproved(uint256 tokenId) external view returns (address);
    function isApprovedForAll(address owner, address operator) external view returns (bool);
    function safeTransferFrom(address from, address to, uint256 tokenId) external;
}

contract AQIMarketplace {
    uint256 private constant NOT_ENTERED = 1;
    uint256 private constant ENTERED = 2;
    uint256 private _status = NOT_ENTERED;

    /// @notice Allowed payment tokens on PulseChain (address(0) = native PLS)
    address public constant PLS = address(0);
    address public constant AQI = 0x4F9c985a762875f0A12C11eBA850b2945aEFD964;
    address public constant PDAI = 0x6B175474E89094C44Da98b954EedeAC495271d0F;
    address public constant DAI = 0xefD766cCb38EaF1dfd701853BFCe31359239F305;
    address public constant AQINS = 0x7Be9E392E91a30B1d034125DdbF08F64724c3C41;

    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant MAX_FEE_BPS = 500; // hard cap 5.00%

    address public immutable feeRecipient;
    uint256 public immutable feeBps;

    struct Listing {
        address seller;
        address nft;
        uint256 tokenId;
        address paymentToken; // address(0) for PLS, or AQI / PDAI / DAI
        uint256 price;
        bool active;
    }

    uint256 public nextListingId = 1;
    mapping(uint256 => Listing) public listings;

    event Listed(
        uint256 indexed listingId,
        address indexed seller,
        address indexed nft,
        uint256 tokenId,
        address paymentToken,
        uint256 price
    );

    event Cancelled(
        uint256 indexed listingId,
        address indexed seller,
        address indexed nft,
        uint256 tokenId
    );

    event Sold(
        uint256 indexed listingId,
        address indexed seller,
        address indexed buyer,
        address nft,
        uint256 tokenId,
        address paymentToken,
        uint256 price,
        uint256 fee
    );

    modifier nonReentrant() {
        require(_status != ENTERED, "reentrant");
        _status = ENTERED;
        _;
        _status = NOT_ENTERED;
    }

    /// @param _feeRecipient Immutable recipient of marketplace fee (address(0) disables fee)
    /// @param _feeBps Immutable fee in basis points (e.g., 100 = 1.00%, max 500)
    constructor(address _feeRecipient, uint256 _feeBps) {
        require(_feeBps <= MAX_FEE_BPS, "fee too high");
        if (_feeBps > 0) {
            require(_feeRecipient != address(0), "zero fee recipient");
        }
        feeRecipient = _feeRecipient;
        feeBps = _feeBps;
    }

    receive() external payable {
        revert("no direct PLS");
    }

    function isAllowedPayment(address paymentToken) public pure returns (bool) {
        return paymentToken == PLS || paymentToken == AQI || paymentToken == PDAI || paymentToken == DAI;
    }

    /// @notice List an ERC-721 NFT without escrow. Caller must own the NFT and approve this contract.
    function list(
        address nft,
        uint256 tokenId,
        address paymentToken,
        uint256 price
    ) external nonReentrant returns (uint256 listingId) {
        require(nft != address(0), "zero nft");
        require(isAllowedPayment(paymentToken), "unsupported payment");
        require(price > 0, "zero price");

        IERC721Minimal token = IERC721Minimal(nft);
        require(token.ownerOf(tokenId) == msg.sender, "not nft owner");
        require(
            token.getApproved(tokenId) == address(this) || token.isApprovedForAll(msg.sender, address(this)),
            "marketplace not approved"
        );

        listingId = nextListingId++;
        listings[listingId] = Listing({
            seller: msg.sender,
            nft: nft,
            tokenId: tokenId,
            paymentToken: paymentToken,
            price: price,
            active: true
        });

        emit Listed(listingId, msg.sender, nft, tokenId, paymentToken, price);
    }

    /// @notice Cancel an active listing. Only the original seller may cancel.
    function cancel(uint256 listingId) external nonReentrant {
        Listing storage l = listings[listingId];
        require(l.active, "not active");
        require(l.seller == msg.sender, "not seller");
        l.active = false;
        emit Cancelled(listingId, msg.sender, l.nft, l.tokenId);
    }

    /// @notice Atomically purchase an active listing.
    function buy(uint256 listingId) external payable nonReentrant {
        Listing storage l = listings[listingId];
        require(l.active, "not active");
        require(msg.sender != l.seller, "cannot buy own listing");

        address seller = l.seller;
        address nft = l.nft;
        uint256 tokenId = l.tokenId;
        address paymentToken = l.paymentToken;
        uint256 price = l.price;

        IERC721Minimal token = IERC721Minimal(nft);
        require(token.ownerOf(tokenId) == seller, "seller no longer owns nft");
        require(
            token.getApproved(tokenId) == address(this) || token.isApprovedForAll(seller, address(this)),
            "approval revoked"
        );

        // Effects before interactions
        l.active = false;

        uint256 fee = (feeBps > 0 && feeRecipient != address(0))
            ? (price * feeBps) / BPS_DENOMINATOR
            : 0;
        uint256 sellerProceeds = price - fee;

        if (paymentToken == PLS) {
            require(msg.value == price, "wrong PLS amount");
            if (fee > 0) {
                (bool okFee, ) = payable(feeRecipient).call{value: fee}("");
                require(okFee, "fee transfer failed");
            }
            (bool okSeller, ) = payable(seller).call{value: sellerProceeds}("");
            require(okSeller, "seller transfer failed");
        } else {
            require(msg.value == 0, "unexpected PLS");
            if (fee > 0) {
                _pullExact(paymentToken, msg.sender, feeRecipient, fee);
            }
            _pullExact(paymentToken, msg.sender, seller, sellerProceeds);
        }

        token.safeTransferFrom(seller, msg.sender, tokenId);

        emit Sold(listingId, seller, msg.sender, nft, tokenId, paymentToken, price, fee);
    }

    /// @notice Checks whether a listing is active AND still owned/approved by the seller.
    function isListingExecutable(uint256 listingId) external view returns (bool) {
        Listing memory l = listings[listingId];
        if (!l.active) return false;
        try IERC721Minimal(l.nft).ownerOf(l.tokenId) returns (address currentOwner) {
            if (currentOwner != l.seller) return false;
        } catch {
            return false;
        }
        try IERC721Minimal(l.nft).getApproved(l.tokenId) returns (address approved) {
            if (approved == address(this)) return true;
        } catch {}
        try IERC721Minimal(l.nft).isApprovedForAll(l.seller, address(this)) returns (bool allApproved) {
            return allApproved;
        } catch {
            return false;
        }
    }

    function _pullExact(address token, address from, address to, uint256 amount) internal {
        uint256 before = _bal(token, to);
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(0x23b872dd, from, to, amount));
        require(ok && (data.length == 0 || (data.length >= 32 && abi.decode(data, (bool)))), "ERC20 transferFrom failed");
        require(_bal(token, to) - before == amount, "fee-on-transfer unsupported");
    }

    function _bal(address token, address who) internal view returns (uint256) {
        (bool ok, bytes memory data) = token.staticcall(abi.encodeWithSelector(0x70a08231, who));
        require(ok && data.length >= 32, "balanceOf failed");
        return abi.decode(data, (uint256));
    }
}
