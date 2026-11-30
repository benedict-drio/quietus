# State
_Last verified: 2026-11-30 17:05 UTC at the foundation commit_

**Thesis:** Every ERC-20 approval your wallet signs ends within seconds of its first use, in the wallet you already have.
**Milestone:** M0 · Rigged (checkpoint 2026-12-01 04:00 UTC) · **Deadline:** 2026-12-05 20:00 UTC (time left: the clock line)
**Next action:** lock the design direction: capture ≥3 references into internal/design/bar/, then run `impeccable shape` (last M0 item)
**Blocked on:** nothing

## Works (verified this session)
| Capability | Verified by | Evidence |
|---|---|---|
| Reactive callback delivered to, executed in, and paid by a 7702-delegated EOA (spike contracts) | ran the loop on Base Sepolia + Lasna | E-001 |
| App gate: lint (0 warnings), typecheck, build | ran locally | — |
| Production first screen: thesis h1 server-rendered, no FAIL lines | `ui-audit.mjs` on https://quietus-tau.vercel.app | E-002 |

## Deployed
| What | Network | Address / URL | Last checked |
|---|---|---|---|
| Spike only (not product): SingleUseReactive | Lasna | 0x47d474BcAD99862662a4d52a964828506D662556 | 2026-11-30 |
| Spike only: SingleUseDelegate, SpikeToken | Base Sepolia | 0xc9857B533201340d1F76077BB4E7383F96C27320, 0x237d4bC4c4f212f95f7d09f5Ba7299777e92d3a5 | 2026-11-30 |
| App (starter first screen) | Vercel production | https://quietus-tau.vercel.app (repo benedict-drio/quietus, private until 2026-12-05) | 2026-11-30 |

## Broken or unverified
- No product contracts yet; `contracts/` doesn't exist (M1)
- Site lede is still the starter placeholder (src/lib/site.json)

## Claims not yet verified
- C-1 the thesis: needs the product contracts, ack + retry (D-004) and ≥20 loops

## Open questions
- none
