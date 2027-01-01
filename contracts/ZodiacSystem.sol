// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// =============================================================================
//  ZodiacSystem  -  PulseChain  -  FINAL SPEC (Dec 31, 2026)
//
//  Deploys its own ZodiacToken (ZODIAC) in the constructor; it is the token's only minter.
//
//  MINT    burn exactly 222,222 AQI -> 1 ZODIAC (whole ZODIAC only). AQI goes to 0x...dEaD.
//          Max 2,222 ZODIAC ever (redeemed ZODIAC never frees room).
//          Global cap: 22 ZODIAC per rolling 24 hours, across all minters.
//  REDEEM  burn 1 ZODIAC -> 69 MINTER + 222 CV + 9 FUSEr. Only ZODIAC whose mint lot
//          is at least 30 days old can be redeemed (lots follow the tokens on transfer).
//  RESERVE preload 2,222 x 69 = 153,318 MINTER; 2,222 x 222 = 493,284 CV;
//          2,222 x 9 = 19,998 FUSEr.
//          Minting is disabled until start() is called. start() is one-way, only the
//          deployer, and only when the reserve holds the full amount of all three.
//          After start() there are NO owner/admin functions: no withdraw, no pause,
//          no parameter changes. Anyone may add reserve tokens (donations) any time.
//  Invariant: MINTER reserve >= outstanding ZODIAC x 69; CV reserve >= outstanding ZODIAC x 222;
//             FUSEr reserve >= outstanding ZODIAC x 9.
// =============================================================================

import {ZodiacToken} from "./ZodiacToken.sol";

contract ZodiacSystem {
    uint256 private constant NOT_ENTERED = 1;
    uint256 private constant ENTERED = 2;

    address public constant AQI = 0x4F9c985a762875f0A12C11eBA850b2945aEFD964;
    address public constant MINTER = 0x50E40a777ba7dd8B57f12BB8531dD999BDeb5bA1;
    address public constant CV = 0x83c8b596B0825326707F5BC88E2bd2a052d3FfBa;
    address public constant FUSER = 0x2E4F88000eEbc128A2747064fE8b082e992d91fb;
    address public constant DEAD = 0x000000000000000000000000000000000000dEaD;

    uint256 public constant MAX_SUPPLY = 2222;            // whole ZODIAC
    uint256 public constant AQI_PER_ZODIAC = 222_222e18;  // AQI burned per 1 ZODIAC
    uint256 public constant MINTER_PAYOUT_PER_ZODIAC = 69e18; // MINTER per 1 ZODIAC
    uint256 public constant CV_PAYOUT_PER_ZODIAC = 222e18;    // CV per 1 ZODIAC
    uint256 public constant FUSER_PAYOUT_PER_ZODIAC = 9e18; // FUSEr per 1 ZODIAC
    uint256 public constant REQUIRED_MINTER_RESERVE = 2222 * 69e18;  // 153,318e18 MINTER
    uint256 public constant REQUIRED_CV_RESERVE = 2222 * 222e18;     // 493,284e18 CV
    uint256 public constant REQUIRED_FUSER_RESERVE = 2222 * 9e18; // 19,998e18 FUSEr
    uint256 public constant DAILY_MINT_CAP = 22;          // whole ZODIAC per rolling 24h
    uint256 public constant REDEEM_DELAY = 30 days;
    uint256 public constant DAY = 24 hours;

    ZodiacToken public immutable zodiac;
    address public immutable deployer;

    bool public started;
    uint256 public startedAt;
    uint256 public totalMinted;   // whole ZODIAC, cumulative, never decreases
    uint256 public totalRedeemed; // whole ZODIAC, cumulative

    // rolling 24h window of mints (ring buffer)
    struct MintRecord { uint64 time; uint64 amount; }
    MintRecord[] private _mints;
    uint256 private _mintHead;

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

    /// @notice Add a reserve token (MINTER, CV or FUSEr). Anyone may fund, before or after start.
    ///         Pulls with transferFrom, so approve this contract first.
    function fund(address token, uint256 amount) external nonReentrant {
        require(token == MINTER || token == CV || token == FUSER, "not a reserve token");
        require(amount > 0, "zero amount");
        uint256 before = _bal(token, address(this));
        _transferFrom(token, msg.sender, address(this), amount);
        uint256 got = _bal(token, address(this)) - before;
        require(got == amount, "reserve token taxed");
        emit ReserveFunded(msg.sender, token, got);
    }

    /// @notice One-way start. Only the deployer, only once, only when MINTER holds at least
    ///         153,318, CV holds at least 493,284, and FUSEr holds at least 19,998. After this, minting opens and nobody has
    ///         any admin power over this contract.
    function start() external {
        require(msg.sender == deployer, "only deployer");
        require(!started, "already started");
        require(reserveFunded(), "reserve not fully funded");
        started = true;
        startedAt = block.timestamp;
        emit Started(block.timestamp);
    }

    // ---------------------------------------------------------------- mint

    /// @notice Burn zodiacCount x 222,222 AQI and receive zodiacCount whole ZODIAC.
    function mint(uint256 zodiacCount) external nonReentrant {
        require(started, "not started");
        require(zodiacCount > 0, "zero amount");
        require(totalMinted + zodiacCount <= MAX_SUPPLY, "max supply 2,222 reached");
        require(mintedLast24h() + zodiacCount <= DAILY_MINT_CAP, "daily cap 22 reached");

        uint256 outstanding = totalMinted - totalRedeemed; // before this mint
        uint256 aqiAmount = zodiacCount * AQI_PER_ZODIAC;
        uint256 deadBefore = _bal(AQI, DEAD);
        _transferFrom(AQI, msg.sender, DEAD, aqiAmount);
        require(_bal(AQI, DEAD) - deadBefore == aqiAmount, "AQI burn short");

        totalMinted += zodiacCount;
        _mints.push(MintRecord({time: uint64(block.timestamp), amount: uint64(zodiacCount)}));
        zodiac.systemMint(msg.sender, zodiacCount * 1e18, uint64(block.timestamp));

        _checkInvariant(outstanding + zodiacCount);
        emit Minted(msg.sender, zodiacCount, aqiAmount);
    }

    // ---------------------------------------------------------------- redeem

    /// @notice Burn zodiacCount whole ZODIAC (each at least 30 days old) for
    ///         zodiacCount x 69 MINTER, zodiacCount x 222 CV, plus zodiacCount x 9 FUSEr.
    function redeem(uint256 zodiacCount) external nonReentrant {
        require(started, "not started");
        require(zodiacCount > 0, "zero amount");
        require(block.timestamp >= REDEEM_DELAY, "too early");
        uint256 outstanding = totalMinted - totalRedeemed;
        require(zodiacCount <= outstanding, "more than outstanding");

        zodiac.systemRedeemBurn(msg.sender, zodiacCount * 1e18, uint64(block.timestamp - REDEEM_DELAY));
        totalRedeemed += zodiacCount;

        _payOut(MINTER, zodiacCount * MINTER_PAYOUT_PER_ZODIAC);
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
        require(_bal(MINTER, address(this)) >= outstandingAfter * MINTER_PAYOUT_PER_ZODIAC, "MINTER reserve invariant");
        require(_bal(CV, address(this)) >= outstandingAfter * CV_PAYOUT_PER_ZODIAC, "CV reserve invariant");
        require(_bal(FUSER, address(this)) >= outstandingAfter * FUSER_PAYOUT_PER_ZODIAC, "FUSER reserve invariant");
    }

    // ---------------------------------------------------------------- views

    function reserveFunded() public view returns (bool) {
        return _bal(MINTER, address(this)) >= REQUIRED_MINTER_RESERVE && _bal(CV, address(this)) >= REQUIRED_CV_RESERVE
            && _bal(FUSER, address(this)) >= REQUIRED_FUSER_RESERVE;
    }

    function reserveBalances() external view returns (uint256 minterBal, uint256 cvBal, uint256 fuserBal) {
        return (_bal(MINTER, address(this)), _bal(CV, address(this)), _bal(FUSER, address(this)));
    }

    /// @notice ZODIAC minted in the last rolling 24 hours.
    function mintedLast24h() public view returns (uint256 sum) {
        uint256 n = _mints.length;
        for (uint256 i = _mintHead; i < n; i++) {
            if (block.timestamp - _mints[i].time < DAY) sum += _mints[i].amount;
        }
    }

    function dailyMintRemaining() external view returns (uint256) {
        uint256 m = mintedLast24h();
        uint256 left = m >= DAILY_MINT_CAP ? 0 : DAILY_MINT_CAP - m;
        uint256 supplyLeft = MAX_SUPPLY - totalMinted;
        return left < supplyLeft ? left : supplyLeft;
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
