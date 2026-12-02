// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {ISystemContract} from "@reactive/src/interfaces/ISystemContract.sol";
import {IReactive} from "@reactive/src/interfaces/IReactive.sol";
import {AbstractReactive} from "@reactive/src/base/AbstractReactive.sol";

/// @title QuietusReactive
/// @notice Lives on Reactive Network. Watches one wallet's ERC-20 approvals and outflows on each
///         watched chain. When a token leaves the wallet, it asks the wallet (delegated to
///         QuietusDelegate) to set every live allowance of that token to zero. A revoke counts as
///         done only when the wallet's own `Revoked` event arrives; until then it is re-requested on
///         a Cron tick, which is subscribed only while something is waiting.
contract QuietusReactive is AbstractReactive {
    // ERC-20 Approval(address,address,uint256)
    uint256 internal constant APPROVAL_T0 = 0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925;
    // ERC-20 Transfer(address,address,uint256)
    uint256 internal constant TRANSFER_T0 = 0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef;
    // QuietusDelegate.Revoked(address,address)
    uint256 internal constant REVOKED_T0 = uint256(keccak256("Revoked(address,address)"));
    // Cron10, emitted about every 10 s by the legacy system contract on Reactive Network.
    uint256 internal constant CRON10_T0 = 0x04463f7c1651e6b9774d7f85c85bb94654e3c46ca79b0c16fb16d4183307b687;
    address internal constant LEGACY_SYSTEM = 0x0000000000000000000000000000000000fffFfF;

    /// @notice Gas forwarded to the wallet's revoke; about 145k of it reaches the delegate after proxy overhead.
    uint64 public constant CALLBACK_GAS = 300_000;
    /// @notice An unacknowledged revoke is requested again once this much time has passed.
    uint256 public constant RETRY_AFTER = 20 seconds;
    /// @notice Requests per revoke before giving up (the first request included).
    uint8 public constant MAX_ATTEMPTS = 6;

    struct Pending {
        uint256 chainId;
        address token;
        address spender;
        uint256 originTxHash;
        uint64 lastRequestAt;
        uint8 attempts;
    }

    /// @notice The wallet this contract protects. Callbacks go to this address on each chain.
    address public immutable WALLET;

    mapping(uint256 => bool) public isWatched;
    uint256[] internal _chains;

    /// chainId => token => spenders holding a live allowance from WALLET
    mapping(uint256 => mapping(address => address[])) internal _armed;
    mapping(bytes32 => bool) public isArmed;

    mapping(bytes32 => Pending) public pending;
    bytes32[] internal _pendingKeys;
    mapping(bytes32 => uint256) internal _pendingIndex; // 1-based position in _pendingKeys

    bool public cronSubscribed;

    event Armed(
        uint256 indexed chainId, address indexed token, address indexed spender, uint256 value, uint256 originTxHash
    );
    event Disarmed(uint256 indexed chainId, address indexed token, address indexed spender);
    /// @notice A revoke was ordered. Links the callback to the outflow that caused it (D-006).
    event RevokeRequested(
        uint256 indexed chainId,
        address indexed token,
        address indexed spender,
        address wallet,
        uint256 originTxHash,
        uint8 attempt
    );
    /// @notice The wallet confirmed the allowance is zero.
    event Discharged(uint256 indexed chainId, address indexed token, address indexed spender, uint256 revokeTxHash);
    /// @notice A revoke was never acknowledged after MAX_ATTEMPTS requests.
    event RevokeAbandoned(
        uint256 indexed chainId, address indexed token, address indexed spender, uint256 originTxHash
    );

    error NoChains();
    error ZeroAddress();

    constructor(address wallet_, uint256[] memory chainIds_) payable {
        if (chainIds_.length == 0) revert NoChains();
        if (wallet_ == address(0)) revert ZeroAddress();
        WALLET = wallet_;
        uint256 walletTopic = uint256(uint160(wallet_));
        for (uint256 i; i < chainIds_.length; ++i) {
            uint256 chainId = chainIds_[i];
            if (isWatched[chainId]) continue;
            isWatched[chainId] = true;
            _chains.push(chainId);
            // Approvals the wallet grants, and tokens leaving the wallet, on any token contract.
            // SYSTEM is Reactive Network's system contract, not an arbitrary callee.
            // forge-lint: disable-next-line(calls-loop)
            SYSTEM.subscribe(chainId, address(0), APPROVAL_T0, walletTopic, REACTIVE_IGNORE, REACTIVE_IGNORE);
            // forge-lint: disable-next-line(calls-loop)
            SYSTEM.subscribe(chainId, address(0), TRANSFER_T0, walletTopic, REACTIVE_IGNORE, REACTIVE_IGNORE);
            // The wallet's own acknowledgement, emitted by QuietusDelegate running at the wallet.
            // forge-lint: disable-next-line(calls-loop)
            SYSTEM.subscribe(chainId, wallet_, REVOKED_T0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
        }
    }

    // ---------------------------------------------------------------- views

    function watchedChains() external view returns (uint256[] memory) {
        return _chains;
    }

    function armedSpenders(uint256 chainId, address token) external view returns (address[] memory) {
        return _armed[chainId][token];
    }

    function pendingCount() external view returns (uint256) {
        return _pendingKeys.length;
    }

    function pendingKeyAt(uint256 i) external view returns (bytes32) {
        return _pendingKeys[i];
    }

    function key(uint256 chainId, address token, address spender) public pure returns (bytes32) {
        return keccak256(abi.encode(chainId, token, spender));
    }

    /// @notice Settle any debt from this contract's balance so it starts reacting again.
    function coverDebt() external {
        _coverDebt();
    }

    // ---------------------------------------------------------------- react

    /// @inheritdoc IReactive
    function react(LogRecord calldata log_) external onlySystem {
        if (log_.topic0 == CRON10_T0 && log_.contractAddress == LEGACY_SYSTEM && log_.chainId == block.chainid) {
            _retryDue();
            return;
        }
        // Only ERC-20-shaped logs (three topics) from watched chains. ERC-721 Approval and
        // Transfer share topic0 with ERC-20 but carry four topics, so they fall through here.
        if (!isWatched[log_.chainId] || log_.opCode != 3) return;

        if (log_.topic0 == REVOKED_T0) {
            if (log_.contractAddress != WALLET) return;
            // Topics hold left-padded addresses; the cast takes the low 160 bits by design.
            // forge-lint: disable-next-line(unsafe-typecast)
            _acknowledge(log_.chainId, address(uint160(log_.topic1)), address(uint160(log_.topic2)), log_.txHash);
            return;
        }

        // forge-lint: disable-next-line(unsafe-typecast)
        if (address(uint160(log_.topic1)) != WALLET) return;
        address token = log_.contractAddress;

        if (log_.topic0 == APPROVAL_T0) {
            // forge-lint: disable-next-line(unsafe-typecast)
            address spender = address(uint160(log_.topic2));
            uint256 value = abi.decode(log_.data, (uint256));
            if (value == 0) _disarm(log_.chainId, token, spender);
            else _arm(log_.chainId, token, spender, value, log_.txHash);
        } else if (log_.topic0 == TRANSFER_T0) {
            address[] storage spenders = _armed[log_.chainId][token];
            for (uint256 i; i < spenders.length; ++i) {
                bytes32 k = key(log_.chainId, token, spenders[i]);
                // Duplicate deliveries of the same outflow, or a second outflow while a revoke is
                // in flight, don't stack requests: the retry path owns an unacknowledged revoke.
                if (_pendingIndex[k] == 0) _request(k, log_.chainId, token, spenders[i], log_.txHash, 1);
            }
        }
    }

    // ---------------------------------------------------------------- internals

    function _arm(uint256 chainId, address token, address spender, uint256 value, uint256 originTxHash) internal {
        bytes32 k = key(chainId, token, spender);
        if (isArmed[k]) return;
        isArmed[k] = true;
        _armed[chainId][token].push(spender);
        emit Armed(chainId, token, spender, value, originTxHash);
    }

    function _disarm(uint256 chainId, address token, address spender) internal {
        bytes32 k = key(chainId, token, spender);
        if (!isArmed[k]) return;
        isArmed[k] = false;
        address[] storage spenders = _armed[chainId][token];
        for (uint256 i; i < spenders.length; ++i) {
            if (spenders[i] == spender) {
                spenders[i] = spenders[spenders.length - 1];
                spenders.pop();
                break;
            }
        }
        emit Disarmed(chainId, token, spender);
    }

    function _request(bytes32 k, uint256 chainId, address token, address spender, uint256 originTxHash, uint8 attempt)
        internal
    {
        // Effects first, then the calls to the system contract.
        if (_pendingIndex[k] == 0) {
            _pendingKeys.push(k);
            _pendingIndex[k] = _pendingKeys.length;
        }
        // block.timestamp fits in uint64 for billions of years.
        // forge-lint: disable-next-line(unsafe-typecast)
        pending[k] = Pending(chainId, token, spender, originTxHash, uint64(block.timestamp), attempt);
        bool startCron = !cronSubscribed;
        if (startCron) cronSubscribed = true;
        // forge-lint: disable-next-line(reentrancy-events)
        emit RevokeRequested(chainId, token, spender, WALLET, originTxHash, attempt);

        ISystemContract.CallbackConfiguration_V_1_0 memory config = ISystemContract.CallbackConfiguration_V_1_0({
            chainId: chainId,
            recipient: WALLET,
            gasLimit: CALLBACK_GAS,
            payload: abi.encodeWithSignature("revoke(address,address,address)", address(0), token, spender)
        });
        // SYSTEM is Reactive Network's own system contract: no arbitrary code can reenter from it.
        // forge-lint: disable-next-line(calls-loop, reentrancy-no-eth)
        SYSTEM.requestCallbackV_1_0(config);
        if (startCron) {
            // forge-lint: disable-next-line(calls-loop, reentrancy-no-eth)
            SYSTEM.subscribe(block.chainid, LEGACY_SYSTEM, CRON10_T0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
        }
    }

    function _acknowledge(uint256 chainId, address token, address spender, uint256 revokeTxHash) internal {
        // The revoke also emits Approval(wallet, spender, 0), which disarms; disarm here too in case
        // the logs arrive out of order.
        _disarm(chainId, token, spender);
        bytes32 k = key(chainId, token, spender);
        if (_pendingIndex[k] == 0) return; // duplicate acknowledgement
        emit Discharged(chainId, token, spender, revokeTxHash);
        _removePending(k);
    }

    function _retryDue() internal {
        // Walk backwards so removals (swap-and-pop) don't skip entries.
        for (uint256 i = _pendingKeys.length; i > 0; --i) {
            bytes32 k = _pendingKeys[i - 1];
            Pending memory p = pending[k];
            // Retry timing is in seconds on purpose (block counts drift across chains); a few
            // seconds of validator skew only shifts a retry.
            // forge-lint: disable-next-line(block-timestamp)
            if (block.timestamp < p.lastRequestAt + RETRY_AFTER) continue;
            if (p.attempts >= MAX_ATTEMPTS) {
                // forge-lint: disable-next-line(reentrancy-events)
                emit RevokeAbandoned(p.chainId, p.token, p.spender, p.originTxHash);
                _removePending(k);
            } else {
                _request(k, p.chainId, p.token, p.spender, p.originTxHash, p.attempts + 1);
            }
        }
        if (_pendingKeys.length == 0) _stopCron();
    }

    function _removePending(bytes32 k) internal {
        uint256 idx = _pendingIndex[k];
        uint256 last = _pendingKeys.length;
        if (idx != last) {
            bytes32 moved = _pendingKeys[last - 1];
            _pendingKeys[idx - 1] = moved;
            _pendingIndex[moved] = idx;
        }
        _pendingKeys.pop();
        delete _pendingIndex[k];
        delete pending[k];
        if (_pendingKeys.length == 0) _stopCron();
    }

    function _stopCron() internal {
        if (!cronSubscribed) return;
        cronSubscribed = false;
        // SYSTEM is Reactive Network's own system contract: no arbitrary code can reenter from it.
        // forge-lint: disable-next-line(calls-loop, reentrancy-no-eth)
        SYSTEM.unsubscribe(block.chainid, LEGACY_SYSTEM, CRON10_T0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
    }
}
