# Decisions
Append-only. To change a decision, add a new entry that supersedes it.

## D-001 · Build approval-ending for an existing wallet, in Set It and Forget It · 2026-11-30 · accepted
**Context:** Reactive Omni Buildathon, one track per build. Judges ask whether the subscription does real work, whether the project would be simpler without Reactive, and whether callbacks fired on-chain.
**Decision:** A reactive contract on Lasna watches `Approval` and `Transfer` events from one wallet, on any token contract, and calls back into that same wallet (delegated via EIP-7702) to set used allowances to zero. Track: Set It and Forget It.
**Alternatives:** (1) The same logic behind a dedicated smart-account wallet. Rejected as the lead because it makes the user move funds; kept as the fallback if 7702 delivery had failed. (2) A vault that screens approvals. Rejected: it only protects funds moved into it. (3) Watching Reactive's own failure events to keep contracts alive, with or without a model. Rejected: the remedies are deterministic, so a model adds nothing.
**Consequences:** The product's core is code that runs as the user's wallet, so the delegate's security model is part of the product and of the README. Revisit if a callback to a delegated EOA stops being delivered.
**Evidence:** E-001 (spike passed on testnet).

## D-002 · Name Quietus; claim narrowed to ERC-20 · 2026-11-30 · accepted
**Context:** A one-word name, and one falsifiable claim used verbatim everywhere.
**Decision:** Name **Quietus** (the formal discharge of a debt). Claim: "Every ERC-20 approval your wallet signs ends within seconds of its first use, in the wallet you already have."
**Alternatives:** Stub (collides with "test stub" across developer tooling), Lapse, Voidmark, Punch (collisions). A wider claim, "every token approval", fails on NFT `setApprovalForAll`, so it was narrowed to ERC-20.
**Consequences:** "Every" commits us to acknowledging each revoke and retrying failed callbacks (D-004). NFT operator approvals are on the cut list.
**Evidence:** Name search 2026-11-30: event gallery (236 builds) 0 hits; npm `quietus` unregistered; no coin; no web3 repo by that name.

## D-003 · Stack: Next.js app at root, Foundry contracts in `contracts/`, no backend · 2026-11-30 · accepted
**Context:** Everything the app shows is on-chain (approvals, reactions, revokes), and judges must be able to verify it in one click.
**Decision:** Next.js 16.4.6 (App Router) at the repo root, reading chains directly with viem 2.58.8. Contracts in `contracts/` with Foundry, Solidity 0.8.29, EVM `prague`, and the Omni `reactive-lib-omni`. Networks: Reactive Lasna (5318007) with Base Sepolia (84532), plus Unichain Sepolia (1301) at M2. Vercel for hosting.
**Alternatives:** An indexer or backend. Rejected: it adds a trusted layer between the judge and the chain, and nothing needs one.
**Consequences:** Every value on screen must name its chain and block. Public RPC rate limits matter, so they are checked from the deployed origin (CONTEXT traps).

## D-004 · Acknowledge every revoke and retry unacknowledged ones on Cron · 2026-11-30 · accepted
**Context:** Reactive does not retry failed callbacks, and the proxy posts no delivery result back to Lasna (the MCP trace in E-001 showed no `CallbackPosted`). A failed revoke would leave an approval standing and break "every".
**Decision:** `QuietusReactive` also subscribes to the wallet's own `Revoked(token, spender)` event. A revoke is done only when that event arrives. Spenders still armed and unacknowledged are re-requested on a Cron tick, which is unsubscribed while nothing is pending.
**Consequences:** Cron ticks cost REACT while pending, so the RC subscribes to Cron only while something is unacknowledged.

## D-005 · Repo private until submission; production on Vercel · 2026-11-30 · accepted
**Context:** The rules require a public, open-source repo "by the time you submit"; 236 other builds are in the same event.
**Decision:** `benedict-drio/quietus` stays private while building and is flipped public on 2026-12-05, before the form is submitted (M5 checklist). Production URL: https://quietus-tau.vercel.app (Vercel project `quietus`, GitHub-connected).
**Consequences:** Never link `quietus.vercel.app`: it is an unrelated app (a profile/progress page titled "Quietus", checked 2026-11-30), not ours.

## D-006 · Revokes link to their Lasna reaction through our own event · 2026-11-30 · accepted
**Context:** The page has to show which Lasna reaction ordered each revoke. The proxy posts nothing back to Lasna (D-004), and Lasna and Base Sepolia clocks differ by about 1 s (in E-001 the reaction block is timestamped a second before the pull).
**Decision:** `QuietusReactive` emits an event on every revoke request carrying wallet, token, spender, destination chain and the origin tx hash. The app reads it from Lasna RPC directly. Elapsed time is always measured on the destination chain's own clock (pull block → revoke block).
**Alternatives:** Reactscan's API. Rejected: a third-party dependency between the judge and the proof, with unchecked rate limits and CORS.

## D-007 · Design direction · 2026-11-30 · proposed (the user decides at the start of 2026-12-05)
**Context:** Round 1 (the paper register) was rejected. Round 2 produced three working mockups with the real spike loop (internal/design/explore/round2/: renders, mp4s, ROUND2.md).
**Proposal:** D3 "Ninety" as the world and first screen: ultramarine field, 100 tiles = 100% of the allowance on a tilted plane, numeral 100 → 90 → 0 at real speed; unlimited approvals are a plane running off the edge. D2's sequence diagram (every arrow a real tx) is redrawn in D3's palette as the proof section. D1 is dropped (a dark look already common in the event, and it needs a caption).
**Alternatives:** D3 alone; D2 alone (most credible to engineers, least memorable).

## D-008 · Design: a fresh world-first round 3 · 2026-12-02 · accepted · supersedes D-007
**Context:** The hackathon skill was updated (v2.13.1): directions are invented from the product's own world before references, blue or purple and a grotesque-plus-mono pairing each need a recorded reason, and the builder's taste profile asks for an exciting first draft with the product's object as the hero. D3 "Ninety" (round 2) started from references and used a grotesque display face with a mono and an ultramarine field with no domain reason.
**Decision:** The user chose a fresh round 3: three concepts from Quietus's world (the discharge of a debt; an approval as a signed authority), checked against the reference bar afterwards and chosen by screenshot. It runs in parallel with the M1 contracts.
**Alternatives:** D3 hybrid rebuilt to the new rules; D3 as built.

## D-009 · Design: "The Seal", with the "On the record" ledger as proof · 2026-12-02 · accepted · follows D-008
**Context:** Round 3 produced three world-first concepts (internal/design/explore/round3/). The user asked for the best, built "extremely better" than the mockups.
**Decision:** Concept A, "The Seal". World: the notary's desk, where an approval is a deed under a wax seal impressed with its terms. The seal cracks for the real second Lasna takes, then splits at the revoke block under "Quietus est". Concept C's "On the record" ledger, redrawn in A's palette, is the proof section: every step a linked tx. Palette: leather-green ground (the desk), parchment text, wax vermilion means "authority in force", gilt is used only for "discharged". Type: a legal serif (Libre Caslon) for text and display, blackletter only for the wordmark and "Quietus est", typewriter figures only for values and hashes; all OFL. Guards: gilt only at discharge, the wax lighting off under reduced motion and on low-power devices.
**Why not blue or a grotesque:** the palette comes from the domain's own materials (desk leather, sealing wax, gilt), and the type from legal documents (DESIGN-RULES §7).
**Consequences:** The mockup is a look reference, not a layout: the app is composed per width, reads live chain state, and must beat the bar references with names hidden.

## D-010 · Fonts and their licences · 2026-12-02 · accepted
**Decision:** Libre Caslon Display and Text (display and text), UnifrakturMaguntia (the wordmark and "Quietus est" only), and Courier Prime (values and hashes only), all from Google Fonts under the SIL Open Font License 1.1. The page loads them through next/font. The link-preview image renderer can't use next/font, so Libre Caslon Display and UnifrakturMaguntia are also committed as TTFs in `src/app/og-fonts/`, with their OFL texts beside them.
**Why:** a legal serif and a notarial blackletter come from the product's world (D-009), not the grotesque-plus-mono default.

## D-011 · Reading sections become parchment sheets on the leather desk · 2026-12-02 · accepted
**Context:** Every text pairing passes WCAG AAA on the green ground (body 13.2:1, secondary 8.4:1), but the leather grain sits behind all the text, and the page is about 16 phone screens of light-on-dark reading. The user asked whether the green fights legibility; the taste profile says "calm surfaces for reading; drama in the imagery".
**Decision:** The hero (the desk, the seal, "Quietus est") stays on the dark leather. The long proof sections (the record, how it works, the delegate's terms, arm your wallet) are drawn as parchment documents lying on the desk: dark ink on a light, flat paper surface, with the leather visible around them. Colour meanings carry over (gilt = discharged, crimson = refused, vermilion = authority in force), re-checked for contrast on parchment.
**Alternatives:** keep the green and calm it (no grain behind text); leave it as is.

## D-012 · "Your approvals": Blockscout finds candidates, the chain decides · 2026-12-02 · accepted
**Context:** Both cold judges scored the first screen 2/3 because a visitor can't do anything with their own wallet. Listing an address's standing approvals needs Approval logs across every token contract. The public RPCs refuse address-less getLogs ("Please specify an address") and cap ranges at 50,000 blocks.
**Decision:** Blockscout's public Etherscan-compatible logs API (base-sepolia and unichain-sepolia; CORS *, 10 requests a second) finds the candidate (token, spender) pairs from `Approval(owner = address)` logs. Each pair's current allowance, token symbol and decimals are then read from chain over RPC, so the index only suggests and every value shown is a chain read at a stated block. Results are cached per address. If the index is unreachable, the page says so rather than showing an empty list.
**Alternatives:** the armed check only (doesn't answer "what about my wallet"); scanning RPC logs per token contract (impossible without knowing the tokens).
