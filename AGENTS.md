# Quietus — build rules and pinned context

Every ERC-20 approval your wallet signs ends within seconds of its first use, in the wallet you already have.

**Read `docs/STATE.md` first.** It is the current truth: what works, what's deployed, what's next.

## How it works (one paragraph)
The wallet delegates, via EIP-7702, to `QuietusDelegate`, which can do exactly one thing: set one of the wallet's ERC-20 allowances to zero, and only when Reactive Network's callback proxy delivers a callback from our `QuietusReactive` contract. `QuietusReactive` lives on Reactive Lasna. It subscribes to `Approval(owner = wallet)` and `Transfer(from = wallet)` on any token contract on Base Sepolia (and Unichain Sepolia). When a token leaves the wallet, every live approval of that token is revoked by a callback into the wallet itself.

## Repo layout
```
src/            Next.js app (App Router): the live view of a wallet's approvals, read from chain
contracts/      Foundry: QuietusReactive (Lasna), QuietusDelegate (Base/Unichain Sepolia), tests, scripts
scripts/        ui-audit.mjs and measurement scripts
docs/           STATE, PLAN, DECISIONS, EVIDENCE, CONTEXT; see the protocol below
internal/       research, thesis, strategy, spike: gitignored, never commit
```

## Pinned versions
Looked up on 2026-11-30, never from memory. Re-check before any upgrade.

| | Pinned |
|---|---|
| Node | 26 (LTS line; local 26.7.0). **Node 20 is end-of-life and must never appear.** |
| Next.js / React | 16.4.6 / 19.3.0 |
| TypeScript | 6.0.3. typescript-eslint accepts `>=4.8.4 <6.1.0`, so **not 7.x** |
| ESLint | 9.39.5 (the eslint-config-next 16.4.6 plugin set is on 9) |
| viem | 2.58.8 |
| Solidity / EVM | 0.8.29 / `prague` (EIP-7702 needs it) |
| Foundry | forge 1.8.3; CI `foundry-rs/foundry-toolchain@v1.9.2` |
| Reactive library | `Reactive-Network/reactive-lib-omni` (Omni; **never** the legacy `reactive-lib`, `vmOnly`, `service.subscribe` or `emit Callback`) |

## Rules
1. **No mocks, no fake data, no demo mode.** Every rendered value comes from chain reads (Base Sepolia, Unichain Sepolia, Lasna). The chain is authoritative; the app stores nothing.
2. **Verify every call before writing it.** Solidity: the installed `reactive-lib-omni` sources and `docs/CONTEXT.md`. viem: the installed `.d.ts`. Reactive questions: the Reactive MCP (`https://mcp.rnk.dev/mcp`) or dev.reactive.network, never memory. If a call can't be verified, stop and say so.
3. **Phase-gated.** Build the current milestone only (docs/PLAN.md), then stop for confirmation.
4. **Tests cover failure paths:** forged callers, foreign reactive contracts, duplicate logs, ERC-721-shaped logs, failed callbacks.
5. **No secrets in the repo.** Keys live in `.env` (gitignored); `.env.example` has blank values.
6. **Never cut scope silently.** Present the tradeoff on technical merit and record accepted cuts in docs/DECISIONS.md.
7. **Delegate safety is non-negotiable.** `QuietusDelegate` runs as the user's wallet. It holds no storage (immutables only), has exactly one state-changing path (`approve(spender, 0)`), and checks both `onlyServiceProvider` (the callback proxy) and `onlyCallbackSender` (our RC). It must keep the wallet able to receive ETH, ERC-721 and ERC-1155. Any change to it needs a test for each guard.
8. **Callbacks are idempotent and acknowledged.** The same origin log can arrive twice, and Reactive doesn't retry. Revoking twice is harmless. A revoke counts as done only when the wallet's `Revoked` event is seen; unacknowledged revokes are re-requested on a Cron tick.
9. **Base Sepolia makes 200 ms blocks:** use timestamps, never block counts, for any timer.
10. **Every commit is public from the first commit.** Plain messages saying what changed and why; no competitor names, no strategy, no keys, no unverified claims.

## Frontend conventions
- `DESIGN-RULES.md` is the authority for every interface. Build mobile-first at 375 px; screenshot 375 and 1440 before committing a UI change.
- Amounts stay `bigint` base units end to end and are formatted only at render.
- Every chain read shows where it came from (chain, block or tx) and when it was read.

## Gate (must be green before any milestone closes; CI runs the same)
| Part | Gate |
|---|---|
| App | `npm run lint -- --max-warnings=0` · `npx tsc --noEmit` · `npm run build` |
| Contracts (`contracts/`) | `forge fmt --check` · `forge lint --deny warnings` · `forge build --sizes` · `forge test` |

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Design rules

Read `DESIGN-RULES.md` before any UI work. It's the authority for layout, type, spacing, colour, touch and states: skills and tools, impeccable included, work inside it, and it wins any conflict. Build mobile-first at 375 px, with sizes and colours from the tokens in `src/app/globals.css`, and screenshot 375 and 1440 before committing a UI change.

## Where things live
| Concern | File |
|---|---|
| Current truth: what works, what's deployed, what's next | docs/STATE.md (read it first) |
| Time left and current phase | the clock line printed at session start |
| Milestones, the build window, work items | docs/PLAN.md |
| Why we chose what we chose | docs/DECISIONS.md (append-only) |
| Proof that things work, and every public claim it backs | docs/EVIDENCE.md (raw captures in docs/evidence/) |
| Demo script, video script, submission draft | docs/RUNOFSHOW.md, docs/VIDEO.md, internal/SUBMISSION.md |
| Verified facts about dependencies, and traps | docs/CONTEXT.md. Read it before touching any integration. |
| Research, strategy, thesis notes | internal/ (gitignored) |

## Operating protocol
- **Start:** read docs/STATE.md and the clock line, then the open work items for the current milestone in docs/PLAN.md and the last 3 entries of docs/DECISIONS.md. Say the next action back before starting.
- **Work:** one item at a time, as a small commit to `main` that passes the gate, with the evidence in the message.
- **Parallel agents** only on independent items with their own acceptance criteria, each in its own git worktree, merged only when its gate is green. Never two agents on the demo path at once.
- **Before publishing** a post, README change, submission or video: every factual sentence in it has a `verified` row in the claims table in docs/EVIDENCE.md, re-checked against live state today.
- **Finish:** append EVIDENCE and DECISIONS, update CONTEXT and the claims table, tick work items with evidence, rewrite docs/STATE.md, commit.
- **Truth rule:** never write a claim into STATE, README or a commit message that wasn't verified this session. Write "unverified" instead.
- **Decisions:** never relitigate an accepted decision without new evidence; supersede it with a new entry.
