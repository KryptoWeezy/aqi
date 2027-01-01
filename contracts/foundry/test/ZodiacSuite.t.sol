// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// ZODIAC final spec tests (Jan 1, 2027): 2,222 max, 22 cycles x 101, 2,777 to 10,666 AQI per ZODIAC,
// redeem 1 ZODIAC -> 369 CV + 9 FUSEr, no daily cap, 30-day redeem delay.

import {Test} from "forge-std/Test.sol";
import {ZodiacToken} from "../src/ZodiacToken.sol";
import {ZodiacSystem} from "../src/ZodiacSystem.sol";

contract MockTok {
    uint8 public decimals = 18;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    uint256 public feeBps;
    bool public reenter;
    address public target;
    function setFee(uint256 b) external { feeBps = b; }
    function setReenter(address t) external { reenter = true; target = t; }
    function mint(address to, uint256 a) external { balanceOf[to] += a; }
    function approve(address s, uint256 a) external returns (bool) { allowance[msg.sender][s] = a; return true; }
    function transfer(address to, uint256 a) external returns (bool) {
        _move(msg.sender, to, a);
        if (reenter) { reenter = false; ZodiacSystem(target).redeem(1); }
        return true;
    }
    function transferFrom(address f, address t, uint256 a) external returns (bool) {
        uint256 al = allowance[f][msg.sender];
        require(al >= a, "allowance");
        if (al != type(uint256).max) allowance[f][msg.sender] = al - a;
        _move(f, t, a);
        return true;
    }
    function _move(address f, address t, uint256 a) internal {
        require(balanceOf[f] >= a, "balance");
        balanceOf[f] -= a;
        uint256 fee = a * feeBps / 10_000;
        balanceOf[t] += a - fee;
    }
}

contract ZodiacSuiteTest is Test {
    MockTok aqi; MockTok cv; MockTok fuser;
    ZodiacSystem sys;
    ZodiacToken z;

    address owner = address(this);
    address alice = address(0xA11CE);
    address bob = address(0xB0B);
    address carol = address(0xCA401);
    address constant DEAD = 0x000000000000000000000000000000000000dEaD;
    uint256 constant REQ = 819_918e18;
    uint256 constant TOTAL_BURN = 14_935_173e18;
    uint256 constant FREQ = 19_998e18;

    function setUp() public {
        vm.warp(1_800_000_000);
        aqi = new MockTok(); cv = new MockTok(); fuser = new MockTok();
        vm.etch(0x4F9c985a762875f0A12C11eBA850b2945aEFD964, address(aqi).code);
            vm.etch(0x83c8b596B0825326707F5BC88E2bd2a052d3FfBa, address(cv).code);
        vm.etch(0x2E4F88000eEbc128A2747064fE8b082e992d91fb, address(fuser).code);
        aqi = MockTok(0x4F9c985a762875f0A12C11eBA850b2945aEFD964);
        cv = MockTok(0x83c8b596B0825326707F5BC88E2bd2a052d3FfBa);
        fuser = MockTok(0x2E4F88000eEbc128A2747064fE8b082e992d91fb);

        sys = new ZodiacSystem();
        z = sys.zodiac();

        cv.mint(owner, REQ * 2); fuser.mint(owner, REQ * 2);
        cv.approve(address(sys), type(uint256).max);
        fuser.approve(address(sys), type(uint256).max);

        address[3] memory us = [alice, bob, carol];
        for (uint256 i = 0; i < 3; i++) {
            aqi.mint(us[i], TOTAL_BURN);
            vm.prank(us[i]);
            aqi.approve(address(sys), type(uint256).max);
        }
    }

    function _fundAll() internal {
        sys.fund(address(cv), REQ);
        sys.fund(address(fuser), FREQ);
    }

    function _launch() internal { _fundAll(); sys.start(); }

    function _mint(address who, uint256 n) internal { vm.prank(who); sys.mint(n); }

    // ------------------------------------------------------------ constants & supply math

    function test_Constants() public view {
        assertEq(sys.MAX_SUPPLY(), 2222);
        assertEq(sys.CYCLE_COUNT(), 22);
        assertEq(sys.ZODIAC_PER_CYCLE(), 101);
        assertEq(sys.CYCLE_COUNT() * sys.ZODIAC_PER_CYCLE(), sys.MAX_SUPPLY());
        assertEq(sys.CV_PAYOUT_PER_ZODIAC(), 369e18);
        assertEq(sys.REQUIRED_CV_RESERVE(), 819_918e18);
        assertEq(sys.REQUIRED_CV_RESERVE(), 2222 * 369 * 1e18);
        assertEq(sys.FUSER_PAYOUT_PER_ZODIAC(), 9e18);
        assertEq(sys.REQUIRED_FUSER_RESERVE(), 19_998e18);
        assertEq(sys.REQUIRED_FUSER_RESERVE(), 2222 * 9 * 1e18);
        assertEq(sys.TOTAL_AQI_BURN(), TOTAL_BURN);
        assertEq(sys.REDEEM_DELAY(), 30 days);
        assertEq(z.decimals(), 18);
        assertEq(z.system(), address(sys));
        assertEq(z.totalSupply(), 0);
    }

    function test_CannotMintBeforeFundedOrStarted() public {
        vm.prank(alice);
        vm.expectRevert("not started");
        sys.mint(1);

        sys.fund(address(cv), REQ);
        sys.fund(address(fuser), FREQ - 1);
        assertFalse(sys.reserveFunded());
        vm.expectRevert("reserve not fully funded");
        sys.start();

        vm.prank(alice);
        vm.expectRevert("not started");
        sys.mint(1);

        sys.fund(address(fuser), 1);
        assertTrue(sys.reserveFunded());
        vm.prank(bob);
        vm.expectRevert("only deployer");
        sys.start();
        sys.start();
        assertTrue(sys.started());
        vm.expectRevert("already started");
        sys.start();
    }

    function test_CannotStartWithCvShort() public {
        sys.fund(address(fuser), FREQ);
        sys.fund(address(cv), REQ - 1);
        assertFalse(sys.reserveFunded());
        vm.expectRevert("reserve not fully funded");
        sys.start();
        sys.fund(address(cv), 1);
        assertTrue(sys.reserveFunded());
        sys.start();
        assertTrue(sys.started());
    }

    function test_FullyFundedStillWaitsForDeployerStart() public {
        _fundAll();
        vm.warp(vm.getBlockTimestamp() + 90 days);
        assertTrue(sys.reserveFunded());
        assertFalse(sys.started());
        vm.prank(alice);
        vm.expectRevert("not started");
        sys.mint(1);
        sys.start();
        _mint(alice, 1);
        assertEq(sys.totalMinted(), 1);
    }

    function test_FundRejectsOtherTokens() public {
        address removed = 0x50E40a777ba7dd8B57f12BB8531dD999BDeb5bA1;
        vm.expectRevert("not a reserve token");
        sys.fund(removed, 1);
        vm.expectRevert("not a reserve token");
        sys.fund(address(aqi), 1);
    }

    function test_MintBurnsExactAQIToDead() public {
        _launch();
        uint256 a0 = aqi.balanceOf(alice);
        _mint(alice, 3);
        assertEq(a0 - aqi.balanceOf(alice), 3 * 2_777e18);
        assertEq(aqi.balanceOf(DEAD), 3 * 2_777e18);
        assertEq(z.balanceOf(alice), 3e18);
        assertEq(sys.totalMinted(), 3);
    }

    function test_OnlySystemCanMintToken() public {
        vm.expectRevert("only system");
        z.systemMint(alice, 1e18, uint64(block.timestamp));
        vm.expectRevert("only system");
        z.systemRedeemBurn(alice, 1e18, uint64(block.timestamp));
    }

    // ------------------------------------------------------------ cycles & no daily cap

    function _expectedPrice(uint256 k) internal pure returns (uint256) {
        return (2777 + (2 * k * 7889 + 21) / 42) * 1e18;
    }

    function test_PerCyclePricing() public {
        _launch();
        uint256 cumulative = 0;
        for (uint256 k = 0; k < 22; k++) {
            uint256 price = _expectedPrice(k);
            assertEq(sys.currentCycle(), k);
            assertEq(sys.remainingInCycle(), 101);
            assertEq(sys.currentPriceAQI(), price);
            assertEq(sys.priceForCycle(k), price);
            assertEq(sys.quote(1), price);
            assertEq(sys.quote(101), 101 * price);

            uint256 before = aqi.balanceOf(DEAD);
            _mint(alice, 1);
            assertEq(aqi.balanceOf(DEAD) - before, price);
            assertEq(sys.currentCycle(), k);
            assertEq(sys.remainingInCycle(), 100);

            _mint(alice, 99);
            assertEq(sys.currentCycle(), k);
            assertEq(sys.remainingInCycle(), 1);
            assertEq(sys.currentPriceAQI(), price);
            _mint(bob, 1);
            assertEq(aqi.balanceOf(DEAD) - before, 101 * price);
            cumulative += 101 * price;
        }
        assertEq(sys.priceForCycle(0), 2777e18);
        assertEq(sys.priceForCycle(21), 10666e18);
        assertEq(cumulative, TOTAL_BURN);
        assertEq(aqi.balanceOf(DEAD), TOTAL_BURN);
        assertEq(sys.currentCycle(), 22);
        assertEq(sys.remainingInCycle(), 0);
        assertEq(sys.currentPriceAQI(), 0);
        vm.expectRevert("invalid cycle");
        sys.priceForCycle(22);
    }

    function test_CrossBoundaryMintChargesEachCycle() public {
        _launch();
        assertEq(sys.quote(0), 0);
        _mint(alice, 100);
        uint256 before = aqi.balanceOf(alice);
        uint256 expected = 2777e18 + 101 * 3153e18 + 101 * 3528e18 + 2 * 3904e18;
        assertEq(sys.quote(205), expected);
        vm.prank(alice);
        vm.expectEmit(true, false, false, true, address(sys));
        emit ZodiacSystem.Minted(alice, 205, expected);
        sys.mint(205);
        assertEq(before - aqi.balanceOf(alice), expected);
        assertEq(sys.totalMinted(), 305);
        assertEq(sys.currentCycle(), 3);
        assertEq(sys.remainingInCycle(), 99);
        assertEq(sys.currentPriceAQI(), 3904e18);
    }

    function test_RedemptionDoesNotResetCyclePrice() public {
        _launch();
        _mint(alice, 101);
        vm.warp(vm.getBlockTimestamp() + 30 days);
        vm.prank(alice);
        sys.redeem(101);
        assertEq(sys.currentCycle(), 1);
        assertEq(sys.remainingInCycle(), 101);
        assertEq(sys.currentPriceAQI(), 3153e18);
        _mint(bob, 1);
        assertEq(aqi.balanceOf(DEAD), 101 * 2777e18 + 3153e18);
    }

    function test_NoDailyCapFirstComeFirstServed() public {
        _launch();
        uint256 t = vm.getBlockTimestamp();
        _mint(bob, 500);
        _mint(alice, 1000);
        assertEq(vm.getBlockTimestamp(), t);
        assertEq(z.balanceOf(bob), 500e18);
        assertEq(z.balanceOf(alice), 1000e18);
        uint256 rest = sys.quote(722);
        uint256 before = aqi.balanceOf(carol);
        _mint(carol, 722);
        assertEq(before - aqi.balanceOf(carol), rest);
        assertEq(aqi.balanceOf(DEAD), TOTAL_BURN);
        assertEq(sys.totalMinted(), 2222);
        vm.prank(alice);
        vm.expectRevert("max supply 2,222 reached");
        sys.mint(1);
    }

    function test_InvalidMintAmounts() public {
        _launch();
        vm.prank(alice);
        vm.expectRevert("zero amount");
        sys.mint(0);
        vm.prank(alice);
        vm.expectRevert("max supply 2,222 reached");
        sys.mint(2223);
        vm.prank(alice);
        vm.expectRevert();
        sys.mint(type(uint256).max);
        assertEq(sys.totalMinted(), 0);
    }

    // ------------------------------------------------------------ 30-day lock & transfer bypass

    function test_RedeemLocked30Days() public {
        _launch();
        _mint(alice, 2);
        vm.warp(vm.getBlockTimestamp() + 30 days - 1);
        vm.prank(alice);
        vm.expectRevert("ZODIAC younger than 30 days");
        sys.redeem(1);
        vm.warp(vm.getBlockTimestamp() + 1);
        vm.prank(alice);
        sys.redeem(1);
        assertEq(cv.balanceOf(alice), 369e18);
        assertEq(fuser.balanceOf(alice), 9e18);
        assertEq(z.balanceOf(alice), 1e18);
        assertEq(z.totalSupply(), 1e18);
    }

    function test_TransferDoesNotBypassAge_FreshWallet() public {
        _launch();
        _mint(alice, 1);
        vm.prank(alice);
        z.transfer(bob, 1e18);
        vm.warp(vm.getBlockTimestamp() + 29 days);
        vm.prank(bob);
        vm.expectRevert("ZODIAC younger than 30 days");
        sys.redeem(1);
        // hopping through more wallets does not reset or bypass
        vm.prank(bob);
        z.transfer(carol, 1e18);
        vm.prank(carol);
        z.transfer(alice, 1e18);
        vm.prank(alice);
        vm.expectRevert("ZODIAC younger than 30 days");
        sys.redeem(1);
        vm.warp(vm.getBlockTimestamp() + 1 days);
        vm.prank(alice);
        sys.redeem(1);
        assertEq(fuser.balanceOf(alice), 9e18);
    }

    function test_TransferDoesNotBypassAge_MixedLots() public {
        _launch();
        _mint(bob, 1); // bob mints on day 0
        vm.warp(vm.getBlockTimestamp() + 20 days);
        _mint(alice, 1); // alice mints on day 20
        vm.warp(vm.getBlockTimestamp() + 10 days); // day 30: bob's is 30d old, alice's is 10d old
        // alice sends her young ZODIAC to bob, hoping to redeem against bob's old lot? No: only 1 old.
        vm.prank(alice);
        z.transfer(bob, 1e18);
        assertEq(z.redeemableBalanceOf(bob), 1e18);
        vm.prank(bob);
        sys.redeem(1);
        vm.prank(bob);
        vm.expectRevert("ZODIAC younger than 30 days");
        sys.redeem(1);

        // reverse: old ZODIAC sent to a wallet holding young ZODIAC stays redeemable, young does not
        vm.warp(vm.getBlockTimestamp() + 1 days);
        _mint(carol, 1); // day 31
    }

    function test_OldLotReceivedAfterYoungLotIsRedeemable() public {
        _launch();
        _mint(bob, 1); // day 0
        vm.warp(vm.getBlockTimestamp() + 25 days);
        _mint(alice, 1); // day 25, alice holds young
        vm.prank(bob);
        z.transfer(alice, 1e18); // alice: [young day25, old day0]
        vm.warp(vm.getBlockTimestamp() + 5 days); // day 30
        assertEq(z.redeemableBalanceOf(alice), 1e18);
        vm.prank(alice);
        sys.redeem(1); // consumes the old lot even though it sits behind the young one
        assertEq(z.balanceOf(alice), 1e18);
        vm.prank(alice);
        vm.expectRevert("ZODIAC younger than 30 days");
        sys.redeem(1);
        vm.warp(vm.getBlockTimestamp() + 25 days);
        vm.prank(alice);
        sys.redeem(1);
    }

    function test_PartialLotTransferKeepsAge() public {
        _launch();
        _mint(alice, 2);
        vm.prank(alice);
        z.transfer(bob, 0.5e18);
        vm.warp(vm.getBlockTimestamp() + 30 days);
        vm.prank(bob);
        vm.expectRevert(); // whole units only in effect: 0.5 < 1, balance too low
        sys.redeem(1);
        vm.prank(alice);
        z.transfer(bob, 0.5e18);
        vm.prank(bob);
        sys.redeem(1);
        assertEq(cv.balanceOf(bob), 369e18);
    }

    function test_ApproveTransferFromKeepsAge() public {
        _launch();
        _mint(alice, 1);
        vm.prank(alice);
        z.approve(bob, 1e18);
        vm.prank(bob);
        z.transferFrom(alice, bob, 1e18);
        vm.prank(bob);
        vm.expectRevert("ZODIAC younger than 30 days");
        sys.redeem(1);
    }

    // ------------------------------------------------------------ full supply

    function test_FullSupplyAndReserveExactlySufficient() public {
        _launch();
        uint256 split = 1111;
        assertEq(sys.quote(2222), TOTAL_BURN);
        _mint(alice, split);
        _mint(bob, 2222 - split);
        assertEq(sys.totalMinted(), 2222);
        assertEq(z.totalSupply(), 2222e18);
        assertEq(aqi.balanceOf(DEAD), 14_935_173e18);
        vm.prank(carol);
        vm.expectRevert("max supply 2,222 reached");
        sys.mint(1);

        (uint256 c, uint256 f) = sys.reserveBalances();
        assertEq(c, 819_918e18);
        assertEq(f, 19_998e18);

        vm.warp(vm.getBlockTimestamp() + 30 days);
        uint256 a = z.balanceOf(alice) / 1e18;
        uint256 b = z.balanceOf(bob) / 1e18;
        assertEq(a + b, 2222);
        vm.prank(alice);
        sys.redeem(a);
        vm.prank(bob);
        sys.redeem(b - 1);
        assertEq(cv.balanceOf(address(sys)), 369e18);
        assertEq(fuser.balanceOf(address(sys)), 9e18);
        vm.prank(bob);
        sys.redeem(1);
        assertEq(sys.totalRedeemed(), 2222);
        assertEq(z.totalSupply(), 0);
        assertEq(cv.balanceOf(address(sys)), 0);
        assertEq(fuser.balanceOf(address(sys)), 0);
        assertEq(cv.balanceOf(alice) + cv.balanceOf(bob), REQ);
        assertEq(fuser.balanceOf(alice) + fuser.balanceOf(bob), FREQ);
        assertEq(aqi.balanceOf(DEAD), TOTAL_BURN);
        // redeemed ZODIAC never frees cap room
        vm.prank(carol);
        vm.expectRevert("max supply 2,222 reached");
        sys.mint(1);
    }

    function test_InvariantHoldsThroughout() public {
        _launch();
        for (uint256 d = 0; d < 5; d++) {
            _mint(alice, 22);
            vm.warp(vm.getBlockTimestamp() + 1 days);
        }
        vm.warp(vm.getBlockTimestamp() + 30 days);
        vm.prank(alice);
        sys.redeem(50);
        uint256 outstanding = sys.outstandingZodiac();
        assertEq(outstanding, 60);
        assertGe(cv.balanceOf(address(sys)), outstanding * 369e18);
        assertGe(fuser.balanceOf(address(sys)), outstanding * 9e18);
        assertEq(fuser.balanceOf(address(sys)), FREQ - 50 * 9e18); // 50 redeemed
    }

    // ------------------------------------------------------------ reentrancy

    function test_ReentrancyOnRedeemPayoutBlocked() public {
        _launch();
        _mint(alice, 2);
        vm.warp(vm.getBlockTimestamp() + 30 days);
        cv.setReenter(address(sys));
        vm.prank(alice);
        vm.expectRevert();
        sys.redeem(1);
    }

    // ------------------------------------------------------------ no admin

    function test_NoAdminFunctionsExist() public {
        _launch();
        string[12] memory sigs = [
            "withdraw(address,uint256)", "withdraw(address)", "rescue(address,uint256)", "pause()", "unpause()",
            "setDailyCap(uint256)", "setAqiPerZodiac(uint256)", "transferOwnership(address)", "renounceOwnership()",
            "emergencyWithdraw()", "upgradeTo(address)", "stop()"
        ];
        for (uint256 i = 0; i < sigs.length; i++) {
            (bool ok,) = address(sys).call(abi.encodeWithSignature(sigs[i], address(cv), 1));
            assertFalse(ok, sigs[i]);
        }
        (bool ok2,) = address(sys).call(abi.encodeWithSignature("start()"));
        assertFalse(ok2);
        // ETH not accepted, no hidden payable admin
        (bool ok3,) = address(sys).call{value: 0}("");
        assertFalse(ok3);
    }

    function test_ReserveCannotBePulledByAnyone() public {
        _launch();
        vm.prank(alice);
        vm.expectRevert();
        cv.transferFrom(address(sys), alice, 1);
        vm.prank(alice);
        vm.expectRevert();
        fuser.transferFrom(address(sys), alice, 1);
    }

    function test_TaxedFundingRejected() public {
        cv.setFee(100);
        vm.expectRevert("reserve token taxed");
        sys.fund(address(cv), 100e18);
        cv.setFee(0);
        fuser.setFee(100);
        vm.expectRevert("reserve token taxed");
        sys.fund(address(fuser), 100e18);
        assertEq(cv.balanceOf(address(sys)), 0);
        assertEq(fuser.balanceOf(address(sys)), 0);
    }

    function test_TaxedAQIBurnRejected() public {
        _launch();
        aqi.setFee(100);
        vm.prank(alice);
        vm.expectRevert("AQI burn short");
        sys.mint(1);
        assertEq(sys.totalMinted(), 0);
        assertEq(z.totalSupply(), 0);
    }

    function test_PayoutTaxRejected() public {
        _launch();
        _mint(alice, 1);
        vm.warp(vm.getBlockTimestamp() + 30 days);
        fuser.setFee(100);
        vm.prank(alice);
        vm.expectRevert("payout short");
        sys.redeem(1);
        assertEq(z.balanceOf(alice), 1e18);
        assertEq(cv.balanceOf(address(sys)), REQ);
    }

    function test_InvariantBlocksUnderBackedMint() public {
        _launch();
        deal(address(cv), address(sys), 0);
        vm.prank(alice);
        vm.expectRevert("CV reserve invariant");
        sys.mint(1);
        deal(address(cv), address(sys), REQ);
        deal(address(fuser), address(sys), 0);
        vm.prank(alice);
        vm.expectRevert("FUSER reserve invariant");
        sys.mint(1);
    }

    function test_CannotRedeemAnotherWalletsZodiac() public {
        _launch();
        _mint(alice, 1);
        vm.warp(vm.getBlockTimestamp() + 30 days);
        vm.prank(bob);
        vm.expectRevert();
        sys.redeem(1);
        assertEq(z.balanceOf(alice), 1e18);
    }

    function test_ReentrancyOnFuserPayoutBlocked() public {
        _launch();
        _mint(alice, 2);
        vm.warp(vm.getBlockTimestamp() + 30 days);
        fuser.setReenter(address(sys));
        vm.prank(alice);
        vm.expectRevert("transfer failed");
        sys.redeem(1);
        assertEq(z.balanceOf(alice), 2e18);
    }

    function testFuzz_QuoteMatchesPerTokenSum(uint256 first, uint256 next) public {
        first = bound(first, 0, 2221);
        _launch();
        if (first > 0) _mint(alice, first);
        next = bound(next, 1, 2222 - first);
        uint256 sample = next > 300 ? 300 : next;
        uint256 sum = 0;
        for (uint256 i = 0; i < sample; i++) sum += _expectedPrice((first + i) / 101);
        assertEq(sys.quote(sample), sum);
    }
}
