// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title QuietusTestToken
/// @notice A plain OpenZeppelin ERC-20 for testnet demonstrations. Anyone can mint it; it has no
///         value. Quietus itself works with any ERC-20: nothing in the product references this token.
contract QuietusTestToken is ERC20 {
    constructor() ERC20("Quietus Test Token", "QTT") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// @title QuietusSlowRevokeToken
/// @notice A testnet ERC-20 that refuses to have an allowance set to zero for 8 seconds after a
///         spender last pulled from that owner. It exists to prove the retry path on-chain: the
///         first revoke callback fails at the proxy (CallbackFailure), no acknowledgement arrives,
///         and QuietusReactive's Cron retry lands the revoke once the window has passed.
contract QuietusSlowRevokeToken is ERC20 {
    uint256 public constant REFUSE_ZERO_FOR = 8 seconds;
    mapping(address => uint256) public lastPulledAt;

    error ZeroApprovalTooSoon(uint256 allowedAt);

    constructor() ERC20("Quietus Slow-Revoke Test Token", "QSLOW") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function transferFrom(address from, address to, uint256 value) public override returns (bool) {
        lastPulledAt[from] = block.timestamp;
        return super.transferFrom(from, to, value);
    }

    function approve(address spender, uint256 value) public override returns (bool) {
        // forge-lint: disable-next-line(block-timestamp)
        if (value == 0 && block.timestamp < lastPulledAt[msg.sender] + REFUSE_ZERO_FOR) {
            revert ZeroApprovalTooSoon(lastPulledAt[msg.sender] + REFUSE_ZERO_FOR);
        }
        return super.approve(spender, value);
    }
}
