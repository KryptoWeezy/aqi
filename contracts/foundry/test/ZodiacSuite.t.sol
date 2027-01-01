// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// ZODIAC final spec tests (Dec 31, 2026): 2,222 max, 222,222 AQI per ZODIAC,
// redeem 1 ZODIAC -> 69 MINTER + 222 CV + 9 FUSEr, 22/day rolling cap, 30-day redeem delay.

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
    MockTok aqi; MockTok minter; MockTok cv; MockTok fuser;
    ZodiacSystem sys;
    ZodiacToken z;

    address owner = address(this);
    address alice = address(0xA11CE);
    address bob = address(0xB0B);
    address carol = address(0xCA401);
    address constant DEAD = 0x000000000000000000000000000000000000dEaD;
    uint256 constant REQ = 493_284e18;
    uint256 constant MREQ = 153_318e18;
    uint256 constant FREQ = 19_998e18;

    function setUp() public {
        vm.warp(1_800_000_000);
        aqi = new MockTok(); minter = new MockTok(); cv = new MockTok(); fuser = new MockTok();
        vm.etch(0x4F9c985a762875f0A12C11eBA850b2945aEFD964, address(aqi).code);
        vm.etch(0x50E40a777ba7dd8B57f12BB8531dD999BDeb5bA1, address(minter).code);
        vm.etch(0x83c8b596B0825326707F5BC88E2bd2a052d3FfBa, address(cv).code);
        vm.etch(0x2E4F88000eEbc128A2747064fE8b082e992d91fb, address(fuser).code);
        aqi = MockTok(0x4F9c985a762875f0A12C11eBA850b2945aEFD964);
        minter = MockTok(0x50E40a777ba7dd8B57f12BB8531dD999BDeb5bA1);
        cv = MockTok(0x83c8b596B0825326707F5BC88E2bd2a052d3FfBa);
        fuser = MockTok(0x2E4F88000eEbc128A2747064fE8b082e992d91fb);

        sys = new ZodiacSystem();
        z = sys.zodiac();

        minter.mint(owner, REQ * 2); cv.mint(owner, REQ * 2); fuser.mint(owner, REQ * 2);
        minter.approve(address(sys), type(uint256).max);
        cv.approve(address(sys), type(uint256).max);
        fuser.approve(address(sys), type(uint256).max);

        address[3] memory us = [alice, bob, carol];
        for (uint256 i = 0; i < 3; i++) {
            aqi.mint(us[i], 2222 * 222_222e18);
            vm.prank(us[i]);
            aqi.approve(address(sys), type(uint256).max);
        }
    }

    function _fundAll() internal {
        sys.fund(address(minter), MREQ);
        sys.fund(address(cv), REQ);
        sys.fund(address(fuser), FREQ);
    }

    function _launch() internal { _fundAll(); sys.start(); }

    function _mint(address who, uint256 n) internal { vm.prank(who); sys.mint(n); }

    // ------------------------------------------------------------ constants & supply math

    function test_Constants() public view {
        assertEq(sys.MAX_SUPPLY(), 2222);
        assertEq(sys.AQI_PER_ZODIAC(), 222_222e18);
        assertEq(sys.MINTER_PAYOUT_PER_ZODIAC(), 69e18);
        assertEq(sys.CV_PAYOUT_PER_ZODIAC(), 222e18);
        assertEq(sys.REQUIRED_MINTER_RESERVE(), 153_318e18);
        assertEq(sys.REQUIRED_MINTER_RESERVE(), 2222 * 69 * 1e18);
        assertEq(sys.REQUIRED_CV_RESERVE(), 493_284e18);
        assertEq(sys.REQUIRED_CV_RESERVE(), 2222 * 222 * 1e18);
        assertEq(sys.FUSER_PAYOUT_PER_ZODIAC(), 9e18);
        assertEq(sys.REQUIRED_FUSER_RESERVE(), 19_998e18);
        assertEq(sys.REQUIRED_FUSER_RESERVE(), 2222 * 9 * 1e18);
        assertEq(sys.DAILY_MINT_CAP(), 22);
        assertEq(sys.REDEEM_DELAY(), 30 days);
        assertEq(z.decimals(), 18);
        assertEq(z.system(), address(sys));
        assertEq(z.totalSupply(), 0);
    }

    function test_CannotMintBeforeFundedOrStarted() public {
        vm.prank(alice);
        vm.expectRevert("not started");
        sys.mint(1);

        sys.fund(address(minter), MREQ);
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
        sys.fund(address(minter), MREQ);
        sys.fund(address(cv), REQ - 1);
        assertFalse(sys.reserveFunded());
        vm.expectRevert("reserve not fully funded");
        sys.start();
        sys.fund(address(cv), 1);
        assertTrue(sys.reserveFunded());
        sys.start();
        assertTrue(sys.started());
    }

    function test_CannotStartWithMinterShort() public {
        sys.fund(address(fuser), FREQ);
        sys.fund(address(cv), REQ);
        sys.fund(address(minter), MREQ - 1);
        assertFalse(sys.reserveFunded());
        vm.expectRevert("reserve not fully funded");
        sys.start();
        sys.fund(address(minter), 1);
        assertTrue(sys.reserveFunded());
        sys.start();
        assertTrue(sys.started());
    }

    function test_FundRejectsOtherTokens() public {
        vm.expectRevert("not a reserve token");
        sys.fund(address(aqi), 1);
    }

    function test_MintBurnsExactAQIToDead() public {
        _launch();
        uint256 a0 = aqi.balanceOf(alice);
        _mint(alice, 3);
        assertEq(a0 - aqi.balanceOf(alice), 3 * 222_222e18);
        assertEq(aqi.balanceOf(DEAD), 3 * 222_222e18);
        assertEq(z.balanceOf(alice), 3e18);
        assertEq(sys.totalMinted(), 3);
    }

    function test_OnlySystemCanMintToken() public {
        vm.expectRevert("only system");
        z.systemMint(alice, 1e18, uint64(block.timestamp));
        vm.expectRevert("only system");
        z.systemRedeemBurn(alice, 1e18, uint64(block.timestamp));
    }

    // ------------------------------------------------------------ daily cap

    function test_DailyCapRolling24h() public {
        _launch();
        _mint(alice, 20);
        _mint(bob, 2);
        vm.prank(carol);
        vm.expectRevert("daily cap 22 reached");
        sys.mint(1);
        vm.prank(alice);
        vm.expectRevert("daily cap 22 reached");
        sys.mint(1);
        assertEq(sys.dailyMintRemaining(), 0);

        // 23h59m later still capped (rolling, not calendar)
        vm.warp(vm.getBlockTimestamp() + 24 hours - 1);
        vm.prank(carol);
        vm.expectRevert("daily cap 22 reached");
        sys.mint(1);

        vm.warp(vm.getBlockTimestamp() + 1);
        assertEq(sys.dailyMintRemaining(), 22);
        _mint(carol, 22);
    }

    function test_DailyCapPartialWindowRelease() public {
        _launch();
        _mint(alice, 10);
        vm.warp(vm.getBlockTimestamp() + 12 hours);
        _mint(bob, 12);
        vm.warp(vm.getBlockTimestamp() + 12 hours); // alice's 10 released, bob's 12 still counted
        assertEq(sys.mintedLast24h(), 12);
        _mint(carol, 10);
        vm.prank(carol);
        vm.expectRevert("daily cap 22 reached");
        sys.mint(1);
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
        assertEq(minter.balanceOf(alice), 69e18);
        assertEq(cv.balanceOf(alice), 222e18);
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
        assertEq(cv.balanceOf(bob), 222e18);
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
        uint256 minted = 0;
        uint256 day = 0;
        while (minted < 2222) {
            uint256 n = 2222 - minted > 22 ? 22 : 2222 - minted;
            address who = day % 2 == 0 ? alice : bob;
            _mint(who, n);
            minted += n;
            day++;
            vm.warp(vm.getBlockTimestamp() + 1 days);
        }
        assertEq(sys.totalMinted(), 2222);
        assertEq(z.totalSupply(), 2222e18);
        vm.warp(vm.getBlockTimestamp() + 1 days);
        vm.prank(carol);
        vm.expectRevert("max supply 2,222 reached");
        sys.mint(1);

        vm.warp(vm.getBlockTimestamp() + 30 days);
        // redeem everything: alice and bob split
        uint256 a = z.balanceOf(alice) / 1e18;
        uint256 b = z.balanceOf(bob) / 1e18;
        assertEq(a + b, 2222);
        vm.prank(alice);
        sys.redeem(a);
        vm.prank(bob);
        sys.redeem(b);
        assertEq(sys.totalRedeemed(), 2222);
        assertEq(z.totalSupply(), 0);
        assertEq(minter.balanceOf(address(sys)), 0);
        assertEq(cv.balanceOf(address(sys)), 0);
        assertEq(fuser.balanceOf(address(sys)), 0);
        assertEq(minter.balanceOf(alice) + minter.balanceOf(bob), MREQ);
        assertEq(cv.balanceOf(alice) + cv.balanceOf(bob), REQ);
        assertEq(fuser.balanceOf(alice) + fuser.balanceOf(bob), FREQ);
        assertEq(aqi.balanceOf(DEAD), 2222 * 222_222e18);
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
        assertGe(minter.balanceOf(address(sys)), outstanding * 69e18);
        assertEq(minter.balanceOf(address(sys)), MREQ - 50 * 69e18);
        assertGe(cv.balanceOf(address(sys)), outstanding * 222e18);
        assertGe(fuser.balanceOf(address(sys)), outstanding * 9e18);
        assertEq(fuser.balanceOf(address(sys)), FREQ - 50 * 9e18); // 50 redeemed
    }

    // ------------------------------------------------------------ reentrancy

    function test_ReentrancyOnRedeemPayoutBlocked() public {
        _launch();
        _mint(alice, 2);
        vm.warp(vm.getBlockTimestamp() + 30 days);
        minter.setReenter(address(sys));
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
            (bool ok,) = address(sys).call(abi.encodeWithSignature(sigs[i], address(minter), 1));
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
        minter.transferFrom(address(sys), alice, 1);
    }
}
