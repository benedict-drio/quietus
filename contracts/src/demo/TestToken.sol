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
