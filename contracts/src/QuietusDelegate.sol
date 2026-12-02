// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {IPayable} from "@reactive/src/interfaces/IPayable.sol";
import {AbstractCallback} from "@reactive/src/base/AbstractCallback.sol";

interface IERC20Approve {
    function approve(address spender, uint256 value) external returns (bool);
}

/// @title QuietusDelegate
/// @notice EIP-7702 delegation target for a wallet. It gives the wallet exactly one new behaviour:
///         when Reactive Network's callback proxy delivers a callback requested by the authorised
///         reactive contract, the wallet sets one of its own ERC-20 allowances to zero.
/// @dev Runs as the delegating wallet. It declares no storage variables: the proxy and the
///      authorised reactive contract are immutables in this bytecode, so delegation cannot collide
///      with anything already stored at the wallet. The wallet's key keeps full control, and
///      delegating to address(0) removes this code.
contract QuietusDelegate is AbstractCallback {
    /// @notice The token rejected the zero-approval.
    error ApproveFailed(address token, address spender);
    error ZeroAddress();
    /// @notice The token address holds no code, so an approve call would "succeed" doing nothing.
    error NotAToken(address token);

    /// @notice Emitted at the wallet's address once an allowance is zero. The reactive contract
    ///         subscribes to it as the acknowledgement that the revoke landed.
    event Revoked(address indexed token, address indexed spender);

    /// @param callbackProxy_ Reactive Network's callback proxy on this chain.
    /// @param reactive_ The QuietusReactive contract on Reactive Network allowed to order revokes.
    constructor(address callbackProxy_, address reactive_)
        AbstractCallback(IPayable(payable(callbackProxy_)), reactive_)
    {
        // There is no setter: a zero proxy or reactive contract would make the delegate useless.
        if (callbackProxy_ == address(0) || reactive_ == address(0)) revert ZeroAddress();
    }

    /// @notice Set the wallet's allowance for `spender` on `token` to zero.
    /// @param reactive_ Overwritten by the callback proxy with the requesting reactive contract.
    function revoke(address reactive_, address token, address spender)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive_)
    {
        if (token == address(0) || token.code.length == 0) revert NotAToken(token);
        (bool ok, bytes memory ret) = token.call(abi.encodeCall(IERC20Approve.approve, (spender, 0)));
        if (!ok || (ret.length != 0 && (ret.length < 32 || !abi.decode(ret, (bool))))) {
            revert ApproveFailed(token, spender);
        }
        // Emitted only after the token confirmed the zero-approval; this is the acknowledgement.
        // forge-lint: disable-next-line(reentrancy-events)
        emit Revoked(token, spender);
    }

    // A delegated wallet has code, so token standards that call back into the recipient would
    // otherwise revert. These keep the wallet able to receive NFTs. ETH is accepted by the
    // inherited receive().

    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC721Received.selector;
    }

    function onERC1155Received(address, address, uint256, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC1155Received.selector;
    }

    function onERC1155BatchReceived(address, address, uint256[] calldata, uint256[] calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        return this.onERC1155BatchReceived.selector;
    }
}
