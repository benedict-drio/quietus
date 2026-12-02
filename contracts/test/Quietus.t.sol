// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {Test, Vm} from "forge-std/Test.sol";
import {ISystemContract} from "@reactive/src/interfaces/ISystemContract.sol";
import {IReactive} from "@reactive/src/interfaces/IReactive.sol";
import {AbstractPayer} from "@reactive/src/base/AbstractPayer.sol";
import {AbstractCallback} from "@reactive/src/base/AbstractCallback.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {QuietusReactive} from "../src/QuietusReactive.sol";
import {QuietusDelegate} from "../src/QuietusDelegate.sol";
import {QuietusSlowRevokeToken} from "../src/demo/TestToken.sol";

/// Stands in for the Reactive system contract at 0x8888…8888 and records what the RC asks for.
contract MockSystem {
    struct Sub {
        uint256 chainId;
        address c;
        uint256 t0;
        uint256 t1;
        uint256 t2;
        uint256 t3;
    }

    Sub[] public subs;
    Sub[] public unsubs;
    ISystemContract.CallbackConfiguration_V_1_0[] internal _cbs;

    function subscribe(uint256 a, address b, uint256 c, uint256 d, uint256 e, uint256 f) external {
        subs.push(Sub(a, b, c, d, e, f));
    }

    function unsubscribe(uint256 a, address b, uint256 c, uint256 d, uint256 e, uint256 f) external {
        unsubs.push(Sub(a, b, c, d, e, f));
    }

    function requestCallbackV_1_0(ISystemContract.CallbackConfiguration_V_1_0 memory c) external {
        _cbs.push(c);
    }

    function subCount() external view returns (uint256) {
        return subs.length;
    }

    function unsubCount() external view returns (uint256) {
        return unsubs.length;
    }

    function cbCount() external view returns (uint256) {
        return _cbs.length;
    }

    function cb(uint256 i) external view returns (ISystemContract.CallbackConfiguration_V_1_0 memory) {
        return _cbs[i];
    }
}

contract TestToken is ERC20 {
    constructor() ERC20("Test", "TST") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// Returns false from approve instead of reverting.
contract FalseToken {
    function approve(address, uint256) external pure returns (bool) {
        return false;
    }
}

/// Returns nothing from approve (USDT-style).
contract SilentToken {
    mapping(address => mapping(address => uint256)) public allowance;

    function approve(address spender, uint256 value) external {
        allowance[msg.sender][spender] = value;
    }
}

contract TestNFT is ERC721 {
    constructor() ERC721("N", "N") {}

    function mint(address to, uint256 id) external {
        _mint(to, id);
    }
}

contract TestMulti is ERC1155 {
    constructor() ERC1155("") {}

    function mint(address to, uint256 id, uint256 amount) external {
        _mint(to, id, amount, "");
    }
}

contract QuietusTest is Test {
    address constant SYSTEM = 0x8888888888888888888888888888888888888888;
    address constant LEGACY_SYSTEM = 0x0000000000000000000000000000000000fffFfF;
    uint256 constant LASNA = 5318007;
    uint256 constant BASE_SEPOLIA = 84532;
    uint256 constant UNICHAIN_SEPOLIA = 1301;
    uint256 constant APPROVAL_T0 = 0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925;
    uint256 constant TRANSFER_T0 = 0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef;
    uint256 constant CRON10_T0 = 0x04463f7c1651e6b9774d7f85c85bb94654e3c46ca79b0c16fb16d4183307b687;
    uint256 constant REVOKED_T0 = uint256(keccak256("Revoked(address,address)"));
    uint256 constant ORIGIN_TX = 0xabc;

    Vm.Wallet wallet;
    address spender = makeAddr("spender");
    address spender2 = makeAddr("spender2");
    address proxy = makeAddr("callbackProxy");
    MockSystem sys;
    TestToken token;
    QuietusReactive rc;
    QuietusDelegate delegate;

    function setUp() public {
        wallet = vm.createWallet("wallet");
        vm.etch(SYSTEM, address(new MockSystem()).code);
        sys = MockSystem(SYSTEM);
        uint256[] memory chains = new uint256[](2);
        chains[0] = BASE_SEPOLIA;
        chains[1] = UNICHAIN_SEPOLIA;
        vm.chainId(LASNA);
        rc = new QuietusReactive(wallet.addr, chains);
        // The destination side, as it would be on Base Sepolia.
        token = new TestToken();
        delegate = new QuietusDelegate(proxy, address(rc));
        vm.signAndAttachDelegation(address(delegate), wallet.privateKey);
        token.mint(wallet.addr, 1_000e18);
    }

    // ------------------------------------------------------------ helpers

    function _log(uint256 chainId, uint256 t0, address emitter, address a, address b, uint256 value)
        internal
        pure
        returns (IReactive.LogRecord memory l)
    {
        l.chainId = chainId;
        l.contractAddress = emitter;
        l.topic0 = t0;
        l.topic1 = uint256(uint160(a));
        l.topic2 = uint256(uint160(b));
        l.data = abi.encode(value);
        l.opCode = 3;
        l.txHash = ORIGIN_TX;
    }

    function _approval(address s, uint256 value) internal pure returns (IReactive.LogRecord memory) {
        return _log(BASE_SEPOLIA, APPROVAL_T0, address(0), address(0), s, value);
    }

    function _react(IReactive.LogRecord memory l) internal {
        vm.prank(SYSTEM);
        rc.react(l);
    }

    function _approve(address s, uint256 value) internal {
        vm.prank(wallet.addr);
        token.approve(s, value);
        _react(_log(BASE_SEPOLIA, APPROVAL_T0, address(token), wallet.addr, s, value));
    }

    function _pull(address s, uint256 value) internal {
        vm.prank(s);
        token.transferFrom(wallet.addr, s, value);
        _react(_log(BASE_SEPOLIA, TRANSFER_T0, address(token), wallet.addr, s, value));
    }

    /// Deliver callback i the way the proxy does: inject the requesting RC into the first argument.
    function _deliver(uint256 i) internal returns (bool ok) {
        ISystemContract.CallbackConfiguration_V_1_0 memory c = sys.cb(i);
        bytes memory payload = c.payload;
        address requester = address(rc);
        assembly {
            mstore(add(payload, 36), requester)
        }
        vm.prank(proxy);
        (ok,) = c.recipient.call(payload);
    }

    function _ack(address s) internal {
        _react(_log(BASE_SEPOLIA, REVOKED_T0, wallet.addr, address(token), s, 0));
    }

    function _cron() internal {
        IReactive.LogRecord memory l;
        l.chainId = LASNA;
        l.contractAddress = LEGACY_SYSTEM;
        l.topic0 = CRON10_T0;
        l.data = abi.encode(block.number);
        l.opCode = 1;
        _react(l);
    }

    // ------------------------------------------------------------ subscriptions

    function test_subscribesThreeFiltersPerChain() public view {
        assertEq(sys.subCount(), 6);
        (uint256 c, address k, uint256 t0, uint256 t1,,) = sys.subs(0);
        assertEq(c, BASE_SEPOLIA);
        assertEq(k, address(0), "any token contract");
        assertEq(t0, APPROVAL_T0);
        assertEq(t1, uint256(uint160(wallet.addr)), "owner = wallet");
        (,, t0, t1,,) = sys.subs(1);
        assertEq(t0, TRANSFER_T0);
        assertEq(t1, uint256(uint160(wallet.addr)), "from = wallet");
        (c, k, t0,,,) = sys.subs(2);
        assertEq(k, wallet.addr, "acknowledgement comes from the wallet itself");
        assertEq(t0, REVOKED_T0);
        (c,,,,,) = sys.subs(3);
        assertEq(c, UNICHAIN_SEPOLIA);
    }

    function test_duplicateChainsSubscribeOnce() public {
        uint256[] memory chains = new uint256[](2);
        chains[0] = BASE_SEPOLIA;
        chains[1] = BASE_SEPOLIA;
        uint256 before = sys.subCount();
        QuietusReactive r = new QuietusReactive(wallet.addr, chains);
        assertEq(sys.subCount() - before, 3);
        assertEq(r.watchedChains().length, 1);
    }

    function test_revertsWithNoChains() public {
        vm.expectRevert(QuietusReactive.NoChains.selector);
        new QuietusReactive(wallet.addr, new uint256[](0));
    }

    // ------------------------------------------------------------ the loop

    function test_fullLoop_usedApprovalEndsInTheWallet() public {
        _approve(spender, 100e18);
        assertTrue(rc.isArmed(rc.key(BASE_SEPOLIA, address(token), spender)));

        vm.prank(spender);
        token.transferFrom(wallet.addr, spender, 10e18);
        vm.expectEmit(address(rc));
        emit QuietusReactive.RevokeRequested(BASE_SEPOLIA, address(token), spender, wallet.addr, ORIGIN_TX, 1);
        _react(_log(BASE_SEPOLIA, TRANSFER_T0, address(token), wallet.addr, spender, 10e18));

        assertEq(sys.cbCount(), 1);
        ISystemContract.CallbackConfiguration_V_1_0 memory c = sys.cb(0);
        assertEq(c.chainId, BASE_SEPOLIA);
        assertEq(c.recipient, wallet.addr, "the callback goes to the wallet itself");
        assertEq(c.gasLimit, rc.CALLBACK_GAS());
        assertEq(
            c.payload, abi.encodeWithSignature("revoke(address,address,address)", address(0), address(token), spender)
        );
        assertTrue(rc.cronSubscribed(), "cron on while a revoke is unacknowledged");

        vm.recordLogs();
        assertTrue(_deliver(0));
        assertEq(token.allowance(wallet.addr, spender), 0);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        bool revokedAtWallet;
        for (uint256 i; i < logs.length; ++i) {
            if (logs[i].emitter == wallet.addr && uint256(logs[i].topics[0]) == REVOKED_T0) {
                assertEq(logs[i].topics[1], bytes32(uint256(uint160(address(token)))));
                assertEq(logs[i].topics[2], bytes32(uint256(uint160(spender))));
                revokedAtWallet = true;
            }
        }
        assertTrue(revokedAtWallet, "Revoked is emitted at the wallet's address");

        // The reversal: the spender cannot pull again.
        vm.prank(spender);
        vm.expectRevert();
        token.transferFrom(wallet.addr, spender, 1);

        vm.expectEmit(address(rc));
        emit QuietusReactive.Discharged(BASE_SEPOLIA, address(token), spender, ORIGIN_TX);
        _ack(spender);
        assertEq(rc.pendingCount(), 0);
        assertFalse(rc.cronSubscribed(), "cron off once nothing is waiting");
        assertFalse(rc.isArmed(rc.key(BASE_SEPOLIA, address(token), spender)));
    }

    function test_oneOutflowEndsEveryApprovalOfThatToken() public {
        _approve(spender, 100e18);
        _approve(spender2, type(uint256).max);
        _pull(spender, 1e18);
        assertEq(sys.cbCount(), 2);
        assertTrue(_deliver(0));
        assertTrue(_deliver(1));
        assertEq(token.allowance(wallet.addr, spender), 0);
        assertEq(token.allowance(wallet.addr, spender2), 0, "unlimited approvals end too");
    }

    function test_directTransferByWalletAlsoEndsApprovals() public {
        _approve(spender, 100e18);
        vm.prank(wallet.addr);
        token.transfer(makeAddr("friend"), 1e18);
        _react(_log(BASE_SEPOLIA, TRANSFER_T0, address(token), wallet.addr, makeAddr("friend"), 1e18));
        assertEq(sys.cbCount(), 1, "fails safe: earlier, never later");
    }

    function test_outflowOfOtherTokenLeavesApprovalAlone() public {
        _approve(spender, 100e18);
        _react(_log(BASE_SEPOLIA, TRANSFER_T0, makeAddr("otherToken"), wallet.addr, spender, 1));
        assertEq(sys.cbCount(), 0);
    }

    function test_callbackTargetsTheChainTheOutflowHappenedOn() public {
        _react(_log(UNICHAIN_SEPOLIA, APPROVAL_T0, address(token), wallet.addr, spender, 5));
        _react(_log(UNICHAIN_SEPOLIA, TRANSFER_T0, address(token), wallet.addr, spender, 1));
        assertEq(sys.cb(0).chainId, UNICHAIN_SEPOLIA);
    }

    // ------------------------------------------------------------ duplicates and filtering

    function test_duplicateOutflowLogDoesNotStackRequests() public {
        _approve(spender, 100e18);
        _pull(spender, 1e18);
        _react(_log(BASE_SEPOLIA, TRANSFER_T0, address(token), wallet.addr, spender, 1e18));
        assertEq(sys.cbCount(), 1);
        assertEq(rc.pendingCount(), 1);
    }

    function test_duplicateApprovalArmsOnce() public {
        _approve(spender, 100e18);
        _react(_log(BASE_SEPOLIA, APPROVAL_T0, address(token), wallet.addr, spender, 100e18));
        assertEq(rc.armedSpenders(BASE_SEPOLIA, address(token)).length, 1);
    }

    function test_duplicateAcknowledgementIsHarmless() public {
        _approve(spender, 100e18);
        _pull(spender, 1e18);
        _ack(spender);
        _ack(spender);
        assertEq(rc.pendingCount(), 0);
    }

    function test_zeroApprovalDisarms() public {
        _approve(spender, 100e18);
        _react(_log(BASE_SEPOLIA, APPROVAL_T0, address(token), wallet.addr, spender, 0));
        _pull(spender, 1e18);
        assertEq(sys.cbCount(), 0);
    }

    function test_erc721ShapedLogsAreIgnored() public {
        IReactive.LogRecord memory l = _log(BASE_SEPOLIA, APPROVAL_T0, address(token), wallet.addr, spender, 7);
        l.opCode = 4;
        _react(l);
        assertFalse(rc.isArmed(rc.key(BASE_SEPOLIA, address(token), spender)));
    }

    function test_otherOwnersApprovalsAreIgnored() public {
        _react(_log(BASE_SEPOLIA, APPROVAL_T0, address(token), makeAddr("stranger"), spender, 5));
        assertFalse(rc.isArmed(rc.key(BASE_SEPOLIA, address(token), spender)));
    }

    function test_unwatchedChainIsIgnored() public {
        _react(_log(1, APPROVAL_T0, address(token), wallet.addr, spender, 5));
        assertFalse(rc.isArmed(rc.key(1, address(token), spender)));
    }

    function test_revokedFromAnotherContractIsNotAnAcknowledgement() public {
        _approve(spender, 100e18);
        _pull(spender, 1e18);
        _react(_log(BASE_SEPOLIA, REVOKED_T0, makeAddr("impostor"), address(token), spender, 0));
        assertEq(rc.pendingCount(), 1);
    }

    function test_reactOnlyFromSystem() public {
        vm.expectRevert();
        rc.react(_approval(spender, 1));
    }

    // ------------------------------------------------------------ retry

    function test_unacknowledgedRevokeIsRequestedAgain() public {
        _approve(spender, 100e18);
        _pull(spender, 1e18);

        _cron(); // too early
        assertEq(sys.cbCount(), 1);

        vm.warp(block.timestamp + rc.RETRY_AFTER());
        vm.expectEmit(address(rc));
        emit QuietusReactive.RevokeRequested(BASE_SEPOLIA, address(token), spender, wallet.addr, ORIGIN_TX, 2);
        _cron();
        assertEq(sys.cbCount(), 2);
        assertTrue(_deliver(1));
        _ack(spender);
        assertEq(rc.pendingCount(), 0);
        assertFalse(rc.cronSubscribed());
    }

    function test_failedCallbackIsRetriedUntilItLands() public {
        // The wallet's first delivery fails (e.g. the proxy reverts on debt): nothing happens at
        // the wallet, no acknowledgement arrives, and the retry delivers.
        _approve(spender, 100e18);
        _pull(spender, 1e18);
        vm.warp(block.timestamp + rc.RETRY_AFTER());
        _cron();
        assertTrue(_deliver(1));
        assertEq(token.allowance(wallet.addr, spender), 0);
    }

    function test_givesUpAfterMaxAttempts() public {
        _approve(spender, 100e18);
        _pull(spender, 1e18);
        for (uint256 i = 1; i < rc.MAX_ATTEMPTS(); ++i) {
            vm.warp(vm.getBlockTimestamp() + rc.RETRY_AFTER());
            _cron();
        }
        assertEq(sys.cbCount(), rc.MAX_ATTEMPTS());
        vm.warp(block.timestamp + rc.RETRY_AFTER());
        vm.expectEmit(address(rc));
        emit QuietusReactive.RevokeAbandoned(BASE_SEPOLIA, address(token), spender, ORIGIN_TX);
        _cron();
        assertEq(rc.pendingCount(), 0);
        assertFalse(rc.cronSubscribed());
        assertEq(sys.unsubCount(), 1);
    }

    function test_slowRevokeToken_firstDeliveryFailsRetryLands() public {
        QuietusSlowRevokeToken slow = new QuietusSlowRevokeToken();
        slow.mint(wallet.addr, 100e18);
        vm.prank(wallet.addr);
        slow.approve(spender, 50e18);
        _react(_log(BASE_SEPOLIA, APPROVAL_T0, address(slow), wallet.addr, spender, 50e18));
        vm.prank(spender);
        slow.transferFrom(wallet.addr, spender, 1e18);
        _react(_log(BASE_SEPOLIA, TRANSFER_T0, address(slow), wallet.addr, spender, 1e18));

        assertFalse(_deliver(0), "first delivery fails inside the refusal window");
        assertEq(slow.allowance(wallet.addr, spender), 49e18);

        vm.warp(vm.getBlockTimestamp() + rc.RETRY_AFTER());
        _cron();
        assertTrue(_deliver(1), "the Cron retry lands once the window has passed");
        assertEq(slow.allowance(wallet.addr, spender), 0);
    }

    // ------------------------------------------------------------ the delegate (runs as the wallet)

    function test_walletIsDelegated() public view {
        assertEq(wallet.addr.code, abi.encodePacked(hex"ef0100", address(delegate)));
    }

    function test_delegateRejectsAnyoneButTheProxy() public {
        vm.prank(wallet.addr);
        token.approve(spender, 100e18);
        vm.prank(spender);
        vm.expectRevert(abi.encodeWithSelector(AbstractPayer.NotAuthorized.selector, spender, proxy));
        QuietusDelegate(payable(wallet.addr)).revoke(address(rc), address(token), spender);
        assertEq(token.allowance(wallet.addr, spender), 100e18);
    }

    function test_delegateRejectsOtherReactiveContracts() public {
        address other = makeAddr("otherRc");
        vm.prank(proxy);
        vm.expectRevert(abi.encodeWithSelector(AbstractCallback.CallbackNotAuthorized.selector, other, address(rc)));
        QuietusDelegate(payable(wallet.addr)).revoke(other, address(token), spender);
    }

    function test_delegateRevertsWhenTokenRefuses() public {
        FalseToken bad = new FalseToken();
        vm.prank(proxy);
        vm.expectRevert(abi.encodeWithSelector(QuietusDelegate.ApproveFailed.selector, address(bad), spender));
        QuietusDelegate(payable(wallet.addr)).revoke(address(rc), address(bad), spender);
    }

    function test_delegateRefusesAddressesWithoutCode() public {
        address notToken = makeAddr("eoa");
        vm.prank(proxy);
        vm.expectRevert(abi.encodeWithSelector(QuietusDelegate.NotAToken.selector, notToken));
        QuietusDelegate(payable(wallet.addr)).revoke(address(rc), notToken, spender);
    }

    function test_delegateConstructorRejectsZeroAddresses() public {
        vm.expectRevert(QuietusDelegate.ZeroAddress.selector);
        new QuietusDelegate(address(0), address(rc));
        vm.expectRevert(QuietusDelegate.ZeroAddress.selector);
        new QuietusDelegate(proxy, address(0));
    }

    function test_reactiveConstructorRejectsZeroWallet() public {
        uint256[] memory chains = new uint256[](1);
        chains[0] = BASE_SEPOLIA;
        vm.expectRevert(QuietusReactive.ZeroAddress.selector);
        new QuietusReactive(address(0), chains);
    }

    function test_delegateHandlesTokensWithoutReturnValue() public {
        SilentToken silent = new SilentToken();
        vm.prank(wallet.addr);
        silent.approve(spender, 5);
        vm.prank(proxy);
        QuietusDelegate(payable(wallet.addr)).revoke(address(rc), address(silent), spender);
        assertEq(silent.allowance(wallet.addr, spender), 0);
    }

    function test_walletStillReceivesEthNftsAndMultiTokens() public {
        vm.deal(address(this), 1 ether);
        (bool ok,) = wallet.addr.call{value: 1 ether}("");
        assertTrue(ok);

        TestNFT nft = new TestNFT();
        nft.mint(address(this), 1);
        nft.safeTransferFrom(address(this), wallet.addr, 1);
        assertEq(nft.ownerOf(1), wallet.addr);

        TestMulti multi = new TestMulti();
        multi.mint(address(this), 1, 5);
        multi.safeTransferFrom(address(this), wallet.addr, 1, 5, "");
        assertEq(multi.balanceOf(wallet.addr, 1), 5);
    }

    function test_onlyTheProxyCanBillTheWallet() public {
        vm.deal(wallet.addr, 1 ether);
        vm.prank(spender);
        vm.expectRevert();
        QuietusDelegate(payable(wallet.addr)).pay(0.5 ether);
        vm.prank(proxy);
        QuietusDelegate(payable(wallet.addr)).pay(0.1 ether);
        assertEq(proxy.balance, 0.1 ether);
    }

    function test_delegateUsesNoStorage() public {
        // Anything stored at the wallet before delegation is untouched by a revoke.
        vm.store(wallet.addr, bytes32(uint256(0)), bytes32(uint256(0xdead)));
        vm.prank(wallet.addr);
        token.approve(spender, 1);
        vm.prank(proxy);
        QuietusDelegate(payable(wallet.addr)).revoke(address(rc), address(token), spender);
        assertEq(vm.load(wallet.addr, bytes32(uint256(0))), bytes32(uint256(0xdead)));
    }

    // Lets this test contract receive ERC-1155 mints.
    function onERC1155Received(address, address, uint256, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC1155Received.selector;
    }
}
