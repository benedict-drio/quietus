# State
_Last verified: 2026-12-02 08:30 UTC_

**Thesis:** Every ERC-20 approval your wallet signs ends within seconds of its first use, in the wallet you already have.
**Milestone:** M1 contracts done, M2 chain proofs done; the app is left (blocked on the design pick). M1 checkpoint 2026-12-02 17:20 UTC · **Deadline:** 2026-12-05 20:00 UTC (time left: the clock line)
**Next action:** the user picks the round-3 design (A Seal + C's ledger recommended); then build the app's live chain view (last M1 item; the reversal beat on screen closes M2)
**Blocked on:** nothing

## Works (verified this session)
| Capability | Verified by | Evidence |
|---|---|---|
| Reactive callback delivered to, executed in, and paid by a 7702-delegated EOA (spike contracts) | ran the loop on Base Sepolia + Lasna | E-001 |
| CI gate (npm ci, lint 0 warnings, typecheck, build, gitleaks over history) on a fresh clone | `npm run ci:local` via the pre-push hook, a7f8e08 | — |
| Production first screen: thesis h1 server-rendered, no FAIL lines | `ui-audit.mjs` on https://quietus-tau.vercel.app | E-002 |
| Product loop on testnet: approve → pull → Lasna reaction → revoke in the wallet (6 blocks, 1 s) → ack; real second pull reverted | `contracts/script/loop.py 1 --second-pull` | E-003 |
| 21 measured loops: all revoked, median 1 s, max 2 s; second pulls reverted | `loop.py 20 --second-pull` | E-005 |
| Retry on-chain: failed delivery → Cron retry landed in 28 s → ack | `loop.py --token <slow token>` | E-006 |
| Unichain Sepolia: 11/11 loops revoked, max 3 s | `loop.py 10 --chain unichain` | E-007 |
| 32 contract tests, lint clean (--deny warnings) | `forge test` | E-004 |

## Deployed
| What | Network | Address / URL | Last checked |
|---|---|---|---|
| Spike only (not product): SingleUseReactive | Lasna | 0x47d474BcAD99862662a4d52a964828506D662556 | 2026-11-30 |
| Spike only: SingleUseDelegate, SpikeToken | Base Sepolia | 0xc9857B533201340d1F76077BB4E7383F96C27320, 0x237d4bC4c4f212f95f7d09f5Ba7299777e92d3a5 | 2026-11-30 |
| QuietusReactive | Lasna | 0x536b25cbcaC6f9CE68a8c6698df61D2903049B83 | 2026-12-02 |
| QuietusDelegate · QuietusTestToken · protected wallet | Base Sepolia | 0x4b4416284Cb2375600EbAAf9B4Deb59826929eDC · 0x27EC1F49c5caC95D97155F6e5B5Eb441b87a0fCB · 0x00f231E4F01F782F3aeE42bba286952D9228139D | 2026-12-02 |
| App (starter first screen) | Vercel production | https://quietus-tau.vercel.app (repo benedict-drio/quietus, private until 2026-12-05) | 2026-11-30 |

## Broken or unverified
- GitHub Actions: `startup_failure` on the private repo (account-level); the gate runs locally until the repo is public (CONTEXT traps)
- Site lede is still the starter placeholder (src/lib/site.json)

## Claims not yet verified
- C-1 the thesis: qualified (say "on testnet")

## Open questions
- D-007 design pick: the user (2026-12-02)

## Funds (testnet, deployer 0x2DaD…9871)
- Sepolia ~0.25 ETH · Base Sepolia ~0.18 ETH · Lasna ~4.1 lREACT (checked 2026-11-30)
