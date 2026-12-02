# Evidence
Every public claim, and the proof behind it. Proofs are append-only. Claims are re-checked against live state before anything is published.

## Claims
| # | Claim (verbatim) | Appears in | Proof | Status | Checked |
|---|---|---|---|---|---|
| C-1 | Every ERC-20 approval your wallet signs ends within seconds of its first use, in the wallet you already have. | site h1, repo description, (planned) README subtitle, form, video close | E-005 (21/21 Base Sepolia loops, max 2 s) and E-004 (ack + retry unit-tested). E-006 (retry observed on-chain), E-007 (Unichain). Qualifier for copy: testnet | qualified: say "on testnet" until mainnet | 2026-12-02 |
| C-2 | Base Sepolia: 21/21 loops, median 6 blocks · 1 s, worst 9 blocks · 2 s; Unichain Sepolia: 11/11, median 2 blocks · 2 s, worst 3 blocks · 3 s | README Proof table, page Measured | E-005, E-007 (re-read live by /ledger.json) | verified | 2026-12-02 |
| C-3 | A failed delivery is retried on Cron and landed 28 s after the pull | README, page "When it fails" | E-006 | verified | 2026-12-02 |
| C-4 | 32 Foundry tests; `forge lint --deny warnings` clean | README | E-004 (re-run 2026-12-02: 32 passed) | verified | 2026-12-02 |
| C-5 | The delegate declares no storage, has one state-changing path, answers only to the proxy for its own reactive contract, refuses addresses without code, keeps the wallet able to receive ETH/721/1155 | README "The delegate's terms", page Security model | contracts/src/QuietusDelegate.sol; tests in E-004 | verified | 2026-12-02 |
| C-6 | Omni runs ~1 s blocks with instant finality | README "Why it needs Reactive" | Reactive's buildathon page and mainnet migration post (internal/research/raw, 2026-11-30) | verified (sponsor's own figure) | 2026-12-02 |
| C-7 | An unlimited approval is never spent in full; Permit2 expiry covers only apps that use Permit2, and the token approval to Permit2 stays; a revoke bot needs authority over the wallet | README problem section, page comparison table | Mechanical: an ERC-20 allowance of 2^256-1 is not decremented by OpenZeppelin's _spendAllowance; Permit2 holds its own allowances on top of the token's approval to the Permit2 contract | verified (by construction) | 2026-12-02 |
| C-8 | Arm steps: deploy.sh deploys the reactive contract (2 lREACT), a delegate per chain, signs the 7702 delegation, checks the code, prepays 0.005 ETH per chain; needs WALLET_PK, WALLET_ADDR, DEPLOYER_PK, SPENDER_ADDR | README "Arm your wallet", page Arm section | contracts/script/deploy.sh as run on 2026-12-02 (Base + Unichain) | verified | 2026-12-02 |

## Proofs
| # | Date | Claim | Proof | Commit |
|---|---|---|---|---|
| E-001 | 2026-11-30 | Spike (throwaway contracts, not the product): a Reactive callback is delivered to, executed in, and paid for by an EIP-7702-delegated EOA on Base Sepolia. Pull → revoke: 5 blocks, 1 s on Base Sepolia's clock; the second pull reverts | `docs/evidence/E-001/` (receipts + Reactive MCP trace) · [pull](https://sepolia.basescan.org/tx/0x566295e159557f74efb0547bf5a3687fddd76de09fb4f0c5c448995bb8c6bd97) · [reaction](https://lasna.reactscan.net/tx/0x78c7b87069135e694a57a8e77f01e1905087be9c3a664b086e5873bf24464a13) · [revoke](https://sepolia.basescan.org/tx/0x6f50a885f140c9f95b43cc32905e5dc829de3ead017fdba46506976cbe439d5a) | pre-repo spike |
| E-002 | 2026-11-30 | Production deploy serves the thesis as a server-rendered h1; first-screen audit has no FAIL lines (1 WARN: the headline runs 6 lines on a phone) | https://quietus-tau.vercel.app · `curl -s https://quietus-tau.vercel.app \| grep '<h1'` | 251ebc1 |
| E-003 | 2026-12-02 | Product contracts: a real loop on Base Sepolia + Lasna. Approve [0xcd33762e…](https://sepolia.basescan.org/tx/0xcd33762e5eaf5f9dfe51f9aa464b7805f3f2db6000a62530c19b5aabcf8c37db) → pull [0x40540e7c…](https://sepolia.basescan.org/tx/0x40540e7c5d8992f9946b0290e6668ccefb977cc2347f53aee0bbdab35ccd00d9) → Lasna reaction [0x263f4e96…](https://lasna.reactscan.net/tx/0x263f4e9652d10064fe078793aec16d4540c845edec575f4c75ba550e64ce8afc) → revoke at the wallet [0x5d8baafb…](https://sepolia.basescan.org/tx/0x5d8baafb194f69cdcbf78027d5ace49843b22df080b7a74c64fd32d9422af377) → acknowledgement [0x1c4a98a7…](https://lasna.reactscan.net/tx/0x1c4a98a7815b9d47620909562f17b54746f31a6b72d8aaed66a4e14d8a9cdcc1). Pull → revoke: 6 blocks, 1 s on Base Sepolia's clock; allowance after: 0. Real second pull mined and **reverted** (status 0): [0xdbac600d…](https://sepolia.basescan.org/tx/0xdbac600d84368c33e5a71e524015014b717383ea751bc0d1fc928b651fe937fa) | `docs/evidence/E-003/` (6 receipts + deployments.json) · `docs/evidence/loops.jsonl` · re-run: `python3 -I contracts/script/loop.py 1 --second-pull` | fc051cb |
| E-004 | 2026-12-02 | 31 contract tests pass, including every delegate guard (non-proxy caller, foreign reactive contract, no-code token, zero addresses), duplicate logs, ERC-721-shaped logs, retry, abandon after 6 attempts, both chains, and an end-to-end loop through a real 7702-delegated wallet. `forge lint --deny warnings` is clean | `cd contracts && forge test` | fc051cb |
| E-005 | 2026-12-02 | 21 measured loops: 21/21 allowances ended at 0; pull → revoke median 6 blocks / 1 s, max 9 blocks / 2 s (Base Sepolia's clock); every loop acknowledged on Lasna; both real second pulls reverted | `docs/evidence/E-005-latency.md` · `docs/evidence/loops.jsonl` | (this commit) |
| E-006 | 2026-12-02 | Retry on-chain: attempt 1 delivery failed at the proxy (`CallbackFailure`), no acknowledgement, Cron retry (attempt 2) landed the revoke 28 s after the pull, acknowledged on Lasna | `docs/evidence/E-006-retry.md` · `docs/evidence/E-006/` | (this commit) |
| E-007 | 2026-12-02 | Unichain Sepolia: 11/11 loops revoked, median 2 blocks / 2 s, max 3 s; real second pull reverted | `docs/evidence/E-007-unichain.md` | (this commit) |
| E-008 | 2026-12-02 | The page on production: thesis h1 and the seal server-rendered from chain (latest discharge, Unichain Sepolia #69,348,661), visible ~1.5 s after navigation; layout shift ≤ 0.001 at 320–1440 px; no FAIL lines in the first-screen audit. /ledger.json serves the same 33 discharges | `node scripts/ui-audit.mjs https://quietus-tau.vercel.app --signature '.hero-stage' …` · https://quietus-tau.vercel.app/ledger.json | (this commit) |

### E-001 output
~~~text
Delegation (7702, self-sponsored): 0x383a20ff77b31cf87fcde007174ede2496eb73b14ad8eccc955f4e3809d3f6c1  block 65670078  → owner code 0xef0100c9857b533201340d1f76077bb4e7383f96c27320
Approve (owner → spender, 100 SPK): 0x9479cc5e33eba9b365830175dad3acf63fb34cbd9b407c08644d4a4519cd7cfb  block 65670178
Pull (spender transferFrom 10 SPK):  0x566295e159557f74efb0547bf5a3687fddd76de09fb4f0c5c448995bb8c6bd97  block 65670206
Lasna reaction (react ok, 1 callback): 0x78c7b87069135e694a57a8e77f01e1905087be9c3a664b086e5873bf24464a13  block 9628332
Revoke callback (via proxy, status 1): 0x6f50a885f140c9f95b43cc32905e5dc829de3ead017fdba46506976cbe439d5a  block 65670211
Pull → revoke: 5 blocks, 1 s (block timestamps). Second pull: reverted, ERC20InsufficientAllowance.
~~~
n = 1. No number from this goes on a public surface until the product contracts reproduce it over ≥20 loops.
