# State
_Last verified: 2026-11-30 ~18:30 UTC. Work resumes 2026-12-05 07:00 UTC (08:00 UTC+1), a single sitting to submission._

**Thesis:** Every ERC-20 approval your wallet signs ends within seconds of its first use, in the wallet you already have.
**Milestone:** M0 almost done (only the design pick is left); then the Saturday plan in docs/PLAN.md · **Deadline:** 2026-12-05 20:00 UTC (time left: the clock line)
**Next action:** the user picks the design (D-007: hybrid recommended; renders in internal/design/explore/round2/renders/), then start M1 contracts in `contracts/`, porting the spike (internal/spike/src) plus D-004 ack/retry and the D-006 event
**Blocked on:** nothing

## Works (verified this session)
| Capability | Verified by | Evidence |
|---|---|---|
| Reactive callback delivered to, executed in, and paid by a 7702-delegated EOA (spike contracts) | ran the loop on Base Sepolia + Lasna | E-001 |
| CI gate (npm ci, lint 0 warnings, typecheck, build, gitleaks over history) on a fresh clone | `npm run ci:local` via the pre-push hook, a7f8e08 | — |
| Production first screen: thesis h1 server-rendered, no FAIL lines | `ui-audit.mjs` on https://quietus-tau.vercel.app | E-002 |

## Deployed
| What | Network | Address / URL | Last checked |
|---|---|---|---|
| Spike only (not product): SingleUseReactive | Lasna | 0x47d474BcAD99862662a4d52a964828506D662556 | 2026-11-30 |
| Spike only: SingleUseDelegate, SpikeToken | Base Sepolia | 0xc9857B533201340d1F76077BB4E7383F96C27320, 0x237d4bC4c4f212f95f7d09f5Ba7299777e92d3a5 | 2026-11-30 |
| App (starter first screen) | Vercel production | https://quietus-tau.vercel.app (repo benedict-drio/quietus, private until 2026-12-05) | 2026-11-30 |

## Broken or unverified
- No product contracts yet; `contracts/` doesn't exist (M1)
- GitHub Actions: `startup_failure` on the private repo (account-level); the gate runs locally until the repo is public (CONTEXT traps)
- Site lede is still the starter placeholder (src/lib/site.json)

## Claims not yet verified
- C-1 the thesis: needs the product contracts, ack + retry (D-004) and ≥20 loops

## Open questions
- D-007 design pick: the user, first thing on 2026-12-05
- If 09:30 UTC slips: which cut (Unichain / Cron retry / proof diagram): the user

## Funds (testnet, deployer 0x2DaD…9871)
- Sepolia ~0.25 ETH · Base Sepolia ~0.18 ETH · Lasna ~4.1 lREACT (checked 2026-11-30)
