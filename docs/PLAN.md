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

## Schedule note (2026-12-02)
Work resumed 2026-12-02 08:07 UTC, earlier than the paused single-day plan assumed, so that plan is dropped and the milestone dates above hold again. M1 is due today at 17:20 UTC.

## Work items
### M0 · Rigged (due 2026-12-01 04:00 UTC)
- [x] Thesis and name: done when internal/THESIS.md holds the claim, the break test and the name check (D-002)
- [x] Spike the riskiest dependency: done when a Reactive callback is delivered to a 7702-delegated EOA on testnet with hashes (E-001)
- [x] Foundation: done when AGENTS.md, docs/*, clock and CI exist and the cold-start test passes
- [x] GitHub repo + Vercel production deploy of the current app: done when the production URL serves the thesis h1 and `ui-audit.mjs` on it has no FAIL lines (E-002, D-005)
- [ ] Design direction locked: done when ≥3 reference captures are in `internal/design/bar/` and `impeccable shape` output is recorded

### M1 · Walking skeleton (due 2026-12-02 17:20 UTC)
- [x] `contracts/` Foundry project (reactive-lib-omni, OpenZeppelin), with gate commands in CI: done when CI's contracts job is green (local CI gate: `npm run ci:local`)
- [x] `QuietusReactive` + `QuietusDelegate` with tests for every guard and failure path: done when `forge test` passes, including forged caller, foreign RC, ERC-721 log and duplicate log (E-004)
- [x] Deploy to Lasna + Base Sepolia, delegate a fresh wallet: done when one approve → pull → revoke loop has 4 hashes in EVIDENCE (E-003)
- [x] App reads the wallet's approvals and revokes from chain (no backend): done when the deployed page shows that loop, labelled with chain and block (E-008)

### M2–M5
- [x] M2: ack + Cron retry proven on-chain (E-006); Unichain Sepolia live (E-007); ≥20 measured loops (E-005); real reverted second pull (E-003, E-005). The reversal beat is on screen: the record ends in the reverted second pull (E-008)
- M3: UI pass. Done 2026-12-02: impeccable critique + polish, motion pass, a11y (keyboard, accessibility tree, 200% zoom, 320/1920), all ten cold-judge fixes, ui-audit with no FAIL lines. Open: a masked first-screen comparison and a second cold judge after deploy
- [x] M4: README proof (0fdfc37); first-screen wallet check and parchment sheets (b0cd88c); film 2:20, cold judge 8/10 film, 4/5 craft (internal/film/film/quietus-master.mp4, no GitHub link)
- [x] M5: repo public (D-005); submitted on DoraHacks with the thesis, contract addresses, loop hashes and video; `submission` tag on 668a078

## Cut list
- ERC-721 / ERC-1155 operator approvals (`setApprovalForAll`): out of the claim (D-002); stretch only.
