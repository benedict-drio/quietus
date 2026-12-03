# Context
Verified facts about everything this project depends on. Each entry says how it was verified, so no session has to re-derive it or trust training data. Read before touching an integration.

## Platforms and environments
| Name | Kind | ID | Endpoint (env var) | Explorer | Verified |
|---|---|---|---|---|---|
| Reactive Lasna | Reactive testnet | 5318007 | `LASNA_RPC` = https://lasna-rpc.rnk.dev/ | https://lasna.reactscan.net | `eth_chainId` = 0x512577, 2026-11-30 |
| Base Sepolia | origin + destination | 84532 | `BASE_SEPOLIA_RPC` = https://sepolia.base.org | https://base-sepolia.blockscout.com | used for E-001, 2026-11-30 |
| Unichain Sepolia | origin + destination | 1301 | `UNICHAIN_SEPOLIA_RPC` = https://sepolia.unichain.org | https://unichain-sepolia.blockscout.com | type-4 tx estimated (46,382 gas), 2026-11-30 |
| Ethereum Sepolia | funding only | 11155111 | `SEPOLIA_RPC` | https://sepolia.etherscan.io | `cast chain-id`, 2026-11-30 |

Mainnets and testnets cannot be mixed in one reactive loop (docs: origins-and-destinations).

## Contracts we call
| Name | Address | Source of address | Interface | Verified how |
|---|---|---|---|---|
| Reactive system contract (subscribe, requestCallbackV_1_0, depositTo, debt, reserves) | `0x8888888888888888888888888888888888888888` (Lasna) | dev.reactive.network/reactive-contracts | `reactive-lib-omni/src/interfaces/ISystemContract.sol` | E-001 RC subscribed and reacted |
| Legacy system contract (Cron events) | `0x0000000000000000000000000000000000fffFfF` (Lasna) | docs, "Subscribing To CRON Events" | Cron topic0s below | docs only, unverified on-chain |
| Callback proxy, Base Sepolia | `0x476F44b11F5C942c58f4c8E3d0300E5710743585` | dev.reactive.network/origins-and-destinations | `depositTo(address)`, `debt(address)`, `reserves(address)`; emits `CallbackFailure(address indexed target_, bytes payload_)` | E-001 callback came through it |
| Callback proxy, Unichain Sepolia | `0x775c9B990ADe401060B78D0e98684eEf8d2466C1` | same | same | docs only |
| Lasna faucet (Sepolia side) | `0x9b9BB25f1A81078C544C829c5EB7822d747Cf434` | dev.reactive.network/reactive-mainnet | `request(address)` payable; 1 ETH → 100 lREACT, max 5 ETH per tx | 0.05 ETH → lREACT credited within seconds, 2026-11-30 |
| Base Sepolia L1StandardBridge (on Sepolia) | `0xfd0Bf71F60660E2f608ed56e1659C450eB113120` | docs.base.org contract addresses | `depositETH(uint32,bytes)` payable | `version()` = 2.8.0, `OTHER_BRIDGE` = `0x4200…0010`; 0.2 ETH arrived in 328 s, 2026-11-30 |

## Quietus deployments (testnet; source of truth: contracts/deployments/testnet.json)
| What | Network | Address |
|---|---|---|
| QuietusReactive (watches Base Sepolia + Unichain Sepolia) | Lasna | `0x536b25cbcaC6f9CE68a8c6698df61D2903049B83` |
| QuietusDelegate | Base Sepolia | `0x4b4416284Cb2375600EbAAf9B4Deb59826929eDC` |
| QuietusTestToken (QTT, anyone can mint) | Base Sepolia | `0x27EC1F49c5caC95D97155F6e5B5Eb441b87a0fCB` |
| QuietusSlowRevokeToken (QSLOW, refuses a zero-approval for 8 s after a pull; retry proof only) | Base Sepolia | `0xFc8F4a20E1F2c769e6b9B7a2676511f8c6B6c94B` |
| QuietusDelegate | Unichain Sepolia | `0x47d474BcAD99862662a4d52a964828506D662556` (the same address as the spike's Lasna contract: same deployer, same nonce, different chain) |
| QuietusTestToken (QTT) | Unichain Sepolia | `0x237d4bC4c4f212f95f7d09f5Ba7299777e92d3a5` |
| Protected wallet (7702-delegated to QuietusDelegate) | Base Sepolia + Unichain Sepolia | `0x00f231E4F01F782F3aeE42bba286952D9228139D` |

QuietusDelegate `Revoked(address,address)` topic0: `0xc336937d058cc0fc95b7491390ffcf122da8cf400512d9714a76f644aa8955b7`.

## Event topics
| Event | topic0 |
|---|---|
| ERC-20 `Approval(address,address,uint256)` | `0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925` |
| ERC-20 `Transfer(address,address,uint256)` | `0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef` |
| Cron100 (~2 min) | `0xb49937fb8970e19fd46d48f7e3fb00d659deac0347f79cd7cb542f0fc1503c70` |
| Cron1000 (~17 min) | `0xe20b31294d84c3661ddc8f423abb9c70310d0cf172aa2714ead78029b325e3f4` |
| Proxy `BlacklistContract(address)` | `0x930136576d6bd679046e0c2e6212ce4cacec0401db71e9a27f906d2bab5e08f3` |

## SDKs and libraries
| Package | Version | What we use | Verified in |
|---|---|---|---|
| reactive-lib-omni | GitHub `Reactive-Network/reactive-lib-omni` HEAD (2026-05-21) | `AbstractReactive` (SYSTEM, REACTIVE_IGNORE, onlySystem), `AbstractCallback(IPayable proxy, address sender)` (onlyServiceProvider, onlyCallbackSender), `ISystemContract.CallbackConfiguration_V_1_0{chainId, recipient, gasLimit, payload}` | read from source 2026-11-30 |
| OpenZeppelin contracts | latest at install | ERC20 for the test token | — |
| viem | 2.58.8 | chain reads in the app | npm 2026-11-30 |

## How callbacks work (verified from source and docs)
- The proxy overwrites the first 160 bits of the payload with the requesting RC's address, so every callback's first parameter is `address` (pass `address(0)`).
- The proxy refuses recipients with `code.length == 0` and recipients in debt. A 7702-delegated EOA has code (`0xef0100 ‖ delegate`), so it is accepted (E-001).
- The recipient is billed. Charges come from reserves first (`depositTo(wallet)` on the proxy); if none are left, the proxy calls `pay(debt)` on the recipient, and a failure blacklists it. A failed callback is still billed and emits `CallbackFailure`.
- Of a 300,000 gasLimit, about 145,800 reaches the target (proxy overhead about 130,000), per Reactive MCP 2026-11-30.
- The proxy posts no `CallbackPosted` back to Lasna (the Reactive MCP trace in E-001), so delivery is only observable on the destination.
- Reaction cost is about 0.016 lREACT (MCP `get_rc_health`). One spike callback cost about 0.00000066 ETH from reserves.

## Traps
- Blockscout's public API (approvals index, D-012) returns 429 past about 10 requests a second per IP; repeated local testing can lock your IP out for a while. readApprovals backs off and caches a failed read for 30 s only.
- Next 16 cache lifetimes: `stale` under 30 s, `revalidate` 0, or `expire` under 5 min leave the prerender, and a page whose first screen reads them fails `next build` unless the read sits in Suspense. Use a custom profile (stale 30, revalidate 30, expire 600) for "retry soon".
- Next's build cache can keep serving old CSS after edits (Tailwind loader): `rm -rf .next` before a build you're verifying. Also check nothing else is listening on the port (`lsof -ti :3302`) before trusting a local screenshot.
- Unichain Sepolia's public RPC is load-balanced: right after a tx, a node can answer "nonce too low" or report stale code. deploy.sh retries sends and re-reads code; it refuses to record an empty value.
- Unichain Sepolia L1StandardBridge (on Sepolia): `0xea58fcA6849d79EAd1f26608855c2D6407d54Ce2`, from the superchain-registry (`superchain/configs/sepolia/unichain.toml`); `version()` 2.8.2. 0.1 ETH arrived within minutes.
- Pinned libraries (git submodules in contracts/lib): reactive-lib-omni v0.1.0 (3ade0dc), OpenZeppelin v5.7.0, forge-std v1.17.0. The local CI clones with `submodule update --init --recursive`.
- forge-lint inline suppressions apply to the line where a finding starts: build multi-line arguments in a local first, so the call is one line.
- `forge create` treats every value after `--constructor-args` as an argument: put it **last**, or it swallows `--rpc-url` and silently falls back to localhost.
- `https://sepolia.base.org` returns 403 to requests with no user agent (Python urllib's default). Send one.
- Base Sepolia makes 200 ms blocks: use timestamps for timers. Block timestamps have 1 s resolution, so loop latency in seconds is coarse; also report blocks.
- `getLogs` on Lasna is capped at 30,000 blocks per request.
- Subscriptions are equality-only, and ERC-721 `Approval`/`Transfer` share topic0 with ERC-20. Route on `log.opCode` (3 for ERC-20, 4 for ERC-721).
- Reverting inside `react()` is billed in full. Filter by returning early, not by reverting.
- The same origin log can be delivered twice, with no dedup. Make callbacks idempotent.
- Cron subscriptions bill every tick: subscribe only while needed.
- `cast send <self> --auth <delegate>` (self-sponsored 7702) asks for confirmation; pipe `y`. It handles the nonce+1 for the authorization correctly (E-001).
- A delegated wallet has code, so ERC-721/1155 safe transfers to it call `onERC*Received`. The delegate must implement them.

- GitHub Actions runs on this private repo end in `startup_failure` before any step runs (account-level; the workflow files and action tags check out). Until the repo is public (D-005), the gate runs locally: `npm run ci:local` mirrors ci.yml on a fresh clone of the commit, and a local `pre-push` hook (in .git/hooks, not tracked) runs it on every push. Bypass only deliberately: `--no-verify`.
- The global git config rewrites `https://github.com/` to SSH (`insteadOf`), which authenticates as a different account. The remote is `https://benedict-drio@github.com/benedict-drio/quietus.git` (doesn't match the rewrite) with `gh auth git-credential` as the repo-local credential helper.

## Environment
| Var | Purpose | Where to get it |
|---|---|---|
| `DEPLOYER_PK` / `DEPLOYER_ADDR` | deploys contracts, funds the others | generated locally, testnet only |
| `OWNER_PK` / `OWNER_ADDR` | the protected wallet (7702-delegated) | generated locally, testnet only |
| `SPENDER_PK` / `SPENDER_ADDR` | the "dapp" that pulls tokens in demos | generated locally, testnet only |
| `SEPOLIA_RPC`, `BASE_SEPOLIA_RPC`, `UNICHAIN_SEPOLIA_RPC`, `LASNA_RPC` | endpoints | above |
