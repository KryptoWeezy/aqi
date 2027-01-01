// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// ZODIAC fork test against real PulseChain tokens (AQI, CV, FUSEr).
import {Test} from "forge-std/Test.sol";
import {ZodiacSystem} from "../src/ZodiacSystem.sol";
import {ZodiacToken} from "../src/ZodiacToken.sol";

interface IERC20Z {
    function balanceOf(address) external view returns (uint256);
    function approve(address, uint256) external returns (bool);
    function transfer(address, uint256) external returns (bool);
    function decimals() external view returns (uint8);
    function totalSupply() external view returns (uint256);
}

contract ZodiacForkTest is Test {
    address constant AQI = 0x4F9c985a762875f0A12C11eBA850b2945aEFD964;
    address constant CV = 0x83c8b596B0825326707F5BC88E2bd2a052d3FfBa;
    address constant FUSER = 0x2E4F88000eEbc128A2747064fE8b082e992d91fb;
    address constant DEAD = 0x000000000000000000000000000000000000dEaD;
    uint256 constant REQ = 819_918e18;
    uint256 constant FREQ = 19_998e18;

    ZodiacSystem sys;
    ZodiacToken z;
    address owner = address(0xA0);
    address user = address(0xB0B);

    function setUp() public {
        vm.createSelectFork("https://rpc.pulsechain.com");
        vm.prank(owner);
        sys = new ZodiacSystem();
        z = sys.zodiac();
    }

    function test_Fork_DecimalsAre18AndNoBurnNeededForAQI() public view {
        assertEq(IERC20Z(AQI).decimals(), 18);
        assertEq(IERC20Z(CV).decimals(), 18);
        assertEq(IERC20Z(FUSER).decimals(), 18);
    }

    function test_Fork_PreloadStartMintRedeem_NoTax() public {
        deal(CV, owner, REQ);
        deal(FUSER, owner, FREQ);
        deal(AQI, user, 2777e18 * 2);
        assertEq(IERC20Z(CV).balanceOf(owner), REQ, "deal cv");
        assertEq(IERC20Z(FUSER).balanceOf(owner), FREQ, "deal fuser");
        assertEq(IERC20Z(AQI).balanceOf(user), 5554e18, "deal aqi");

        vm.startPrank(owner);
        IERC20Z(CV).approve(address(sys), REQ);
        IERC20Z(FUSER).approve(address(sys), FREQ);
        vm.expectRevert("reserve not fully funded");
        sys.start();
        sys.fund(CV, REQ);
        sys.fund(FUSER, FREQ);
        sys.start();
        vm.stopPrank();

        (uint256 c, uint256 f) = sys.reserveBalances();
        assertEq(c, REQ);
        assertEq(f, FREQ);

        uint256 deadBefore = IERC20Z(AQI).balanceOf(DEAD);
        uint256 supplyBefore = IERC20Z(AQI).totalSupply();
        vm.startPrank(user);
        IERC20Z(AQI).approve(address(sys), type(uint256).max);
        sys.mint(1);
        vm.stopPrank();
        assertEq(IERC20Z(AQI).balanceOf(DEAD) - deadBefore, 2777e18, "AQI to dead exact");
        assertEq(IERC20Z(AQI).totalSupply(), supplyBefore, "AQI supply unchanged by dead send");
        assertEq(z.balanceOf(user), 1e18);

        vm.prank(user);
        vm.expectRevert("ZODIAC younger than 30 days");
        sys.redeem(1);

        vm.warp(vm.getBlockTimestamp() + 30 days);
        vm.prank(user);
        sys.redeem(1);
        assertEq(IERC20Z(CV).balanceOf(user), 369e18, "cv payout exact");
        assertEq(IERC20Z(FUSER).balanceOf(user), 9e18, "fuser payout exact");
        (c, f) = sys.reserveBalances();
        assertEq(c, REQ - 369e18);
        assertEq(f, FREQ - 9e18);
    }

    function test_Fork_PlainTransfersHaveNoTax() public {
        address[3] memory toks = [AQI, CV, FUSER];
        for (uint256 i = 0; i < 3; i++) {
            deal(toks[i], user, 1000e18);
            uint256 before = IERC20Z(toks[i]).balanceOf(address(sys));
            vm.prank(user);
            IERC20Z(toks[i]).transfer(address(sys), 1000e18);
            assertEq(IERC20Z(toks[i]).balanceOf(address(sys)) - before, 1000e18, "tax on transfer");
        }
    }

    function test_Fork_CrossBoundaryAndFullSupply() public {
        deal(CV, owner, REQ);
        deal(FUSER, owner, FREQ);
        deal(AQI, user, 14_935_173e18);
        vm.startPrank(owner);
        IERC20Z(CV).approve(address(sys), REQ);
        IERC20Z(FUSER).approve(address(sys), FREQ);

        sys.fund(CV, REQ - 1);
        sys.fund(FUSER, FREQ);
        vm.expectRevert("reserve not fully funded");
        sys.start();
        sys.fund(CV, 1);
        vm.stopPrank();

        vm.prank(user);
        vm.expectRevert("not started");
        sys.mint(1);

        vm.prank(owner);
        sys.start();

        uint256 deadBefore = IERC20Z(AQI).balanceOf(DEAD);
        vm.startPrank(user);
        IERC20Z(AQI).approve(address(sys), type(uint256).max);
        sys.mint(102);
        assertEq(IERC20Z(AQI).balanceOf(DEAD) - deadBefore, 101 * 2777e18 + 3153e18);
        assertEq(sys.currentCycle(), 1);
        assertEq(sys.remainingInCycle(), 100);
        sys.mint(2120);
        vm.expectRevert("max supply 2,222 reached");
        sys.mint(1);
        vm.stopPrank();

        assertEq(IERC20Z(AQI).balanceOf(DEAD) - deadBefore, 14_935_173e18);
        assertEq(IERC20Z(AQI).balanceOf(user), 0);

        vm.warp(vm.getBlockTimestamp() + 30 days);
        vm.prank(user);
        sys.redeem(2222);
        assertEq(IERC20Z(CV).balanceOf(address(sys)), 0);
        assertEq(IERC20Z(FUSER).balanceOf(address(sys)), 0);
        (uint256 c, uint256 f) = sys.reserveBalances();
        assertEq(c + f, 0);
    }
}
