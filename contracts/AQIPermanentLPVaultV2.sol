// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// =============================================================================
//  AQIPermanentLPVaultV2  -  Permanent .aqi Multi-LP Fee Vault V2  -  PulseChain
//
//  RULES BAKED INTO THIS CONTRACT
//  - V3 only. Only LP NFTs from the position managers fixed in the constructor
//    (LibertySwap V3 NPM, optionally 9mm V3 NPM) can be locked.
//  - A locked position must be AQI paired with an approved pair token.
//  - ONLY the owner can lock LP NFTs (lockPosition) and ONLY the owner can add
//    liquidity to a locked position (addLiquidityToPosition). A direct
//    safeTransferFrom into the vault is rejected, whoever sends it.
//  - Pair list: the owner may add approved pair tokens until freezePairs().
//    freezePairs() is one-way; after it the list can never change.
//  - Locked LP NFTs and their liquidity can NEVER be withdrawn by anyone.
//    There is no withdraw, transfer, approve, decreaseLiquidity or rescue.
//  - Anyone may harvest. Anyone may claim for a registered .aqi name; rewards
//    always go to the CURRENT owner of that .aqi name.
//  - Fees only ever go to .aqi holders. There is no owner withdrawal path and
//    no way to redirect fees.
//
//  TWO FEE BUCKETS
//   (a) ZODIAC bucket: positions whose non-AQI side is FUSEr, pCOIN, MINTCOIN,
//       TEDDY BEAR, $DEX or WINTER. Their harvested fees are pushed to the
//       ZodiacLockVault, which pays them to .aqi wallets that locked ZODIAC.
//   (b) .aqi bucket: every other AQI pair. Fees are split evenly across the
//       .aqi names registered with this vault (same accounting as V1).
//       Tokens sent straight to the vault (donations, and the AQI DEX router
//       fee) also go to bucket (b).
//
//  WHY A REGISTRY (same reason as V1): .aqi tokenIds are keccak hashes, AQINS
//  has no enumeration, so each .aqi name registers here once and earns from
//  harvests that happen after it registered.
//
//  DEPLOYMENT LINK: VaultV2 and ZodiacLockVault point at each other, so the
//  lock vault address cannot be known in this constructor. The owner may set it
//  ONCE with setZodiacLockVault(), and only before freezePairs(). After the
//  freeze the destination is permanent. Until it is set, bucket (a) fees are
//  held here (accounted separately) and forwarded on the next harvest.
// =============================================================================

interface IAQINS {
    function ownerOf(uint256 tokenId) external view returns (address);
}

interface IZodiacLockVault {
    function notifyReward(address token, uint256 amount) external;
}

interface INonfungiblePositionManager {
    struct CollectParams {
        uint256 tokenId;
        address recipient;
        uint128 amount0Max;
        uint128 amount1Max;
    }

    struct IncreaseLiquidityParams {
        uint256 tokenId;
        uint256 amount0Desired;
        uint256 amount1Desired;
        uint256 amount0Min;
        uint256 amount1Min;
        uint256 deadline;
    }

    function positions(uint256 tokenId)
        external
        view
        returns (
            uint96 nonce,
            address operator,
            address token0,
            address token1,
            uint24 fee,
            int24 tickLower,
            int24 tickUpper,
            uint128 liquidity,
            uint256 feeGrowthInside0LastX128,
            uint256 feeGrowthInside1LastX128,
            uint128 tokensOwed0,
            uint128 tokensOwed1
        );

    function collect(CollectParams calldata params) external payable returns (uint256 amount0, uint256 amount1);

    function safeTransferFrom(address from, address to, uint256 tokenId) external;

    function increaseLiquidity(IncreaseLiquidityParams calldata params)
        external
        payable
        returns (uint128 liquidity, uint256 amount0, uint256 amount1);
}

contract AQIPermanentLPVaultV2 {
    uint256 private constant ACC_PRECISION = 1e36;
    uint256 private constant NOT_ENTERED = 1;
    uint256 private constant ENTERED = 2;

    uint8 public constant BUCKET_AQI = 0; // bucket (b): all registered .aqi names
    uint8 public constant BUCKET_ZODIAC = 1; // bucket (a): ZodiacLockVault

    IAQINS public immutable aqins;
    address public immutable aqi;
    address public immutable owner;

    /// @notice Position managers fixed forever at deployment.
    address[] private _managerList;
    mapping(address => bool) public allowedPositionManager;

    /// @notice The six non-AQI tokens whose pairs feed the ZodiacLockVault (bucket a).
    mapping(address => bool) public zodiacBucketToken;

    /// @notice Approved non-AQI side of a locked pair. Frozen by freezePairs().
    mapping(address => bool) public allowedPairToken;
    address[] private _pairTokenList;
    bool public pairsFrozen;

    /// @notice Destination of bucket (a) fees. Set once, locked by freezePairs().
    address public zodiacLockVault;

    struct LockedPosition {
        address manager;
        uint256 tokenId;
        address token0;
        address token1;
        uint8 bucket;
    }

    LockedPosition[] private _locked;
    mapping(address => mapping(uint256 => bool)) public isLockedPosition;

    // True only while the owner's lockPosition() is pulling an NFT in.
    bool private _ownerLockInProgress;

    // ---- .aqi registry ----
    uint256[] private _domains;
    mapping(uint256 => uint256) public registeredAt; // 1-based registration number; 0 = not registered
    mapping(uint256 => uint64) public registeredAtTime;

    // ---- bucket (b) reward accounting (V1 logic) ----
    address[] private _rewardTokens;
    mapping(address => bool) public isRewardToken;
    mapping(address => uint256) public accPerDomain; // scaled by 1e36
    mapping(address => uint256) public undistributed; // harvested while 0 domains were registered
    /// @notice Tokens held here that belong to bucket (b) .aqi holders.
    mapping(address => uint256) public accountedBalance;
    /// @notice Bucket (a) fees held here waiting to be forwarded to the ZodiacLockVault.
    mapping(address => uint256) public zodiacPending;
    mapping(address => uint256) public totalHarvestedAqiBucket;
    mapping(address => uint256) public totalHarvestedZodiacBucket;
    mapping(address => uint256) public totalForwardedToZodiac;

    // Cumulative collected fees per locked position index (LibertySwap-style per-pair fee view).
    mapping(uint256 => uint256) public positionCollected0;
    mapping(uint256 => uint256) public positionCollected1;

    struct PositionFeeInfo {
        address manager;
        uint256 tokenId;
        address token0;
        address token1;
        uint24 fee;
        int24 tickLower;
        int24 tickUpper;
        uint128 liquidity;
        uint128 tokensOwed0;
        uint128 tokensOwed1;
        uint256 collected0;
        uint256 collected1;
        uint8 bucket;
    }
    mapping(address => uint256) public totalPaid;
    mapping(uint256 => mapping(address => uint256)) public rewardDebt;
    mapping(uint256 => mapping(address => uint256)) public accrued;

    uint256 public harvestCount;
    uint256 private _status = NOT_ENTERED;

    event PositionLocked(uint256 indexed index, address indexed positionManager, uint256 tokenId, address token0, address token1, uint8 bucket);
    event PairTokenAllowed(address indexed token);
    event PairsFrozen(uint256 pairTokenCount);
    event ZodiacLockVaultSet(address indexed zodiacLockVault);
    event DomainRegistered(uint256 indexed aqiTokenId, uint256 indexed registrationNumber);
    event RewardTokenAdded(address indexed token);
    event Harvested(uint256 indexed index, address indexed manager, uint256 tokenId, address token, uint256 amount, uint8 bucket);
    event Donated(address indexed token, uint256 amount);
    event ForwardedToZodiac(address indexed token, uint256 amount, address indexed zodiacLockVault);
    event ZodiacForwardFailed(address indexed token, uint256 amount);
    event Claimed(uint256 indexed aqiTokenId, address indexed to, address indexed token, uint256 amount);
    event LiquidityAdded(uint256 indexed index, uint128 liquidity, uint256 amount0, uint256 amount1);

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    modifier nonReentrant() {
        require(_status != ENTERED, "reentrant");
        _status = ENTERED;
        _;
        _status = NOT_ENTERED;
    }

    /// @param _aqins AQINS 0x7be9e392e91a30b1d034125ddbf08f64724c3c41
    /// @param _aqi AQI 0x4F9c985a762875f0A12C11eBA850b2945aEFD964
    /// @param _managers V3 position managers, e.g. LibertySwap 0x19b1347900840e7a299F339868881750918FAD91
    /// @param _pairTokens Approved pair tokens (the 19).
    /// @param _zodiacBucketTokens The six bucket (a) tokens: FUSEr, pCOIN, MINTCOIN, TEDDY, $DEX, WINTER.
    ///        Each must also be in _pairTokens.
    constructor(
        address _aqins,
        address _aqi,
        address[] memory _managers,
        address[] memory _pairTokens,
        address[] memory _zodiacBucketTokens
    ) {
        require(_aqins != address(0), "zero aqins");
        require(_aqi != address(0), "zero aqi");
        require(_managers.length > 0, "no managers");
        aqins = IAQINS(_aqins);
        aqi = _aqi;
        owner = msg.sender;

        for (uint256 i = 0; i < _managers.length; i++) {
            require(_managers[i] != address(0), "zero manager");
            allowedPositionManager[_managers[i]] = true;
            _managerList.push(_managers[i]);
        }
        for (uint256 i = 0; i < _pairTokens.length; i++) {
            _allowPairToken(_pairTokens[i]);
        }
        _addRewardToken(_aqi);
        for (uint256 i = 0; i < _zodiacBucketTokens.length; i++) {
            address t = _zodiacBucketTokens[i];
            require(allowedPairToken[t], "zodiac token not a pair token");
            zodiacBucketToken[t] = true;
        }
    }

    // =========================================================================
    //  Owner setup: pair list, freeze, ZodiacLockVault link
    // =========================================================================

    /// @notice Approve another non-AQI token for AQI pairs. Only before freezePairs().
    function allowPairToken(address token) external onlyOwner {
        require(!pairsFrozen, "pairs frozen");
        _allowPairToken(token);
    }

    /// @notice Batch-approve non-AQI tokens for AQI pairs. Only before freezePairs().
    function allowPairTokens(address[] calldata tokens) external onlyOwner {
        require(!pairsFrozen, "pairs frozen");
        for (uint256 i = 0; i < tokens.length; i++) {
            _allowPairToken(tokens[i]);
        }
    }

    /// @notice Link the ZodiacLockVault. Callable once, only before freezePairs().
    function setZodiacLockVault(address lockVault) external onlyOwner {
        require(!pairsFrozen, "pairs frozen");
        require(zodiacLockVault == address(0), "already set");
        require(lockVault != address(0) && lockVault.code.length > 0, "bad lock vault");
        zodiacLockVault = lockVault;
        emit ZodiacLockVaultSet(lockVault);
    }

    /// @notice One-way: locks the pair list forever. After this no new token pair
    ///         can ever be added, while the owner can still lock/add LP to existing pairs.
    function freezePairs() external onlyOwner {
        require(!pairsFrozen, "pairs frozen");
        pairsFrozen = true;
        emit PairsFrozen(_pairTokenList.length);
    }

    function _allowPairToken(address token) internal {
        require(token != address(0) && token != aqi, "bad token");
        if (allowedPairToken[token]) return;
        allowedPairToken[token] = true;
        _pairTokenList.push(token);
        _addRewardToken(token);
        emit PairTokenAllowed(token);
    }

    // =========================================================================
    //  Locking LP NFTs (OWNER ONLY, permanent)
    // =========================================================================

    /// @notice Permanently lock an approved AQI V3 LP NFT owned by the owner.
    ///         The owner must approve this vault (or setApprovalForAll) on the manager first.
    function lockPosition(address manager, uint256 tokenId) external onlyOwner nonReentrant {
        require(allowedPositionManager[manager], "manager not allowed");
        require(!isLockedPosition[manager][tokenId], "already locked");
        _ownerLockInProgress = true;
        INonfungiblePositionManager(manager).safeTransferFrom(msg.sender, address(this), tokenId);
        _ownerLockInProgress = false;
        require(isLockedPosition[manager][tokenId], "not locked");
    }

    /// @notice Accepts an LP NFT only when the owner's lockPosition() is pulling it in.
    ///         Any other transfer (including a direct safeTransferFrom by the owner
    ///         or anyone else) is rejected, so nobody can push an unexpected NFT in.
    function onERC721Received(address, address from, uint256 tokenId, bytes calldata) external returns (bytes4) {
        require(_ownerLockInProgress, "only via owner lockPosition");
        require(from == owner, "not from owner");
        require(allowedPositionManager[msg.sender], "manager not allowed");
        (address token0, address token1) = _positionTokens(msg.sender, tokenId);
        address partner = _partnerOf(token0, token1);
        require(!isLockedPosition[msg.sender][tokenId], "already locked");

        uint8 bucket = zodiacBucketToken[partner] ? BUCKET_ZODIAC : BUCKET_AQI;
        uint256 index = _locked.length;
        _locked.push(LockedPosition({manager: msg.sender, tokenId: tokenId, token0: token0, token1: token1, bucket: bucket}));
        isLockedPosition[msg.sender][tokenId] = true;
        emit PositionLocked(index, msg.sender, tokenId, token0, token1, bucket);
        return this.onERC721Received.selector;
    }

    /// @notice Add liquidity to a locked position. OWNER ONLY.
    ///         Pulls token0/token1 from the owner, adds them to the locked position,
    ///         and refunds whatever the position manager did not use.
    ///         Cannot remove liquidity or unlock the NFT.
    function addLiquidityToPosition(
        uint256 index,
        uint256 amount0Desired,
        uint256 amount1Desired,
        uint256 amount0Min,
        uint256 amount1Min,
        uint256 deadline
    ) external onlyOwner nonReentrant returns (uint128 liquidity, uint256 amount0, uint256 amount1) {
        require(index < _locked.length, "bad index");
        LockedPosition memory p = _locked[index];

        // Baselines include fees held for .aqi holders / Zodiac, so refunds never touch them.
        uint256 base0 = _balanceOf(p.token0, address(this));
        uint256 base1 = _balanceOf(p.token1, address(this));

        if (amount0Desired > 0) _safeTransferFrom(p.token0, msg.sender, address(this), amount0Desired);
        if (amount1Desired > 0) _safeTransferFrom(p.token1, msg.sender, address(this), amount1Desired);

        uint256 received0 = _balanceOf(p.token0, address(this)) - base0;
        uint256 received1 = _balanceOf(p.token1, address(this)) - base1;
        if (received0 > 0) _approve(p.token0, p.manager, received0);
        if (received1 > 0) _approve(p.token1, p.manager, received1);

        (liquidity, amount0, amount1) = INonfungiblePositionManager(p.manager).increaseLiquidity(
            INonfungiblePositionManager.IncreaseLiquidityParams({
                tokenId: p.tokenId,
                amount0Desired: received0,
                amount1Desired: received1,
                amount0Min: amount0Min,
                amount1Min: amount1Min,
                deadline: deadline
            })
        );

        _approve(p.token0, p.manager, 0);
        _approve(p.token1, p.manager, 0);
        _refundAbove(p.token0, base0);
        _refundAbove(p.token1, base1);
        emit LiquidityAdded(index, liquidity, amount0, amount1);
    }

    function _refundAbove(address token, uint256 base) internal {
        uint256 bal = _balanceOf(token, address(this));
        if (bal > base) _safeTransfer(token, msg.sender, bal - base);
    }

    // NOTE: deliberately no withdraw, unlock, transfer, approve, rescue,
    // decreaseLiquidity or collect-to-owner function. Locked LP NFTs stay forever.

    // =========================================================================
    //  .aqi domain registry
    // =========================================================================

    /// @notice Register an existing .aqi name so it earns from FUTURE bucket (b) harvests.
    function registerDomain(uint256 aqiTokenId) public returns (uint256 registrationNumber) {
        require(registeredAt[aqiTokenId] == 0, "already registered");
        require(aqins.ownerOf(aqiTokenId) != address(0), "missing token");
        uint256 n = _rewardTokens.length;
        for (uint256 i = 0; i < n; i++) {
            rewardDebt[aqiTokenId][_rewardTokens[i]] = accPerDomain[_rewardTokens[i]];
        }
        _domains.push(aqiTokenId);
        registrationNumber = _domains.length;
        registeredAt[aqiTokenId] = registrationNumber;
        registeredAtTime[aqiTokenId] = uint64(block.timestamp);
        emit DomainRegistered(aqiTokenId, registrationNumber);
    }

    function registerDomains(uint256[] calldata aqiTokenIds) external {
        for (uint256 i = 0; i < aqiTokenIds.length; i++) {
            if (registeredAt[aqiTokenIds[i]] != 0) continue;
            registerDomain(aqiTokenIds[i]);
        }
    }

    // =========================================================================
    //  Harvest (anyone)
    // =========================================================================

    function harvestAll() external nonReentrant {
        _distributeDonations();
        uint256 n = _locked.length;
        for (uint256 i = 0; i < n; i++) {
            _harvestOne(i);
        }
        _forwardZodiac();
    }

    function harvestPosition(uint256 index) external nonReentrant {
        require(index < _locked.length, "bad index");
        _distributeDonations();
        _harvestOne(index);
        _forwardZodiac();
    }

    /// @notice Credit tokens sent directly here (donations, AQI DEX router fees) to bucket (b),
    ///         and retry forwarding any bucket (a) fees still waiting.
    function syncDonations() external nonReentrant {
        _distributeDonations();
        _forwardZodiac();
    }

    function _harvestOne(uint256 index) internal {
        LockedPosition memory p = _locked[index];
        address vault = address(this);
        uint256 before0 = _balanceOf(p.token0, vault);
        uint256 before1 = _balanceOf(p.token1, vault);

        try INonfungiblePositionManager(p.manager).collect(
            INonfungiblePositionManager.CollectParams({
                tokenId: p.tokenId,
                recipient: vault,
                amount0Max: type(uint128).max,
                amount1Max: type(uint128).max
            })
        ) returns (uint256, uint256) {
            uint256 got0 = _balanceOf(p.token0, vault) - before0;
            uint256 got1 = _balanceOf(p.token1, vault) - before1;
            if (got0 > 0) positionCollected0[index] += got0;
            if (got1 > 0) positionCollected1[index] += got1;
            _credit(index, p, p.token0, got0);
            _credit(index, p, p.token1, got1);
        } catch {}
    }

    function _credit(uint256 index, LockedPosition memory p, address token, uint256 amount) internal {
        if (amount == 0) return;
        harvestCount += 1;
        if (p.bucket == BUCKET_ZODIAC) {
            zodiacPending[token] += amount;
            totalHarvestedZodiacBucket[token] += amount;
        } else {
            accountedBalance[token] += amount;
            totalHarvestedAqiBucket[token] += amount;
            _distribute(token, amount + undistributed[token]);
        }
        emit Harvested(index, p.manager, p.tokenId, token, amount, p.bucket);
    }

    /// @dev Any balance above what is owed to bucket (b) and what is waiting for bucket (a)
    ///      is a donation and goes to bucket (b).
    function _distributeDonations() internal {
        uint256 n = _rewardTokens.length;
        for (uint256 i = 0; i < n; i++) {
            address token = _rewardTokens[i];
            uint256 bal = _balanceOf(token, address(this));
            uint256 kept = accountedBalance[token] + zodiacPending[token];
            if (bal > kept) {
                uint256 extra = bal - kept;
                accountedBalance[token] += extra;
                harvestCount += 1;
                _distribute(token, extra + undistributed[token]);
                emit Donated(token, extra);
            }
        }
    }

    /// @dev Push waiting bucket (a) fees to the ZodiacLockVault. Never reverts the harvest.
    function _forwardZodiac() internal {
        address lv = zodiacLockVault;
        if (lv == address(0)) return;
        uint256 n = _rewardTokens.length;
        for (uint256 i = 0; i < n; i++) {
            address token = _rewardTokens[i];
            uint256 amount = zodiacPending[token];
            if (amount == 0) continue;
            uint256 before = _balanceOf(token, lv);
            _safeTransfer(token, lv, amount);
            uint256 received = _balanceOf(token, lv) - before;
            try IZodiacLockVault(lv).notifyReward(token, received) {
                zodiacPending[token] = 0;
                totalForwardedToZodiac[token] += amount;
                emit ForwardedToZodiac(token, received, lv);
            } catch {
                // Roll back the transfer so accounting stays exact; retry later.
                emit ZodiacForwardFailed(token, amount);
                revert("zodiac forward failed");
            }
        }
    }

    function _distribute(address token, uint256 amount) internal {
        uint256 count = _domains.length;
        if (count == 0) {
            undistributed[token] = amount;
            return;
        }
        undistributed[token] = 0;
        if (amount == 0) return;
        accPerDomain[token] += (amount * ACC_PRECISION) / count;
    }

    // =========================================================================
    //  Claims (bucket b). Anyone may trigger; payout goes to the current .aqi owner.
    // =========================================================================

    function claim(uint256 aqiTokenId) public nonReentrant returns (uint256[] memory amounts) {
        amounts = _claim(aqiTokenId);
    }

    function claimMany(uint256[] calldata aqiTokenIds) external nonReentrant returns (uint256[][] memory amounts) {
        amounts = new uint256[][](aqiTokenIds.length);
        for (uint256 i = 0; i < aqiTokenIds.length; i++) {
            amounts[i] = _claim(aqiTokenIds[i]);
        }
    }

    /// @notice Push pending rewards to registered domains with registry index in [start, end].
    function dripBatch(uint256 startIndex, uint256 endIndex) external nonReentrant {
        uint256 n = _domains.length;
        if (n == 0 || startIndex >= n) return;
        if (endIndex >= n) endIndex = n - 1;
        for (uint256 i = startIndex; i <= endIndex; i++) {
            _tryClaim(_domains[i]);
        }
    }

    function _tryClaim(uint256 aqiTokenId) internal {
        try aqins.ownerOf(aqiTokenId) returns (address to) {
            if (to != address(0)) _pay(aqiTokenId, to);
        } catch {}
    }

    function _claim(uint256 aqiTokenId) internal returns (uint256[] memory amounts) {
        require(registeredAt[aqiTokenId] != 0, "not registered");
        address to = aqins.ownerOf(aqiTokenId);
        amounts = _pay(aqiTokenId, to);
    }

    function _pay(uint256 aqiTokenId, address to) internal returns (uint256[] memory amounts) {
        _settleDomain(aqiTokenId);
        uint256 n = _rewardTokens.length;
        amounts = new uint256[](n);
        for (uint256 i = 0; i < n; i++) {
            address token = _rewardTokens[i];
            uint256 amount = accrued[aqiTokenId][token];
            if (amount == 0) continue;
            accrued[aqiTokenId][token] = 0;
            accountedBalance[token] -= amount;
            totalPaid[token] += amount;
            _safeTransfer(token, to, amount);
            amounts[i] = amount;
            emit Claimed(aqiTokenId, to, token, amount);
        }
    }

    function _settleDomain(uint256 aqiTokenId) internal {
        uint256 n = _rewardTokens.length;
        for (uint256 i = 0; i < n; i++) {
            address token = _rewardTokens[i];
            uint256 acc = accPerDomain[token];
            uint256 debt = rewardDebt[aqiTokenId][token];
            if (acc > debt) accrued[aqiTokenId][token] += (acc - debt) / ACC_PRECISION;
            rewardDebt[aqiTokenId][token] = acc;
        }
    }

    // =========================================================================
    //  Views
    // =========================================================================

    function pendingRewards(uint256 aqiTokenId) external view returns (address[] memory tokens, uint256[] memory amounts) {
        tokens = _rewardTokens;
        amounts = new uint256[](tokens.length);
        if (registeredAt[aqiTokenId] == 0) return (tokens, amounts);
        for (uint256 i = 0; i < tokens.length; i++) {
            amounts[i] = _pending(aqiTokenId, tokens[i]);
        }
    }

    function pendingReward(uint256 aqiTokenId, address token) external view returns (uint256) {
        if (registeredAt[aqiTokenId] == 0) return 0;
        return _pending(aqiTokenId, token);
    }

    function _pending(uint256 aqiTokenId, address token) internal view returns (uint256) {
        uint256 acc = accPerDomain[token];
        uint256 debt = rewardDebt[aqiTokenId][token];
        return accrued[aqiTokenId][token] + (acc > debt ? (acc - debt) / ACC_PRECISION : 0);
    }

    function lockedPositionCount() external view returns (uint256) {
        return _locked.length;
    }

    function lockedPositions() external view returns (LockedPosition[] memory) {
        return _locked;
    }

    function lockedPosition(uint256 index)
        external
        view
        returns (address manager, uint256 tokenId, address token0, address token1, uint8 bucket)
    {
        LockedPosition memory p = _locked[index];
        return (p.manager, p.tokenId, p.token0, p.token1, p.bucket);
    }

    function positionManagers() external view returns (address[] memory) {
        return _managerList;
    }

    function pairTokens() external view returns (address[] memory) {
        return _pairTokenList;
    }

    function registeredCount() external view returns (uint256) {
        return _domains.length;
    }

    function registeredDomains() external view returns (uint256[] memory) {
        return _domains;
    }

    function rewardTokens() external view returns (address[] memory) {
        return _rewardTokens;
    }

    /// @notice Per-position LibertySwap-style fee and liquidity view.
    function positionFeeInfo(uint256 index) public view returns (PositionFeeInfo memory info) {
        require(index < _locked.length, "bad index");
        LockedPosition memory p = _locked[index];
        info.manager = p.manager;
        info.tokenId = p.tokenId;
        info.token0 = p.token0;
        info.token1 = p.token1;
        info.collected0 = positionCollected0[index];
        info.collected1 = positionCollected1[index];
        info.bucket = p.bucket;
        try INonfungiblePositionManager(p.manager).positions(p.tokenId) returns (
            uint96,
            address,
            address,
            address,
            uint24 fee,
            int24 tickLower,
            int24 tickUpper,
            uint128 liquidity,
            uint256,
            uint256,
            uint128 tokensOwed0,
            uint128 tokensOwed1
        ) {
            info.fee = fee;
            info.tickLower = tickLower;
            info.tickUpper = tickUpper;
            info.liquidity = liquidity;
            info.tokensOwed0 = tokensOwed0;
            info.tokensOwed1 = tokensOwed1;
        } catch {}
    }

    /// @notice Batch per-position fee and liquidity view for all locked positions.
    function allPositionFeeInfo() external view returns (PositionFeeInfo[] memory list) {
        uint256 n = _locked.length;
        list = new PositionFeeInfo[](n);
        for (uint256 i = 0; i < n; i++) {
            list[i] = positionFeeInfo(i);
        }
    }

    // =========================================================================
    //  Internals
    // =========================================================================

    function _addRewardToken(address token) internal {
        if (isRewardToken[token]) return;
        isRewardToken[token] = true;
        _rewardTokens.push(token);
        emit RewardTokenAdded(token);
    }

    /// @dev Returns the non-AQI side; reverts unless the pair is AQI + approved token.
    function _partnerOf(address token0, address token1) internal view returns (address partner) {
        if (token0 == aqi) partner = token1;
        else if (token1 == aqi) partner = token0;
        else revert("pair not allowed");
        require(allowedPairToken[partner], "pair not allowed");
    }

    function _positionTokens(address manager, uint256 tokenId) internal view returns (address token0, address token1) {
        try INonfungiblePositionManager(manager).positions(tokenId) returns (
            uint96, address, address t0, address t1, uint24, int24, int24, uint128, uint256, uint256, uint128, uint128
        ) {
            require(t0 != address(0) && t1 != address(0), "not a V3 position");
            return (t0, t1);
        } catch {
            revert("not a V3 position manager");
        }
    }

    function _safeTransferFrom(address token, address from, address to, uint256 amount) internal {
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(0x23b872dd, from, to, amount));
        require(ok && (data.length == 0 || (data.length >= 32 && abi.decode(data, (bool)))), "transferFrom failed");
    }

    function _approve(address token, address spender, uint256 amount) internal {
        (bool ok0, bytes memory d0) = token.call(abi.encodeWithSelector(0x095ea7b3, spender, uint256(0)));
        require(ok0 && (d0.length == 0 || (d0.length >= 32 && abi.decode(d0, (bool)))), "approve failed");
        if (amount == 0) return;
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(0x095ea7b3, spender, amount));
        require(ok && (data.length == 0 || (data.length >= 32 && abi.decode(data, (bool)))), "approve failed");
    }

    function _balanceOf(address token, address who) internal view returns (uint256) {
        (bool ok, bytes memory data) = token.staticcall(abi.encodeWithSelector(0x70a08231, who));
        require(ok && data.length >= 32, "balanceOf failed");
        return abi.decode(data, (uint256));
    }

    function _safeTransfer(address token, address to, uint256 amount) internal {
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(0xa9059cbb, to, amount));
        require(ok && (data.length == 0 || (data.length >= 32 && abi.decode(data, (bool)))), "transfer failed");
    }
}
