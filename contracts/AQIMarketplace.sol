// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title AQIMarketplace — Trustless, Non-Custodial ERC-721 Marketplace for PulseChain
/// @notice Aquarian Innovation NFTs only (.aqi names and AQI-linked NFTs). No .aqi name required.
///         No escrow: NFTs remain in the seller's wallet until purchased.
///         Immutable fee & fee recipient. Deployer can only add approved collections.
///         No removal, no pause, no withdrawals, no upgrades.
interface IERC721Minimal {
    function ownerOf(uint256 tokenId) external view returns (address);
    function getApproved(uint256 tokenId) external view returns (address);
    function isApprovedForAll(address owner, address operator) external view returns (bool);
    function safeTransferFrom(address from, address to, uint256 tokenId) external;
}

interface IPulseXV2Router {
    function getAmountsOut(uint256 amountIn, address[] calldata path) external view returns (uint256[] memory amounts);
    function swapExactETHForTokens(uint256 amountOutMin, address[] calldata path, address to, uint256 deadline)
        external payable returns (uint256[] memory amounts);
    function swapExactTokensForTokens(uint256 amountIn, uint256 amountOutMin, address[] calldata path, address to, uint256 deadline)
        external returns (uint256[] memory amounts);
}

/// @notice Interface for verifiers of future AQI-linked NFT platforms.
interface IAQILinkedVerifier {
    function isAQILinked(address nft, uint256 tokenId) external view returns (bool);
}

contract AQIMarketplace {
    enum Platform { None, MinterReserve, SharedCollections, ConvictionVault, Custom }

    uint256 private constant NOT_ENTERED = 1;
    uint256 private constant ENTERED = 2;
    uint256 private _status = NOT_ENTERED;

    /// @notice Allowed payment tokens on PulseChain (address(0) = native PLS)
    address public constant PLS = address(0);
    address public constant AQI = 0x4F9c985a762875f0A12C11eBA850b2945aEFD964;
    address public constant PDAI = 0x6B175474E89094C44Da98b954EedeAC495271d0F;
    address public constant DAI = 0xefD766cCb38EaF1dfd701853BFCe31359239F305;
    address public constant AQINS = 0x7Be9E392E91a30B1d034125DdbF08F64724c3C41;
    address public constant AQUARIUS_CARDS = 0x192c6E00CBb371a9D8863C9b5F805b8F9103ddE5;
    address public constant AQUARIUS_COLLECTION_REGISTRY = 0xEC61212217e28C21B85442423769a9f6912a9b0C;
    uint256 public constant AQUARIUS_COLLECTION_ID = 3;
    address public constant MINTER_RESERVE = 0x21d32798d2cb14b2C2c64FD5C319fc674a7B5611;
    address public constant CONVICTION_VAULT = 0x87fA4f1403a01b82cBc8E1d147f3E945679373fb;

    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant BURN_FEE_BPS = 250;
    uint256 public constant OPS_FEE_BPS = 100;
    uint256 public constant feeBps = BURN_FEE_BPS + OPS_FEE_BPS;
    uint256 public constant LISTING_DURATION = 90 days;
    address public constant DEAD = 0x000000000000000000000000000000000000dEaD;
    address public constant PULSEX_V2_ROUTER = 0x165C3410fC91EF562C50559f7d2289fEbed552d9;
    address public constant WPLS = 0xA1077a294dDE1B09bB078844df40758a5D0f9a27;

    address public immutable opsRecipient;
    address public immutable deployer;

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

    // NFT contract => collection ID => approved. Collection ID 0 approves the entire contract.
    mapping(address => mapping(uint256 => bool)) public approvedCollections;
    mapping(address => bool) private _hasScopedCollection;

    mapping(uint256 => uint256) public listingExpiresAt;
    mapping(address => uint256) public pendingBurn;
    mapping(address => Platform) public platforms;
    mapping(address => address) public customVerifiers;

    // Added in the pre-deploy security review.
    /// @notice Fixed at creation and equal to the listing ID. Listings can never be edited, so the nonce only changes if a listing is replaced.
    mapping(uint256 => uint256) public listingNonce;
    /// @notice Sale generation of each NFT (nft => tokenId => generation). Bumped on every sale of that NFT.
    mapping(address => mapping(uint256 => uint256)) public tokenSaleGeneration;
    /// @notice Generation the listing was created in. A listing from an older generation can never be filled.
    mapping(uint256 => uint256) public listingGeneration;
    /// @notice True once the deployer has permanently given up addCollection/addVerifier.
    bool public deployerRenounced;

    // ---- Burn limits (immutable) ----
    // Fixed ceilings are about four times 0.5% of the PulseX V2 pools at deployment on 2027-01-01.
    // pDAI and DAI are not equal in value on PulseX, so each token has its own ceiling.
    uint256 public constant MAX_FLUSH_PLS = 1_000 ether;
    uint256 public constant MAX_FLUSH_PDAI = 300 ether;
    uint256 public constant MAX_FLUSH_DAI = 0.3 ether;
    /// @notice Each flush is also limited to 0.5% of the input reserve of every pool on the route.
    uint256 public constant MAX_FLUSH_POOL_BPS = 50;
    /// @notice Caller minimum must be at least 90% of the time-weighted quote.
    uint256 public constant FLUSH_FLOOR_BPS = 9_000;
    uint256 public constant TWAP_WINDOW = 30 minutes;
    uint256 public constant MAX_FLUSH_DEADLINE = 30 minutes;

    address public constant PAIR_WPLS_AQI = 0xeD56dff45E813199164071d42Cb1E881933F55f4;
    address public constant PAIR_PDAI_AQI = 0x45288EB1C40E952B0c08410D29140411Db06885B;
    address public constant PAIR_DAI_PDAI = 0xfC64556FAA683e6087F425819C7Ca3C558e13aC1;
    address public constant PAIR_DAI_WPLS = 0x146E1f1e060e5b5016Db0D118D2C5a11A240ae32;

    /// @notice PulseX V2 pairs accumulate time-weighted prices. Indices: 0 WPLS->AQI, 1 PDAI->AQI, 2 DAI->PDAI, 3 DAI->WPLS.
    struct BurnOracle {
        uint256 cumulative;
        uint64 timestamp;
        uint256 twap; // Q112: output tokens per input token
        bool initialized;
    }
    mapping(uint256 => BurnOracle) public burnOracle;

    event VerifierAdded(address indexed nft, Platform platform, address indexed verifier);
    event DeployerRenounced(address indexed deployer);

    event ListingExpired(uint256 indexed listingId, address indexed caller);
    event BurnQueued(address indexed paymentToken, uint256 indexed listingId, uint256 amount);
    event AQIBurned(address indexed paymentToken, uint256 amountIn, uint256 aqiBurned);

    event Listed(
        uint256 indexed listingId,
        address indexed seller,
        address indexed nft,
        uint256 tokenId,
        address paymentToken,
        uint256 price
    );

    /// @notice collectionId == 0 means every token of the NFT contract is approved.
    event CollectionAdded(address indexed nft, uint256 indexed collectionId);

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

    /// @param _opsRecipient Immutable recipient; address(0) uses the deployer.
    constructor(address _opsRecipient) {
        require(WPLS > AQI && PDAI > AQI && DAI > PDAI && DAI > WPLS, "pair order");
        deployer = msg.sender;
        opsRecipient = _opsRecipient == address(0) ? msg.sender : _opsRecipient;
        _addCollection(AQINS, 0);
        _addCollection(AQUARIUS_CARDS, AQUARIUS_COLLECTION_ID);
        platforms[AQUARIUS_CARDS] = Platform.SharedCollections;
        platforms[MINTER_RESERVE] = Platform.MinterReserve;
        platforms[CONVICTION_VAULT] = Platform.ConvictionVault;
        emit VerifierAdded(AQUARIUS_CARDS, Platform.SharedCollections, AQUARIUS_COLLECTION_REGISTRY);
        emit VerifierAdded(MINTER_RESERVE, Platform.MinterReserve, address(0));
        emit VerifierAdded(CONVICTION_VAULT, Platform.ConvictionVault, address(0));
        for (uint256 i = 0; i < 4; i++) _updateOracle(i);
    }

    /// @notice Permanently give up the deployer's only powers (addCollection and addVerifier). Cannot be undone.
    function renounceDeployer() external {
        require(msg.sender == deployer, "only deployer");
        require(!deployerRenounced, "already renounced");
        deployerRenounced = true;
        emit DeployerRenounced(msg.sender);
    }

    /// @notice Permanently add a verifier for a future AQI-linked NFT platform. Existing verifiers cannot be replaced.
    function addVerifier(address nft, address verifier) external {
        require(msg.sender == deployer && !deployerRenounced, "only deployer");
        require(nft.code.length > 0 && verifier.code.length > 0, "not a contract");
        require(platforms[nft] == Platform.None && !approvedCollections[nft][0], "already approved");
        platforms[nft] = Platform.Custom;
        customVerifiers[nft] = verifier;
        emit VerifierAdded(nft, Platform.Custom, verifier);
    }

    /// @notice Permanently approve an AQI NFT collection. Only the deployer can add collections.
    /// @param collectionIdOrZeroForAll 0 approves all tokens; otherwise only tokens with this collection ID.
    function addCollection(address nft, uint256 collectionIdOrZeroForAll) external {
        require(msg.sender == deployer && !deployerRenounced, "only deployer");
        require(nft != address(0), "zero nft");
        require(nft.code.length > 0, "not a contract");
        require(!(platforms[nft] != Platform.None && collectionIdOrZeroForAll == 0), "collection id required");
        require(!approvedCollections[nft][collectionIdOrZeroForAll], "already approved");
        _addCollection(nft, collectionIdOrZeroForAll);
    }

    function _addCollection(address nft, uint256 collectionId) internal {
        approvedCollections[nft][collectionId] = true;
        if (collectionId != 0) _hasScopedCollection[nft] = true;
        emit CollectionAdded(nft, collectionId);
    }

    function isNFTAllowed(address nft, uint256 tokenId) public view returns (bool) {
        if (approvedCollections[nft][0]) return true;
        Platform platform = platforms[nft];
        if (platform == Platform.MinterReserve) {
            (bool ok, bytes memory data) = _read(nft, bytes4(keccak256("getReserve(uint256)")), tokenId);
            return ok && data.length >= 256 && _word(data, 0) == uint256(uint160(AQI));
        }
        if (platform == Platform.ConvictionVault) {
            (bool ok, bytes memory data) = _read(nft, bytes4(keccak256("positions(uint256)")), tokenId);
            if (ok && data.length >= 288 && _word(data, 0) == uint256(uint160(AQI)) && _word(data, 8) == 0) {
                return true;
            }
        }
        if (platform == Platform.Custom) {
            address verifier = customVerifiers[nft];
            if (verifier.code.length == 0) return false;
            (bool ok, bytes memory data) = verifier.staticcall(
                abi.encodeWithSignature("isAQILinked(address,uint256)", nft, tokenId)
            );
            if (ok && data.length >= 32 && _word(data, 0) == 1) return true;
        }
        if (!_hasScopedCollection[nft] && platform != Platform.SharedCollections) return false;

        address reader = nft == AQUARIUS_CARDS ? AQUARIUS_COLLECTION_REGISTRY : nft;
        (bool okId, bytes memory idData) = _read(reader, bytes4(keccak256("collectionOf(uint256)")), tokenId);
        if (!okId || idData.length < 32) return false;
        uint256 collectionId = _word(idData, 0);
        if (collectionId == 0) return false;
        if (approvedCollections[nft][collectionId]) return true;

        if (platform == Platform.SharedCollections) {
            (bool okCollection, bytes memory info) = _read(reader, bytes4(keccak256("collection(uint256)")), collectionId);
            // Static collection tuple: creator, pendingCreator, payout, payToken, ...
            return okCollection && info.length >= 128 && _word(info, 3) == uint256(uint160(AQI));
        }
        return false;
    }

    function _read(address target, bytes4 selector, uint256 tokenId) internal view returns (bool, bytes memory) {
        if (target.code.length == 0) return (false, "");
        return target.staticcall(abi.encodeWithSelector(selector, tokenId));
    }

    function _word(bytes memory data, uint256 index) internal pure returns (uint256 value) {
        assembly {
            value := mload(add(add(data, 32), mul(index, 32)))
        }
    }

    receive() external payable {
        revert("no direct PLS");
    }

    function isAllowedPayment(address paymentToken) public pure returns (bool) {
        return paymentToken == PLS || paymentToken == AQI || paymentToken == PDAI || paymentToken == DAI;
    }

    /// @notice List an ERC-721 NFT without escrow. Any current owner may list; no .aqi name is required. Caller must own the NFT and approve this contract.
    function list(
        address nft,
        uint256 tokenId,
        address paymentToken,
        uint256 price
    ) external nonReentrant returns (uint256 listingId) {
        require(nft != address(0), "zero nft");
        require(isNFTAllowed(nft, tokenId), "nft not allowed");
        require(isAllowedPayment(paymentToken), "unsupported payment");
        require(price > 0, "zero price");

        IERC721Minimal token = IERC721Minimal(nft);
        require(token.ownerOf(tokenId) == msg.sender, "not nft owner");
        require(
            token.getApproved(tokenId) == address(this) || token.isApprovedForAll(msg.sender, address(this)),
            "marketplace not approved"
        );

        listingId = nextListingId++;
        listingExpiresAt[listingId] = block.timestamp + LISTING_DURATION;
        listings[listingId] = Listing({
            seller: msg.sender,
            nft: nft,
            tokenId: tokenId,
            paymentToken: paymentToken,
            price: price,
            active: true
        });
        listingNonce[listingId] = listingId;
        listingGeneration[listingId] = tokenSaleGeneration[nft][tokenId];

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

    /// @notice Anyone may close an expired listing. The seller retains the NFT.
    function expire(uint256 listingId) external nonReentrant {
        Listing storage l = listings[listingId];
        require(l.active, "not active");
        require(block.timestamp >= listingExpiresAt[listingId], "not expired");
        l.active = false;
        emit ListingExpired(listingId, msg.sender);
    }

    /// @notice Atomically purchase an active listing.
    /// @param expectedPrice Price the buyer agreed to. Reverts if it does not match the listing.
    /// @param expectedPaymentToken Currency the buyer agreed to. Reverts if it does not match the listing.
    /// @param expectedNonce listingNonce(listingId) the buyer saw. Reverts if it does not match.
    function buy(
        uint256 listingId,
        uint256 expectedPrice,
        address expectedPaymentToken,
        uint256 expectedNonce
    ) external payable nonReentrant {
        Listing storage l = listings[listingId];
        require(l.active, "not active");
        require(
            l.price == expectedPrice && l.paymentToken == expectedPaymentToken && listingNonce[listingId] == expectedNonce,
            "listing terms changed"
        );
        require(block.timestamp < listingExpiresAt[listingId], "listing expired");
        require(msg.sender != l.seller, "cannot buy own listing");

        address seller = l.seller;
        address nft = l.nft;
        uint256 tokenId = l.tokenId;
        address paymentToken = l.paymentToken;
        uint256 price = l.price;

        require(isNFTAllowed(nft, tokenId), "nft not allowed");
        IERC721Minimal token = IERC721Minimal(nft);
        require(token.ownerOf(tokenId) == seller, "seller no longer owns nft");
        require(
            listingGeneration[listingId] == tokenSaleGeneration[nft][tokenId],
            "nft already sold under another listing"
        );
        require(
            token.getApproved(tokenId) == address(this) || token.isApprovedForAll(seller, address(this)),
            "approval revoked"
        );

        // Effects before interactions
        l.active = false;
        tokenSaleGeneration[nft][tokenId] += 1;

        uint256 burnFee = (price * BURN_FEE_BPS) / BPS_DENOMINATOR;
        uint256 opsFee = (price * OPS_FEE_BPS) / BPS_DENOMINATOR;
        uint256 fee = burnFee + opsFee;
        uint256 sellerProceeds = price - fee;

        if (burnFee > 0 && paymentToken != AQI) {
            pendingBurn[paymentToken] += burnFee;
            emit BurnQueued(paymentToken, listingId, burnFee);
        }

        if (paymentToken == PLS) {
            require(msg.value == price, "wrong PLS amount");
            if (opsFee > 0) {
                (bool okFee, ) = payable(opsRecipient).call{value: opsFee}("");
                require(okFee, "fee transfer failed");
            }
            (bool okSeller, ) = payable(seller).call{value: sellerProceeds}("");
            require(okSeller, "seller transfer failed");
        } else {
            require(msg.value == 0, "unexpected PLS");
            if (burnFee > 0) {
                if (paymentToken == AQI) {
                    _pullExact(AQI, msg.sender, DEAD, burnFee);
                    emit AQIBurned(AQI, burnFee, burnFee);
                } else {
                    _pullExact(paymentToken, msg.sender, address(this), burnFee);
                }
            }
            if (opsFee > 0) {
                _pullExact(paymentToken, msg.sender, opsRecipient, opsFee);
            }
            _pullExact(paymentToken, msg.sender, seller, sellerProceeds);
        }

        token.safeTransferFrom(seller, msg.sender, tokenId);
        require(token.ownerOf(tokenId) == msg.sender, "nft not delivered to buyer");

        emit Sold(listingId, seller, msg.sender, nft, tokenId, paymentToken, price, fee);
    }

    /// @notice Route from the payment token to AQI. For DAI, chooses the route expected to burn the most AQI within its cap.
    function burnPath(address token) public view returns (address[] memory path) {
        require(token == PLS || token == PDAI || token == DAI, "unsupported flush token");
        if (token == DAI) {
            address[] memory viaPDAI = new address[](3);
            viaPDAI[0] = DAI; viaPDAI[1] = PDAI; viaPDAI[2] = AQI;
            address[] memory viaWPLS = new address[](3);
            viaWPLS[0] = DAI; viaWPLS[1] = WPLS; viaWPLS[2] = AQI;
            uint256 amount = pendingBurn[DAI] == 0 ? MAX_FLUSH_DAI : pendingBurn[DAI];
            if (amount > MAX_FLUSH_DAI) amount = MAX_FLUSH_DAI;
            uint256 amountA = amount;
            uint256 amountB = amount;
            uint256 limitA = _poolLimit(viaPDAI);
            uint256 limitB = _poolLimit(viaWPLS);
            if (amountA > limitA) amountA = limitA;
            if (amountB > limitB) amountB = limitB;
            uint256 a = _pathTwap(amountA, viaPDAI);
            uint256 b = _pathTwap(amountB, viaWPLS);
            if (a > 0 || b > 0) return a >= b ? viaPDAI : viaWPLS;
            return _quote(amount, viaPDAI) >= _quote(amount, viaWPLS) ? viaPDAI : viaWPLS;
        }
        path = new address[](2);
        path[0] = token == PLS ? WPLS : PDAI;
        path[1] = AQI;
    }

    /// @notice Fixed maximum amount of one payment token per flush.
    function maxFlush(address token) public pure returns (uint256) {
        if (token == PLS) return MAX_FLUSH_PLS;
        if (token == PDAI) return MAX_FLUSH_PDAI;
        if (token == DAI) return MAX_FLUSH_DAI;
        revert("unsupported flush token");
    }

    /// @notice Amount the next flush will swap: the queued amount, limited by the fixed maximum and by 0.5% of each pool.
    function nextFlushAmount(address token) public view returns (uint256 amount) {
        uint256 limit = maxFlush(token);
        amount = pendingBurn[token];
        if (amount == 0) return 0;
        if (amount > limit) amount = limit;
        address[] memory path = burnPath(token);
        uint256 poolLimit = _poolLimit(path);
        if (amount > poolLimit) amount = poolLimit;
    }

    /// @notice Lowest minAqiOut accepted for the next flush: 90% of the time-weighted quote.
    function flushFloor(address token) public view returns (uint256 floor) {
        uint256 amount = nextFlushAmount(token);
        if (amount == 0) return 0;
        uint256 twapQuote = _pathTwap(amount, burnPath(token));
        if (twapQuote == 0) return 0;
        floor = (twapQuote * FLUSH_FLOOR_BPS) / BPS_DENOMINATOR;
        if (floor == 0) floor = 1;
    }

    /// @notice Time-weighted quote for the next flush, in AQI. Zero while the oracle is warming up.
    function flushTwapQuote(address token) external view returns (uint256) {
        uint256 amount = nextFlushAmount(token);
        if (amount == 0) return 0;
        return _pathTwap(amount, burnPath(token));
    }

    /// @notice Anyone may record new time-weighted price observations. Updates only observations at least 30 minutes old.
    function updateBurnOracle() external {
        for (uint256 i = 0; i < 4; i++) _updateOracle(i);
    }

    /// @notice Anyone may swap a capped amount of one queued payment token into AQI and send all purchased AQI to the dead address.
    /// @dev The floor uses PulseX V2 cumulative prices over at least 30 minutes, which a trade in the same block cannot change.
    ///      For the first 30 minutes after deployment no time-weighted price exists, and flushing waits; sales are unaffected.
    ///      The website additionally quotes live and sets minAqiOut at 2% slippage.
    /// @param minAqiOut Minimum AQI to receive. Passed to the router as amountOutMin.
    /// @param deadline Last timestamp at which this flush may execute, at most 30 minutes ahead.
    /// @param amount Exact input quoted by the caller. Prevents a front-runner or a new sale from increasing the swap above the quoted amount.
    function flushBurn(address token, uint256 minAqiOut, uint256 deadline, uint256 amount) external nonReentrant returns (uint256 aqiBurned) {
        require(token == PLS || token == PDAI || token == DAI, "unsupported flush token");
        require(block.timestamp <= deadline, "flush expired");
        require(deadline <= block.timestamp + MAX_FLUSH_DEADLINE, "deadline too far");
        require(minAqiOut > 0, "zero min output");
        require(pendingBurn[token] > 0, "nothing to flush");

        address[] memory path = burnPath(token);
        uint256 allowed = nextFlushAmount(token);
        require(amount > 0, "zero flush amount");
        require(amount <= allowed, "flush amount exceeds limit");
        uint256 twapQuote = _pathTwap(amount, path);
        require(twapQuote > 0, "burn oracle warming up");
        uint256 floor = (twapQuote * FLUSH_FLOOR_BPS) / BPS_DENOMINATOR;
        if (floor == 0) floor = 1;
        require(minAqiOut >= floor, "min output below floor");

        for (uint256 i = 0; i < path.length - 1; i++) _updateOracle(_hopIndex(path[i], path[i + 1]));

        pendingBurn[token] -= amount;
        uint256 aqiBefore = _bal(AQI, address(this));
        uint256 inputBefore = token == PLS ? address(this).balance : _bal(token, address(this));
        require(inputBefore >= amount, "insufficient queued balance");

        if (token == PLS) {
            IPulseXV2Router(PULSEX_V2_ROUTER).swapExactETHForTokens{value: amount}(
                minAqiOut, path, address(this), deadline
            );
        } else {
            _approve(token, PULSEX_V2_ROUTER, amount);
            IPulseXV2Router(PULSEX_V2_ROUTER).swapExactTokensForTokens(
                amount, minAqiOut, path, address(this), deadline
            );
        }

        uint256 inputAfter = token == PLS ? address(this).balance : _bal(token, address(this));
        require(inputBefore - inputAfter == amount, "unexpected swap input");
        uint256 aqiAfter = _bal(AQI, address(this));
        require(aqiAfter > aqiBefore, "no AQI received");
        aqiBurned = aqiAfter - aqiBefore;
        require(aqiBurned >= minAqiOut, "slippage exceeded");

        uint256 deadBefore = _bal(AQI, DEAD);
        (bool ok, bytes memory data) = AQI.call(abi.encodeWithSignature("transfer(address,uint256)", DEAD, aqiBurned));
        require(ok && (data.length == 0 || (data.length >= 32 && abi.decode(data, (bool)))), "AQI burn transfer failed");
        require(_bal(AQI, DEAD) - deadBefore == aqiBurned, "AQI burn short");
        emit AQIBurned(token, amount, aqiBurned);
    }

    function _hopIndex(address input, address output) internal pure returns (uint256) {
        if (input == WPLS && output == AQI) return 0;
        if (input == PDAI && output == AQI) return 1;
        if (input == DAI && output == PDAI) return 2;
        if (input == DAI && output == WPLS) return 3;
        revert("unsupported flush route");
    }

    /// @dev Reads a pair's reserves and cumulative price in the burn direction.
    ///      In all four pairs the burn input token has the higher address, so it is token1.
    function _pairData(uint256 i) internal view returns (bool ok, uint256 reserveIn, uint256 reserveOut, uint256 cumulative) {
        address pair = i == 0 ? PAIR_WPLS_AQI : i == 1 ? PAIR_PDAI_AQI : i == 2 ? PAIR_DAI_PDAI : PAIR_DAI_WPLS;
        if (pair.code.length == 0) return (false, 0, 0, 0);
        (bool okR, bytes memory r) = pair.staticcall(abi.encodeWithSignature("getReserves()"));
        (bool okC, bytes memory c) = pair.staticcall(abi.encodeWithSignature("price1CumulativeLast()"));
        if (!okR || !okC || r.length < 96 || c.length < 32) return (false, 0, 0, 0);
        uint112 r0;
        uint112 r1;
        uint32 last;
        (r0, r1, last) = abi.decode(r, (uint112, uint112, uint32));
        if (r0 == 0 || r1 == 0) return (false, 0, 0, 0);
        reserveIn = r1;
        reserveOut = r0;
        cumulative = abi.decode(c, (uint256));
        uint32 elapsed = uint32(block.timestamp) - last;
        unchecked {
            cumulative += ((reserveOut << 112) / reserveIn) * elapsed;
        }
        ok = true;
    }

    function _twap(uint256 i) internal view returns (uint256) {
        BurnOracle storage o = burnOracle[i];
        if (!o.initialized) return 0;
        uint256 elapsed = block.timestamp - o.timestamp;
        if (elapsed < TWAP_WINDOW) return o.twap;
        (bool ok, , , uint256 cumulative) = _pairData(i);
        if (!ok) return 0;
        unchecked {
            return (cumulative - o.cumulative) / elapsed;
        }
    }

    function _updateOracle(uint256 i) internal {
        BurnOracle storage o = burnOracle[i];
        if (o.initialized && block.timestamp - o.timestamp < TWAP_WINDOW) return;
        (bool ok, , , uint256 cumulative) = _pairData(i);
        if (!ok) return;
        if (o.initialized) {
            unchecked {
                o.twap = (cumulative - o.cumulative) / (block.timestamp - o.timestamp);
            }
        }
        o.cumulative = cumulative;
        o.timestamp = uint64(block.timestamp);
        o.initialized = true;
    }

    function _pathTwap(uint256 amount, address[] memory path) internal view returns (uint256) {
        for (uint256 i = 0; i < path.length - 1; i++) {
            uint256 price = _twap(_hopIndex(path[i], path[i + 1]));
            if (price == 0) return 0;
            amount = (amount * price) >> 112;
        }
        return amount;
    }

    /// @dev Smallest 0.5%-of-reserve limit across the route, expressed in the first token.
    function _poolLimit(address[] memory path) internal view returns (uint256 limit) {
        uint256 first = _hopIndex(path[0], path[1]);
        (bool ok, uint256 reserveIn, uint256 reserveOut, ) = _pairData(first);
        if (!ok) return 0;
        limit = (reserveIn * MAX_FLUSH_POOL_BPS) / BPS_DENOMINATOR;
        if (path.length == 3) {
            uint256 second = _hopIndex(path[1], path[2]);
            (bool ok2, uint256 reserveIn2, , ) = _pairData(second);
            if (!ok2) return 0;
            uint256 secondLimit = (reserveIn2 * MAX_FLUSH_POOL_BPS) / BPS_DENOMINATOR;
            uint256 price = _twap(first);
            if (price == 0) price = (reserveOut << 112) / reserveIn;
            if (price == 0) return 0;
            uint256 converted = (secondLimit << 112) / price;
            if (converted < limit) limit = converted;
        }
    }

    function _quote(uint256 amount, address[] memory path) internal view returns (uint256) {
        try IPulseXV2Router(PULSEX_V2_ROUTER).getAmountsOut(amount, path) returns (uint256[] memory amounts) {
            if (amounts.length == path.length) return amounts[amounts.length - 1];
        } catch {}
        return 0;
    }

    function _approve(address token, address spender, uint256 amount) internal {
        (bool ok, bytes memory data) = token.call(abi.encodeWithSignature("approve(address,uint256)", spender, amount));
        require(ok && (data.length == 0 || (data.length >= 32 && abi.decode(data, (bool)))), "ERC20 approve failed");
    }

    /// @notice Checks whether a listing is active AND still owned/approved by the seller.
    function isListingExecutable(uint256 listingId) external view returns (bool) {
        Listing memory l = listings[listingId];
        if (!l.active || block.timestamp >= listingExpiresAt[listingId] || !isNFTAllowed(l.nft, l.tokenId)) return false;
        if (listingGeneration[listingId] != tokenSaleGeneration[l.nft][l.tokenId]) return false;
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
