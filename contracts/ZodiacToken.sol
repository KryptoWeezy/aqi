// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// =============================================================================
//  ZodiacToken (ZODIAC)  -  PulseChain  -  FINAL SPEC (Dec 31, 2026)
//
//  - Max supply: 2,222 ZODIAC (18 decimals). No premine.
//  - The ONLY minter is the ZodiacSystem contract that deployed this token
//    (set immutably in the constructor). There is no owner and no admin.
//  - Mint-age lots: every mint creates a lot stamped with its mint time. Lots move
//    with the tokens on every transfer (oldest lots first, FIFO), so a lot keeps its
//    original mint time no matter who holds it. Only the system can consume lots,
//    and only through redeem, which requires every consumed lot to be >= 30 days old.
// =============================================================================

contract ZodiacToken {
    string public constant name = "Zodiac";
    string public constant symbol = "ZODIAC";
    uint8 public constant decimals = 18;

    /// @notice The ZodiacSystem contract. Only it can mint or redeem-burn.
    address public immutable system;

    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    struct Lot {
        uint64 mintedAt;
        uint192 amount;
    }

    mapping(address => Lot[]) private _lots;
    mapping(address => uint256) private _lotHead;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    constructor() {
        system = msg.sender;
    }

    // ---------------------------------------------------------------- ERC20

    function transfer(address to, uint256 amount) external returns (bool) {
        _transfer(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        uint256 a = allowance[from][msg.sender];
        if (a != type(uint256).max) {
            require(a >= amount, "allowance");
            allowance[from][msg.sender] = a - amount;
        }
        _transfer(from, to, amount);
        return true;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function _transfer(address from, address to, uint256 amount) internal {
        require(to != address(0), "to zero");
        uint256 b = balanceOf[from];
        require(b >= amount, "balance");
        unchecked {
            balanceOf[from] = b - amount;
            balanceOf[to] += amount;
        }
        if (from != to && amount > 0) _moveLots(from, to, amount);
        emit Transfer(from, to, amount);
    }

    // ---------------------------------------------------------------- system-only

    /// @notice Mint freshly burned-for ZODIAC and stamp a new lot with the current time.
    function systemMint(address to, uint256 amount, uint64 mintedAt) external {
        require(msg.sender == system, "only system");
        require(to != address(0), "to zero");
        totalSupply += amount;
        balanceOf[to] += amount;
        _pushLot(to, mintedAt, amount);
        emit Transfer(address(0), to, amount);
    }

    /// @notice Redeem-burn: consumes the holder's lots FIFO; every consumed lot must be
    ///         minted at or before maxMintedAt (= now - 30 days).
    function systemRedeemBurn(address from, uint256 amount, uint64 maxMintedAt) external {
        require(msg.sender == system, "only system");
        uint256 b = balanceOf[from];
        require(b >= amount, "balance");
        _consumeLots(from, amount, maxMintedAt);
        unchecked {
            balanceOf[from] = b - amount;
            totalSupply -= amount;
        }
        emit Transfer(from, address(0), amount);
    }

    // ---------------------------------------------------------------- lots

    function _pushLot(address who, uint64 t, uint256 amount) internal {
        Lot[] storage L = _lots[who];
        uint256 n = L.length;
        if (n > _lotHead[who]) {
            Lot storage last = L[n - 1];
            if (last.mintedAt == t) {
                last.amount += uint192(amount);
                return;
            }
        }
        L.push(Lot({mintedAt: t, amount: uint192(amount)}));
    }

    function _moveLots(address from, address to, uint256 amount) internal {
        Lot[] storage L = _lots[from];
        uint256 i = _lotHead[from];
        uint256 remaining = amount;
        while (remaining > 0) {
            Lot storage lot = L[i];
            uint256 avail = lot.amount;
            uint256 take = avail > remaining ? remaining : avail;
            _pushLot(to, lot.mintedAt, take);
            remaining -= take;
            if (take == avail) {
                i++;
            } else {
                lot.amount = uint192(avail - take);
            }
        }
        _lotHead[from] = i;
    }

    /// @dev Consumes amount from lots that are old enough (mintedAt <= maxMintedAt), oldest first.
    ///      Lots may be out of time order after transfers, so every lot is checked.
    function _consumeLots(address from, uint256 amount, uint64 maxMintedAt) internal {
        Lot[] storage L = _lots[from];
        uint256 n = L.length;
        uint256 remaining = amount;
        for (uint256 i = _lotHead[from]; i < n && remaining > 0; i++) {
            Lot storage lot = L[i];
            if (lot.mintedAt > maxMintedAt || lot.amount == 0) continue;
            uint256 avail = lot.amount;
            if (avail > remaining) {
                lot.amount = uint192(avail - remaining);
                remaining = 0;
            } else {
                lot.amount = 0;
                remaining -= avail;
            }
        }
        require(remaining == 0, "ZODIAC younger than 30 days");
        uint256 h = _lotHead[from];
        while (h < n && L[h].amount == 0) h++;
        _lotHead[from] = h;
    }

    /// @notice How much of holder's ZODIAC is at least 30 days old (redeemable now), in wei.
    function redeemableBalanceOf(address holder) external view returns (uint256 redeemable) {
        Lot[] storage L = _lots[holder];
        uint256 n = L.length;
        uint256 cutoff = block.timestamp >= 30 days ? block.timestamp - 30 days : 0;
        for (uint256 i = _lotHead[holder]; i < n; i++) {
            if (L[i].mintedAt <= cutoff) redeemable += L[i].amount;
        }
    }

    /// @notice Earliest time when any of the holder's ZODIAC becomes redeemable (0 if none held).
    function oldestLotRedeemableAt(address holder) external view returns (uint256) {
        uint256 best = type(uint256).max;
        uint256 n = _lots[holder].length;
        for (uint256 i = _lotHead[holder]; i < n; i++) {
            if (_lots[holder][i].amount > 0 && _lots[holder][i].mintedAt < best) best = _lots[holder][i].mintedAt;
        }
        return best == type(uint256).max ? 0 : best + 30 days;
    }

    /// @notice Active (unconsumed) lots of a holder: mint times and amounts.
    function lotsOf(address holder) external view returns (uint64[] memory times, uint256[] memory amounts) {
        uint256 h = _lotHead[holder];
        uint256 n = _lots[holder].length - h;
        times = new uint64[](n);
        amounts = new uint256[](n);
        for (uint256 i = 0; i < n; i++) {
            times[i] = _lots[holder][h + i].mintedAt;
            amounts[i] = _lots[holder][h + i].amount;
        }
    }
}
