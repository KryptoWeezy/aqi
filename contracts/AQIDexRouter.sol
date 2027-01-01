// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// =============================================================================
//  AQIDexRouter  -  V3-ONLY AQI DEX router with an explicit pool registry  -  PulseChain
//
//  ROUTING (V3 only, single hop only, AQI <-> token):
//   - ONLY explicitly registered LibertySwap V3 AQI pools (verified against the
//     LibertySwap V3 factory at registration).
//   - There is no V2 code path: V2 pairs (PulseX V2 or any other) cannot be
//     registered and cannot be swapped through.
//   - Every swap must have AQI on one side (no token-to-token swaps that bypass AQI).
//   - No unregistered pools, no multi-hop, no arbitrary calls.
//
//  TOKEN ALLOWLIST (enforced on-chain, not by the front end):
//   - A pool can be registered ONLY if its non-AQI token is on the owner's
//     approved pair-token allowlist.
//   - The owner sets the allowlist only during the setup window (constructor,
//     allowPairToken / allowPairTokens). The list is configurable at setup and
//     is not hardcoded.
//   - freezePools() freezes the allowlist together with the pool registry.
//
//  REGISTRY:
//   - Owner registers LibertySwap V3 AQI pools during the setup window.
//   - Owner may remove a pool only during the setup window.
//   - freezePools() is one-way: locks the registry forever and renounces ownership
//     (owner = address(0)). After that no pool can ever be added or removed and
//     no admin function remains.
//
//  FEE & SECURITY:
//   - Fixed 0.30% router protocol fee (constant FEE_BPS = 30), sent directly to the
//     immutable owner fee wallet (feeWallet, set at deploy). This is the ROUTER's
//     protocol fee. It is separate from the V3 liquidity-provider fees, which stay
//     in the V3 positions and go to .aqi holders via Vault V2.
//   - amountOutMin + deadline on every swap. Reentrancy guard.
//   - Router never holds user funds between transactions.
//   - Native PLS in/out is supported via WPLS (address(0) means PLS).
//   - Balances are measured so fee-on-transfer inputs are handled safely.
//   - V3 callbacks are accepted ONLY from the active registered V3 pool.
// =============================================================================

interface IV3Pool {
    function token0() external view returns (address);
    function token1() external view returns (address);
    function fee() external view returns (uint24);
    function factory() external view returns (address);
    function swap(address recipient, bool zeroForOne, int256 amountSpecified, uint160 sqrtPriceLimitX96, bytes calldata data)
        external
        returns (int256 amount0, int256 amount1);
}

interface IV3Factory {
    function getPool(address a, address b, uint24 fee) external view returns (address);
}

interface IWPLS {
    function deposit() external payable;
    function withdraw(uint256 amount) external;
}

contract AQIDexRouter {
    uint256 private constant NOT_ENTERED = 1;
    uint256 private constant ENTERED = 2;

    /// @notice Fixed router protocol fee: 0.30% (immutable constant). Separate from V3 LP fees.
    uint256 public constant FEE_BPS = 30;
    uint256 public constant BPS = 10_000;

    address public constant AQI = 0x4F9c985a762875f0A12C11eBA850b2945aEFD964;
    address public constant WPLS = 0xA1077a294dDE1B09bB078844df40758a5D0f9a27;
    address public constant LIBERTYSWAP_V3_FACTORY = 0x796fcbDC956b85797EFe21145Aa97599B7FB36a6;

    uint160 private constant MIN_SQRT_RATIO = 4295128739;
    uint160 private constant MAX_SQRT_RATIO = 1461446703485210103287273052203988822378723970342;

    /// @notice Owner fee wallet (set at deploy) receiving the fixed 0.30% router protocol fee.
    address public immutable feeWallet;

    address public owner;
    bool public frozen;

    struct Pool {
        address token0;
        address token1;
        uint24 fee; // V3 pool fee tier (e.g. 10000 = 1%)
        bool registered;
    }

    mapping(address => Pool) public pools;
    address[] private _poolList;

    /// @notice Approved non-AQI tokens. A V3 pool is registrable only if its other side is listed.
    mapping(address => bool) public allowedPairToken;
    address[] private _allowedPairTokenList;

    uint256 private _status = NOT_ENTERED;
    // Active V3 swap state; callbacks are accepted ONLY from _activeV3Pool.
    address private _activeV3Pool;
    address private _v3TokenIn;
    uint256 private _v3MaxPay;

    event PairTokenAllowed(address indexed token);
    event PoolRegistered(address indexed pool, address token0, address token1, uint24 fee);
    event PoolRemoved(address indexed pool);
    event PoolsFrozen(uint256 poolCount);
    event Swap(
        address indexed sender,
        address indexed pool,
        address indexed tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 fee,
        uint256 amountOut,
        address to
    );

    modifier onlyOwner() {
        require(msg.sender == owner && !frozen, "not owner");
        _;
    }

    modifier nonReentrant() {
        require(_status != ENTERED, "reentrant");
        _status = ENTERED;
        _;
        _status = NOT_ENTERED;
    }

    /// @param _feeWallet Owner fee wallet (set at deploy) receiving the fixed 0.30% router protocol fee.
    /// @param _initialAllowedTokens Initial approved non-AQI pair tokens (may be empty; owner can add more before freezePools()).
    /// @param _initialV3Pools Initial LibertySwap V3 AQI pools to register (may be empty; each pool's other token must be allowed).
    constructor(address _feeWallet, address[] memory _initialAllowedTokens, address[] memory _initialV3Pools) {
        require(_feeWallet != address(0), "zero fee wallet");
        feeWallet = _feeWallet;
        owner = msg.sender;

        for (uint256 i = 0; i < _initialAllowedTokens.length; i++) {
            _allowPairToken(_initialAllowedTokens[i]);
        }
        for (uint256 i = 0; i < _initialV3Pools.length; i++) {
            _registerV3Pool(_initialV3Pools[i]);
        }
    }

    /// @notice Accept PLS only from WPLS (during withdraw).
    receive() external payable {
        require(msg.sender == WPLS, "PLS only from WPLS");
    }

    // =========================================================================
    //  Registry (owner, setup window only — permanently locked by freezePools())
    // =========================================================================

    /// @notice Approve a non-AQI token for AQI pools. Only before freezePools().
    function allowPairToken(address token) external onlyOwner {
        _allowPairToken(token);
    }

    /// @notice Batch-approve non-AQI tokens for AQI pools. Only before freezePools().
    function allowPairTokens(address[] calldata tokens) external onlyOwner {
        for (uint256 i = 0; i < tokens.length; i++) {
            _allowPairToken(tokens[i]);
        }
    }

    function _allowPairToken(address token) internal {
        require(token != address(0) && token != AQI, "bad token");
        if (allowedPairToken[token]) return;
        allowedPairToken[token] = true;
        _allowedPairTokenList.push(token);
        emit PairTokenAllowed(token);
    }

    function registerV3Pool(address pool) external onlyOwner {
        _registerV3Pool(pool);
    }

    function registerV3Pools(address[] calldata list) external onlyOwner {
        for (uint256 i = 0; i < list.length; i++) {
            _registerV3Pool(list[i]);
        }
    }

    /// @notice Remove a pool during the setup window only.
    function removePool(address pool) external onlyOwner {
        require(pools[pool].registered, "not registered");
        delete pools[pool];
        uint256 n = _poolList.length;
        for (uint256 i = 0; i < n; i++) {
            if (_poolList[i] == pool) {
                _poolList[i] = _poolList[n - 1];
                _poolList.pop();
                break;
            }
        }
        emit PoolRemoved(pool);
    }

    /// @notice One-way: locks the pool registry AND the pair-token allowlist forever, and renounces ownership.
    function freezePools() external onlyOwner {
        frozen = true;
        owner = address(0);
        emit PoolsFrozen(_poolList.length);
    }

    function _registerV3Pool(address pool) internal {
        require(pool != address(0) && pool.code.length > 0, "not a contract");
        require(!pools[pool].registered, "already registered");
        require(IV3Pool(pool).factory() == LIBERTYSWAP_V3_FACTORY, "not LibertySwap V3");
        address t0 = IV3Pool(pool).token0();
        address t1 = IV3Pool(pool).token1();
        require(t0 != address(0) && t1 != address(0) && t0 != t1, "bad v3 tokens");
        require(t0 == AQI || t1 == AQI, "not an AQI pool");
        address partner = t0 == AQI ? t1 : t0;
        require(allowedPairToken[partner], "pair token not allowed");
        uint24 f = IV3Pool(pool).fee();
        require(IV3Factory(LIBERTYSWAP_V3_FACTORY).getPool(t0, t1, f) == pool, "not the factory pool");
        pools[pool] = Pool({token0: t0, token1: t1, fee: f, registered: true});
        _poolList.push(pool);
        emit PoolRegistered(pool, t0, t1, f);
    }

    // =========================================================================
    //  Swaps (V3 only, single-hop AQI <-> token through an explicitly registered pool)
    // =========================================================================

    /// @notice Swap an exact input through one registered LibertySwap V3 pool.
    ///         tokenIn / tokenOut: use address(0) for native PLS (only for WPLS pools).
    function swapExactIn(
        address pool,
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 amountOutMin,
        address to,
        uint256 deadline
    ) external payable nonReentrant returns (uint256 amountOut) {
        require(block.timestamp <= deadline, "expired");
        require(amountIn > 0, "zero amount");
        require(to != address(0) && to != address(this), "bad recipient");
        Pool memory p = pools[pool];
        require(p.registered, "pool not registered");

        bool inPLS = tokenIn == address(0);
        bool outPLS = tokenOut == address(0);
        address inErc = inPLS ? WPLS : tokenIn;
        address outErc = outPLS ? WPLS : tokenOut;

        require(
            (p.token0 == inErc && p.token1 == outErc) || (p.token1 == inErc && p.token0 == outErc),
            "tokens do not match pool"
        );
        require(inErc == AQI || outErc == AQI, "AQI must be one side");

        // Pull input and measure actual received (fee-on-transfer safe).
        uint256 received;
        if (inPLS) {
            require(msg.value == amountIn, "PLS amount mismatch");
            IWPLS(WPLS).deposit{value: msg.value}();
            received = amountIn;
        } else {
            require(msg.value == 0, "unexpected PLS");
            uint256 before = _balanceOf(inErc, address(this));
            _safeTransferFrom(inErc, msg.sender, address(this), amountIn);
            received = _balanceOf(inErc, address(this)) - before;
        }

        // Router protocol fee (0.30%) to the immutable owner fee wallet.
        uint256 fee = (received * FEE_BPS) / BPS;
        uint256 swapIn = received - fee;
        require(swapIn > 0, "amount too small");
        if (fee > 0) {
            _safeTransfer(inErc, feeWallet, fee);
        }

        // Measure output where it lands: here if unwrapping to PLS, else at 'to'.
        address outRecipient = outPLS ? address(this) : to;
        uint256 outBefore = _balanceOf(outErc, outRecipient);

        uint256 routerInBefore = _balanceOf(inErc, address(this));
        _swapV3(pool, p, inErc, swapIn, outRecipient);

        // Refund any unused input (e.g. partial V3 fill at price limit) so router never holds funds.
        uint256 routerInAfter = _balanceOf(inErc, address(this));
        if (routerInAfter > routerInBefore - swapIn) {
            uint256 leftover = routerInAfter - (routerInBefore - swapIn);
            if (inPLS) {
                IWPLS(WPLS).withdraw(leftover);
                (bool okRefund,) = msg.sender.call{value: leftover}("");
                require(okRefund, "PLS refund failed");
            } else {
                _safeTransfer(inErc, msg.sender, leftover);
            }
        }

        amountOut = _balanceOf(outErc, outRecipient) - outBefore;
        require(amountOut >= amountOutMin && amountOut > 0, "insufficient output");

        if (outPLS) {
            IWPLS(WPLS).withdraw(amountOut);
            (bool ok,) = to.call{value: amountOut}("");
            require(ok, "PLS send failed");
        }

        emit Swap(msg.sender, pool, tokenIn, tokenOut, amountIn, fee, amountOut, to);
    }

    function _swapV3(address pool, Pool memory p, address inErc, uint256 swapIn, address outRecipient) internal {
        require(swapIn <= uint256(type(int256).max), "amount too large");
        bool zeroForOne = p.token0 == inErc;
        _activeV3Pool = pool;
        _v3TokenIn = inErc;
        _v3MaxPay = swapIn;
        IV3Pool(pool).swap(
            outRecipient,
            zeroForOne,
            int256(swapIn),
            zeroForOne ? MIN_SQRT_RATIO + 1 : MAX_SQRT_RATIO - 1,
            ""
        );
        _activeV3Pool = address(0);
        _v3TokenIn = address(0);
        _v3MaxPay = 0;
    }

    // =========================================================================
    //  V3 callbacks (strictly verified against active registered V3 pool)
    // =========================================================================

    /// @notice LibertySwap V3 callback.
    function libertyV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata) external {
        _v3Pay(amount0Delta, amount1Delta);
    }

    /// @notice Uniswap V3 callback.
    function uniswapV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata) external {
        _v3Pay(amount0Delta, amount1Delta);
    }

    /// @notice PancakeSwap V3 callback.
    function pancakeV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata) external {
        _v3Pay(amount0Delta, amount1Delta);
    }

    function _v3Pay(int256 amount0Delta, int256 amount1Delta) internal {
        address active = _activeV3Pool;
        require(active != address(0) && msg.sender == active, "bad callback");
        require(pools[msg.sender].registered, "pool not registered");
        require(amount0Delta > 0 || amount1Delta > 0, "nothing owed");
        uint256 owed = amount0Delta > 0 ? uint256(amount0Delta) : uint256(amount1Delta);
        require(owed <= _v3MaxPay, "pool asked too much");
        _safeTransfer(_v3TokenIn, msg.sender, owed);
    }

    // =========================================================================
    //  Views
    // =========================================================================

    function poolList() external view returns (address[] memory) {
        return _poolList;
    }

    function poolCount() external view returns (uint256) {
        return _poolList.length;
    }

    function allowedPairTokens() external view returns (address[] memory) {
        return _allowedPairTokenList;
    }

    function isRegistered(address pool) external view returns (bool) {
        return pools[pool].registered;
    }

    function getPool(address pool) external view returns (Pool memory) {
        return pools[pool];
    }

    // =========================================================================
    //  ERC20 helpers
    // =========================================================================

    function _balanceOf(address token, address who) internal view returns (uint256) {
        (bool ok, bytes memory data) = token.staticcall(abi.encodeWithSelector(0x70a08231, who));
        require(ok && data.length >= 32, "balanceOf failed");
        return abi.decode(data, (uint256));
    }

    function _safeTransfer(address token, address to, uint256 amount) internal {
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(0xa9059cbb, to, amount));
        require(ok && (data.length == 0 || (data.length >= 32 && abi.decode(data, (bool)))), "transfer failed");
    }

    function _safeTransferFrom(address token, address from, address to, uint256 amount) internal {
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(0x23b872dd, from, to, amount));
        require(ok && (data.length == 0 || (data.length >= 32 && abi.decode(data, (bool)))), "transferFrom failed");
    }
}
