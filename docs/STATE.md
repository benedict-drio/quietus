# State
_Last verified: 2026-12-03 ~11:00 UTC_

**Thesis:** Every ERC-20 approval your wallet signs ends within seconds of its first use, in the wallet you already have.
**Milestone:** M5 done. Submitted to the Reactive Omni Buildathon (track: Set It and Forget It). The repo is public and the `submission` tag points at 668a078.
**Next action:** none required. Optional: keep the live page and the reactive contract funded through judging.
**Blocked on:** nothing

## Works (verified)
| Capability | Verified by | Evidence |
|---|---|---|
| Product loop on testnet: approve → pull → Lasna reaction → revoke in the wallet → ack; the spender's second pull reverts | `contracts/script/loop.py 1 --second-pull` | E-003 |
| 35 measured loops, all revoked: Base Sepolia 24/24 (median 1 s, worst 2 s), Unichain Sepolia 11/11 (median 2 s, worst 3 s) | live `/ledger.json`, 2026-12-03 | E-005, E-007 |
| Retry on-chain: failed delivery → Cron retry landed in 28 s → ack | `loop.py --token <slow token>` | E-006 |
| Control wallet (never armed) still has 90 QTT standing after the same approve-and-pull | live `/approvals.json` | E-009 |
| 32 contract tests, `forge lint --deny warnings` clean | `forge test` | E-004 |
| Full gate (lint, typecheck, build, contracts, gitleaks) on a fresh clone | `npm run ci:local`, run by the pre-push hook on every push | — |
| Production first screen: thesis server-rendered, no FAIL lines | `scripts/ui-audit.mjs` on https://quietus-tau.vercel.app | E-002, E-008 |
| Demo video public at https://youtu.be/voKDJJx7Cf4 (2:20); captions in docs/film/quietus.srt | oEmbed 200, 2026-12-03 | — |

## Deployed
| What | Network | Address / URL |
|---|---|---|
| QuietusReactive | Reactive Lasna | 0x536b25cbcaC6f9CE68a8c6698df61D2903049B83 |
| QuietusDelegate · test token QTT · protected wallet | Base Sepolia | 0x4b4416284Cb2375600EbAAf9B4Deb59826929eDC · 0x27EC1F49c5caC95D97155F6e5B5Eb441b87a0fCB · 0x00f231E4F01F782F3aeE42bba286952D9228139D |
| QuietusDelegate · test token QTT (same wallet, also delegated) | Unichain Sepolia | 0x47d474BcAD99862662a4d52a964828506D662556 · 0x237d4bC4c4f212f95f7d09f5Ba7299777e92d3a5 |
| QSLOW, the token built to refuse once (retry proof) | Base Sepolia | 0xFc8F4a20E1F2c769e6b9B7a2676511f8c6B6c94B |
| Live page | Vercel | https://quietus-tau.vercel.app |
| Spike (E-001 only, not the product): SingleUseReactive · SingleUseDelegate | Lasna · Base Sepolia | 0x47d474BcAD99862662a4d52a964828506D662556 · 0xc9857B533201340d1F76077BB4E7383F96C27320 |

Full list: contracts/deployments/testnet.json.

## Known issues
- GitHub Actions doesn't start jobs on this account because of a billing lock, so runs end in 3 s with no steps. The same gate runs locally (`npm run ci:local`), as the README explains.
- The screen-reader check used the accessibility tree as a stand-in for VoiceOver.

## Claims
- C-1, the thesis: holds on testnet. Always say "on testnet". Not audited.
