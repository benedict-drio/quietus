# Plan
Build window: 2026-11-05 12:00 UTC → 2026-12-05 20:00 UTC
Started: 2026-11-30 15:34 UTC
Deadline source: https://dorahacks.io/hackathon/reactive-omni-buildathon/detail ("Deadline 2026/12/05 21:00", shown in UTC+1). Buffer: 10% of the time from Started (12 h 27 m). Freeze: 80% (2026-12-04 19:06 UTC), which is later than 48 h before the deadline.

Track: **Set It and Forget It** (one track per build). Judging: Execution, Integration, Usefulness, Craft, equally weighted. Entries with no on-chain reactive transactions and callbacks are not scored further.

| # | Milestone | When | Exit criteria (a stranger could check these) | Due | Status |
|---|---|---|---|---|---|
| M0 | Rigged | 10% | D-001 recorded; riskiest dependency spiked with evidence (E-001); hello-world deployed to production; design direction locked (best references in `internal/design/bar/`, `impeccable shape` run) | 2026-12-01 04:00 UTC | in progress |
| M1 | Walking skeleton | 40% | `QuietusReactive` + `QuietusDelegate` deployed from `contracts/` with tests; a real approve → use → revoke loop on Base Sepolia; the deployed app shows that wallet's live approvals and revokes in the signature component (chosen from three variants) | 2026-12-02 17:20 UTC | |
| M2 | Core claim | 65% | Ack + Cron retry proven (a forced callback failure is retried until the wallet's `Revoked` is seen); Unichain Sepolia live; reversal beat (second pull reverts) on screen; ≥20 measured loops in docs/EVIDENCE.md | 2026-12-04 00:26 UTC | |
| M3 | UI pass | 75% | `impeccable critique` and `polish` findings fixed; motion pass; `ui-audit.mjs` no FAIL on the deployed app; first screen beats the best reference with names hidden | 2026-12-04 12:53 UTC | |
| M4 | Proof surface | freeze | README proof section with the security model of the delegate; every claim verified in the claims table; video (< 3 min) recorded on the finished UI; benchmark run | 2026-12-04 19:06 UTC | |
| M5 | Submitted | deadline − buffer | DoraHacks form submitted with the verbatim thesis, contract addresses, loop tx hashes, video; preflight passed from a phone | 2026-12-05 07:33 UTC | |

## Saturday plan (2026-12-05, one sitting, 07:00 → 20:00 UTC; times below in UTC)
Work pauses from 2026-11-30 ~18:30 UTC until 2026-12-05 07:00 UTC (08:00 UTC+1). The milestone dates above no longer hold; this block replaces them.
| By (UTC) | Done |
|---|---|
| 07:15 | Design direction locked (D-007: the user picks the D3 + D2 hybrid, D3 or D2); `npm run ci:local` green |
| 09:30 | **M1 contracts:** `contracts/` with QuietusReactive (Approval/Transfer subscriptions, revoke requests, Lasna event per D-006, ack on `Revoked`, Cron retry per D-004) + QuietusDelegate; forge tests for every guard; deployed to Lasna + Base Sepolia; fresh owner wallet delegated; one loop with hashes |
| 10:30 | **Proof data:** harness runs ≥20 loops plus one real reverted second pull (fixed gas limit); results in EVIDENCE with receipts |
| 14:00 | **App:** the chosen direction built mobile-first with live chain reads (viem), the signature component animating the real loop, proof section; deployed; `ui-audit.mjs` no FAIL |
| 15:30 | **README proof** (thesis, live link, contracts, loop hashes, latency table, delegate security model, limits); claims table verified |
| 17:00 | **Video** (< 3 min) cut from the live app |
| 18:00 | Repo flipped public (D-005); `ci:local` + gitleaks clean; DoraHacks form submitted |
| 18:00 → 20:00 | Buffer only. No feature work. |

Cuts on the table if 09:30 slips (the user decides; nothing is cut silently): Unichain Sepolia (Base Sepolia only), Cron retry (narrow "every" in the claim instead), the D2 proof diagram.

## Work items
### M0 · Rigged (due 2026-12-01 04:00 UTC)
- [x] Thesis and name: done when internal/THESIS.md holds the claim, the break test and the name check (D-002)
- [x] Spike the riskiest dependency: done when a Reactive callback is delivered to a 7702-delegated EOA on testnet with hashes (E-001)
- [x] Foundation: done when AGENTS.md, docs/*, clock and CI exist and the cold-start test passes
- [x] GitHub repo + Vercel production deploy of the current app: done when the production URL serves the thesis h1 and `ui-audit.mjs` on it has no FAIL lines (E-002, D-005)
- [ ] Design direction locked: done when ≥3 reference captures are in `internal/design/bar/` and `impeccable shape` output is recorded

### M1 · Walking skeleton (due 2026-12-02 17:20 UTC)
- [ ] `contracts/` Foundry project (reactive-lib-omni, OpenZeppelin), with gate commands in CI: done when CI's contracts job is green
- [ ] `QuietusReactive` + `QuietusDelegate` with tests for every guard and failure path: done when `forge test` passes, including forged caller, foreign RC, ERC-721 log and duplicate log
- [ ] Deploy to Lasna + Base Sepolia, delegate a fresh wallet: done when one approve → pull → revoke loop has 4 hashes in EVIDENCE
- [ ] App reads the wallet's approvals and revokes from chain (no backend): done when the deployed page shows that loop, labelled with chain and block

### M2–M5
- M2: ack + Cron retry; Unichain Sepolia; latency harness (≥20 loops)
- M3: UI pass
- M4: README proof, video
- M5: flip the repo public (D-005), then submit

## Cut list
- ERC-721 / ERC-1155 operator approvals (`setApprovalForAll`): out of the claim (D-002); stretch only.
