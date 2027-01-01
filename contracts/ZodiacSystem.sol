// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// =============================================================================
//  ZodiacSystem  -  PulseChain  -  FINAL SPEC (Jan 1, 2027, Option B)
//
//  Deploys its own ZodiacToken (ZODIAC) in the constructor; it is the token's only minter.
//
//  MINT    22 cycles x 101 ZODIAC. AQI burned per ZODIAC rises from 2,777 to 10,666.
//          Each ZODIAC in a multi-mint pays its own cycle's price. AQI goes to 0x...dEaD.
//          Full supply burns exactly 14,935,173 AQI.
//          Max 2,222 ZODIAC ever (redeemed ZODIAC never frees room).
//          No daily cap: first come, first served until mined out.
//  REDEEM  burn 1 ZODIAC -> 369 CV + 9 FUSEr. Only ZODIAC whose mint lot
//          is at least 30 days old can be redeemed (lots follow the tokens on transfer).
//  RESERVE preload 2,222 x 369 = 819,918 CV; 2,222 x 9 = 19,998 FUSEr.
//          Minting is disabled until start() is called. start() is one-way, only the
//          deployer, whenever the deployer chooses, and only when the reserve is full.
//          After start() there are NO owner/admin functions: no withdraw, no pause,
//          no parameter changes. Anyone may add reserve tokens (donations) any time.
//  Invariant: CV reserve >= outstanding ZODIAC x 369;
//             FUSEr reserve >= outstanding ZODIAC x 9.
// =============================================================================
import {ZodiacToken} from "./ZodiacToken.sol";

contract ZodiacSystem {
    uint256 private constant NOT_ENTERED = 1;
    uint256 private constant ENTERED = 2;

    address public constant AQI = 0x4F9c985a762875f0A12C11eBA850b2945aEFD964;
    address public constant CV = 0x83c8b596B0825326707F5BC88E2bd2a052d3FfBa;
    address public constant FUSER = 0x2E4F88000eEbc128A2747064fE8b082e992d91fb;
    address public constant DEAD = 0x000000000000000000000000000000000000dEaD;

    uint256 public constant MAX_SUPPLY = 2222;            // whole ZODIAC
    uint256 public constant CYCLE_COUNT = 22;
    uint256 public constant ZODIAC_PER_CYCLE = 101;
    uint256 public constant TOTAL_AQI_BURN = 14_935_173e18;
    uint256 public constant CYCLE_0_PRICE = 2_777e18;
    uint256 public constant CYCLE_1_PRICE = 3_153e18;
    uint256 public constant CYCLE_2_PRICE = 3_528e18;
    uint256 public constant CYCLE_3_PRICE = 3_904e18;
    uint256 public constant CYCLE_4_PRICE = 4_280e18;
    uint256 public constant CYCLE_5_PRICE = 4_655e18;
    uint256 public constant CYCLE_6_PRICE = 5_031e18;
    uint256 public constant CYCLE_7_PRICE = 5_407e18;
    uint256 public constant CYCLE_8_PRICE = 5_782e18;
    uint256 public constant CYCLE_9_PRICE = 6_158e18;
    uint256 public constant CYCLE_10_PRICE = 6_534e18;
    uint256 public constant CYCLE_11_PRICE = 6_909e18;
    uint256 public constant CYCLE_12_PRICE = 7_285e18;
    uint256 public constant CYCLE_13_PRICE = 7_661e18;
    uint256 public constant CYCLE_14_PRICE = 8_036e18;
    uint256 public constant CYCLE_15_PRICE = 8_412e18;
    uint256 public constant CYCLE_16_PRICE = 8_788e18;
    uint256 public constant CYCLE_17_PRICE = 9_163e18;
    uint256 public constant CYCLE_18_PRICE = 9_539e18;
    uint256 public constant CYCLE_19_PRICE = 9_915e18;
    uint256 public constant CYCLE_20_PRICE = 10_290e18;
    uint256 public constant CYCLE_21_PRICE = 10_666e18;

    uint256 public constant CV_PAYOUT_PER_ZODIAC = 369e18;
    uint256 public constant FUSER_PAYOUT_PER_ZODIAC = 9e18;
    uint256 public constant REQUIRED_CV_RESERVE = 819_918e18;
    uint256 public constant REQUIRED_FUSER_RESERVE = 19_998e18;
    uint256 public constant REDEEM_DELAY = 30 days;

    ZodiacToken public immutable zodiac;
    address public immutable deployer;

    bool public started;
    uint256 public startedAt;
    uint256 public totalMinted;   // whole ZODIAC, cumulative, never decreases
    uint256 public totalRedeemed; // whole ZODIAC, cumulative

    uint256 private _status = NOT_ENTERED;

    event ReserveFunded(address indexed from, address indexed token, uint256 amount);
    event Started(uint256 timestamp);
    event Minted(address indexed to, uint256 zodiacCount, uint256 aqiBurned);
    event Redeemed(address indexed from, uint256 zodiacCount);

    modifier nonReentrant() {
        require(_status != ENTERED, "reentrant");
        _status = ENTERED;
        _;
        _status = NOT_ENTERED;
    }

    constructor() {
        deployer = msg.sender;
        zodiac = new ZodiacToken();
    }

    // ---------------------------------------------------------------- funding

    /// @notice Add a reserve token (CV or FUSEr). Anyone may fund, before or after start.
    ///         Pulls with transferFrom, so approve this contract first.
    function fund(address token, uint256 amount) external nonReentrant {
        require(token == CV || token == FUSER, "not a reserve token");
        require(amount > 0, "zero amount");
        uint256 before = _bal(token, address(this));
        _transferFrom(token, msg.sender, address(this), amount);
        uint256 got = _bal(token, address(this)) - before;
        require(got == amount, "reserve token taxed");
        emit ReserveFunded(msg.sender, token, got);
    }

    /// @notice One-way start. Only the deployer, only once, at any time the deployer chooses,
    ///         and only when CV holds at least 819,918 and FUSEr holds at least 19,998.
    ///         After this, minting opens and nobody has any admin power over this contract.
    function start() external {
        require(msg.sender == deployer, "only deployer");
        require(!started, "already started");
        require(reserveFunded(), "reserve not fully funded");
        started = true;
        startedAt = block.timestamp;
        emit Started(block.timestamp);
    }

    // ---------------------------------------------------------------- pricing views

    /// @notice Fixed AQI price (18 decimals) of one ZODIAC in cycle k (0..21).
    function priceForCycle(uint256 k) public pure returns (uint256) {
        if (k == 0) return CYCLE_0_PRICE;
        if (k == 1) return CYCLE_1_PRICE;
        if (k == 2) return CYCLE_2_PRICE;
        if (k == 3) return CYCLE_3_PRICE;
        if (k == 4) return CYCLE_4_PRICE;
        if (k == 5) return CYCLE_5_PRICE;
        if (k == 6) return CYCLE_6_PRICE;
        if (k == 7) return CYCLE_7_PRICE;
        if (k == 8) return CYCLE_8_PRICE;
        if (k == 9) return CYCLE_9_PRICE;
        if (k == 10) return CYCLE_10_PRICE;
        if (k == 11) return CYCLE_11_PRICE;
        if (k == 12) return CYCLE_12_PRICE;
        if (k == 13) return CYCLE_13_PRICE;
        if (k == 14) return CYCLE_14_PRICE;
        if (k == 15) return CYCLE_15_PRICE;
        if (k == 16) return CYCLE_16_PRICE;
        if (k == 17) return CYCLE_17_PRICE;
        if (k == 18) return CYCLE_18_PRICE;
        if (k == 19) return CYCLE_19_PRICE;
        if (k == 20) return CYCLE_20_PRICE;
        if (k == 21) return CYCLE_21_PRICE;
        revert("invalid cycle");
    }

    /// @notice Current zero-based cycle (0..21). Returns 22 when the supply is mined out.
    function currentCycle() public view returns (uint256) {
        return totalMinted / ZODIAC_PER_CYCLE;
    }

    /// @notice AQI price of the next ZODIAC. Returns 0 when mined out.
    function currentPriceAQI() external view returns (uint256) {
        if (totalMinted >= MAX_SUPPLY) return 0;
        return priceForCycle(totalMinted / ZODIAC_PER_CYCLE);
    }

    /// @notice Whole ZODIAC left in the current cycle.
    function remainingInCycle() external view returns (uint256) {
        if (totalMinted >= MAX_SUPPLY) return 0;
        return ZODIAC_PER_CYCLE - (totalMinted % ZODIAC_PER_CYCLE);
    }

    /// @notice Exact AQI required to mint the next n ZODIAC, crossing cycles as needed.
    function quote(uint256 n) public view returns (uint256 cost) {
        require(n <= MAX_SUPPLY - totalMinted, "max supply 2,222 reached");
        uint256 pos = totalMinted;
        while (n > 0) {
            uint256 k = pos / ZODIAC_PER_CYCLE;
            uint256 left = ZODIAC_PER_CYCLE - (pos % ZODIAC_PER_CYCLE);
            uint256 take = n < left ? n : left;
            cost += take * priceForCycle(k);
            pos += take;
            n -= take;
        }
    }

    // ---------------------------------------------------------------- mint

    /// @notice Burn the quoted AQI and receive zodiacCount whole ZODIAC.
    function mint(uint256 zodiacCount) external nonReentrant {
        require(started, "not started");
        require(zodiacCount > 0, "zero amount");
        require(zodiacCount <= MAX_SUPPLY - totalMinted, "max supply 2,222 reached");

        uint256 outstanding = totalMinted - totalRedeemed; // before this mint
        uint256 aqiAmount = quote(zodiacCount);
        uint256 deadBefore = _bal(AQI, DEAD);
        uint256 senderBefore = _bal(AQI, msg.sender);
        _transferFrom(AQI, msg.sender, DEAD, aqiAmount);
        require(_bal(AQI, DEAD) - deadBefore == aqiAmount, "AQI burn short");
        require(senderBefore - _bal(AQI, msg.sender) == aqiAmount, "AQI debit mismatch");

        totalMinted += zodiacCount;
        zodiac.systemMint(msg.sender, zodiacCount * 1e18, uint64(block.timestamp));

        _checkInvariant(outstanding + zodiacCount);
        emit Minted(msg.sender, zodiacCount, aqiAmount);
    }

    // ---------------------------------------------------------------- redeem

    /// @notice Burn zodiacCount whole ZODIAC (each at least 30 days old) for
    ///         zodiacCount x 369 CV plus zodiacCount x 9 FUSEr.
    function redeem(uint256 zodiacCount) external nonReentrant {
        require(started, "not started");
        require(zodiacCount > 0, "zero amount");
        require(block.timestamp >= REDEEM_DELAY, "too early");
        uint256 outstanding = totalMinted - totalRedeemed;
        require(zodiacCount <= outstanding, "more than outstanding");

        zodiac.systemRedeemBurn(msg.sender, zodiacCount * 1e18, uint64(block.timestamp - REDEEM_DELAY));
        totalRedeemed += zodiacCount;

        _payOut(CV, zodiacCount * CV_PAYOUT_PER_ZODIAC);
        _payOut(FUSER, zodiacCount * FUSER_PAYOUT_PER_ZODIAC);

        _checkInvariant(outstanding - zodiacCount);
        emit Redeemed(msg.sender, zodiacCount);
    }

    function _payOut(address token, uint256 amount) internal {
        uint256 before = _bal(token, msg.sender);
        _transfer(token, msg.sender, amount);
        require(_bal(token, msg.sender) - before == amount, "payout short");
    }

    function _checkInvariant(uint256 outstandingAfter) internal view {
        require(_bal(CV, address(this)) >= outstandingAfter * CV_PAYOUT_PER_ZODIAC, "CV reserve invariant");
        require(_bal(FUSER, address(this)) >= outstandingAfter * FUSER_PAYOUT_PER_ZODIAC, "FUSER reserve invariant");
    }

    // ---------------------------------------------------------------- views

    function reserveFunded() public view returns (bool) {
        return _bal(CV, address(this)) >= REQUIRED_CV_RESERVE
            && _bal(FUSER, address(this)) >= REQUIRED_FUSER_RESERVE;
    }

    function reserveBalances() external view returns (uint256 cvBal, uint256 fuserBal) {
        return (_bal(CV, address(this)), _bal(FUSER, address(this)));
    }

    /// @notice Whole ZODIAC still outstanding (minted minus redeemed).
    function outstandingZodiac() external view returns (uint256) {
        return totalMinted - totalRedeemed;
    }

    // ---------------------------------------------------------------- ERC20 helpers

    function _bal(address token, address who) internal view returns (uint256) {
        (bool ok, bytes memory data) = token.staticcall(abi.encodeWithSelector(0x70a08231, who));
        require(ok && data.length >= 32, "balanceOf failed");
        return abi.decode(data, (uint256));
    }

    function _transfer(address token, address to, uint256 amount) internal {
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(0xa9059cbb, to, amount));
        require(ok && (data.length == 0 || (data.length >= 32 && abi.decode(data, (bool)))), "transfer failed");
    }

    function _transferFrom(address token, address from, address to, uint256 amount) internal {
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(0x23b872dd, from, to, amount));
        require(ok && (data.length == 0 || (data.length >= 32 && abi.decode(data, (bool)))), "transferFrom failed");
    }
}
