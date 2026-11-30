# State
_Last verified: 2026-11-30 17:05 UTC at the foundation commit_

**Thesis:** Every ERC-20 approval your wallet signs ends within seconds of its first use, in the wallet you already have.
**Milestone:** M0 · Rigged (checkpoint 2026-12-01 04:00 UTC) · **Deadline:** 2026-12-05 20:00 UTC (time left: the clock line)
**Next action:** create the GitHub repo and deploy the current app to Vercel production (M0 item; needs the user's go-ahead on visibility)
**Blocked on:** the user's decision on repo visibility (private until submission, or public now)

## Works (verified this session)
| Capability | Verified by | Evidence |
|---|---|---|
| Reactive callback delivered to, executed in, and paid by a 7702-delegated EOA (spike contracts) | ran the loop on Base Sepolia + Lasna | E-001 |
| App gate: lint (0 warnings), typecheck, build | ran locally | — |
| Starter first-screen audit (thesis h1, previews, 375 px) | `ui-audit.mjs` on localhost: no FAIL | internal/design/audit/rig |

## Deployed
| What | Network | Address / URL | Last checked |
|---|---|---|---|
| Spike only (not product): SingleUseReactive | Lasna | 0x47d474BcAD99862662a4d52a964828506D662556 | 2026-11-30 |
| Spike only: SingleUseDelegate, SpikeToken | Base Sepolia | 0xc9857B533201340d1F76077BB4E7383F96C27320, 0x237d4bC4c4f212f95f7d09f5Ba7299777e92d3a5 | 2026-11-30 |
| App | — | not deployed | — |

## Broken or unverified
- No product contracts yet; `contracts/` doesn't exist (M1)
- Site lede is still the starter placeholder (src/lib/site.json)

## Claims not yet verified
- C-1 the thesis: needs the product contracts, ack + retry (D-004) and ≥20 loops

## Open questions
- Repo visibility and when it flips public: the user
