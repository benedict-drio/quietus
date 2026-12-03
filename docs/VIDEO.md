# Quietus — the film

**Thesis (verbatim, on screen by 0:12 and as the last spoken line):** Every ERC-20 approval your wallet signs ends within seconds of its first use, in the wallet you already have.

**Length:** 2:40 target, hard cap 2:55 (the limit is under 3:00). Judged from the video (virtual event).

## The form: a deed, from sealing to discharge

The film isn't a page scrolling under subtitles, and it isn't borrowed from another product film. It's drawn from Quietus's own world, the notary's desk:

- **Chapters are the clauses of a deed.** Each opens on a parchment slip that slides onto the leather desk, with a section mark and a 3–5 word title in Libre Caslon ("§ 2 · A pull, in real time"). A small seal in the corner counts the clauses (I–VI).
- **Transitions are the seal itself.** A clause closes when a wax seal presses down over the frame, and the next opens as it lifts. It's the same lit wax as the app, so the film and the product are one object.
- **The stage** is the live site in a browser frame lying on the desk like a document, with the real URL `quietus-tau.vercel.app` in the address bar. The camera leans in (scale, never scroll) to the line that matters.
- **The colour carries meaning, as in the app:** vermilion = an approval in force, gilt = discharged, crimson = refused. Gilt appears in the film only when something is discharged.
- **The score** is a slow, low bed (a held string pad and a soft clock tick) on a fixed tempo, with cuts on the beat. At each discharge the tick stops for one beat and a single low stamp sounds. For the refusal the harmony drops to minor. It's synthesised (score.ts), so there's no licence to clear.
- **The voice** is calm and conversational (ElevenLabs v3), one caption line at a time in Libre Caslon, synced word by word.

## Beats

| # | Time | On screen | Narration (one caption line each) | Label |
|---|---|---|---|---|
| Hook | 0:00–0:09 | Leather desk. Two parchment slips land side by side. Left: "Wallet A, an app took 10 of 100." Below it, large vermilion **90.00 QTT still standing**. Right: "Wallet B, the same." Below it, large gilt **0.00**. Both values are read live from `/approvals.json`. | "You let an app take a hundred tokens, and it takes ten." / "On one wallet, ninety are still there for the taking. On the other, nothing." | live reads · Base Sepolia |
| Claim | 0:09–0:16 | The seal presses down and lifts on the thesis, set large, with "Quietus" in blackletter. | "Every ERC-20 approval your wallet signs ends within seconds of its first use, in the wallet you already have." | |
| § 1 · Check any wallet | 0:16–0:40 | The live page. The cursor clicks "Try an unarmed wallet" and the result opens (90.00 QTT to 0x57De…, granted at its block). The camera leans in. Then "Try the Quietus wallet": "Armed · 0 standing". | "Anyone can check a wallet." / "This one never armed Quietus. The approval is still standing, long after the swap it was for." / "This one did. Nothing is standing." | live · Blockscout index, allowances read from chain |
| § 2 · A pull, in real time | 0:40–1:15 | **One continuous take, nothing sped up.** Split stage: the harness terminal (`loop.py`) on the left, the live page on the right. The terminal approves 100, then the spender pulls 10. Within seconds the page's header turns over, the seal re-seals with the new terms, the crack runs for the real interval, and it splits. The ledger falls 100 → 90 → 0, and "Quietus est · N s" lands in gilt. | "Here's a real approval, and its first use, on Base Sepolia." / "Reactive Network sees the transfer, and orders the revoke." / "The wallet carries it out itself. The allowance is zero." | real time · real transactions |
| § 3 · And then, refused | 1:15–1:30 | The spender tries again. The terminal prints the second pull's receipt with status 0x0. The camera cuts to the explorer's "Fail" and a crimson **VOID** stamps over it. | "The spender tries again." / "The chain refuses it." | real transaction · reverted |
| § 4 · How it works | 1:30–1:55 | The real mechanism, drawn once as a deed with four seals, each lighting in turn: the wallet delegates (EIP-7702) → QuietusReactive on Lasna subscribes to its Approval and Transfer events → on an outflow it orders a callback → the wallet sets its own allowance to zero, and its Revoked event comes back as the acknowledgement. One line: "No bot. No key held for you." | "Your wallet delegates to a tiny contract that can only set its own allowances to zero." / "A reactive contract on Lasna watches its approvals and outflows, on any token." / "Without Reactive, you'd need a bot holding authority over your wallet. That's the risk this removes." | the real contracts |
| § 5 · When it fails | 1:55–2:12 | The page's failure-path ruler, camera on it: attempt 1 → delivery failed (the CallbackFailure log) → a Cron tick, attempt 2 → landed at +28 s. | "Reactive doesn't retry a failed callback, so Quietus waits for the wallet's own receipt." / "No receipt, and it orders the revoke again." | real transactions · a test token built to fail |
| § 6 · Measured | 2:12–2:30 | Large type, from `/ledger.json`: Base Sepolia, all loops revoked, median 1 s; Unichain Sepolia, all revoked, median 2 s. Then a terminal: `cast code` on the wallet prints `0xef0100…`, and `cast receipt … status` prints `0x0`. | "Every loop we ran ended the same way: within a second or two." / "Anyone can check it. No keys needed." | live data · testnet |
| Close | 2:30–2:42 | The seal presses down one last time. On it, the end card: **Quietus** in blackletter, the tagline "Approvals end at first use.", the live URL `quietus-tau.vercel.app`, and "Testnet · not audited". **No GitHub link anywhere** (the user's requirement). | "Testnet only, and not audited." / "Every ERC-20 approval your wallet signs ends within seconds of its first use, in the wallet you already have." | |

The numbers in the hook, § 2 and § 6 are read off the screen at capture time, never recited from this script.

## Capture plan (one script per shot, internal/film)

1. **Hook and § 6 values:** captured from `/approvals.json` and `/ledger.json` at shoot time, then set in the film's type.
2. **§ 1:** the deployed page at 1440×900, cursor clicks, camera lean-ins in composition (scale, not scroll).
3. **§ 2:** the critical shot. Start the page recording, then run `python3 -I contracts/script/loop.py 1 --second-pull` in a styled terminal. Record both until the page re-seals (the page polls every 5 s and replays at real speed). Keep the take continuous; do one throwaway take first. The reactive contract has 6.6 lREACT and each loop costs about 0.1, so retakes are affordable.
4. **§ 3:** the second pull's receipt from the same run, plus the explorer page for its hash.
5. **§ 4:** the diagram, composed in code from the real flow (no invented steps).
6. **§ 5:** the page's failure-path section, camera on the ruler.

## Never on screen

`.env`, private keys, the deployer address's key, any wallet-import screen, **the GitHub link or repo name**, browser bookmarks, notifications.

## Deliberately not in this video

The README, the team, the code walkthrough, the Arm steps (on the page), and the delegate's six terms (on the page).

## Before calling it done

- A contact sheet of 12 frames compared against the best reference film's sheet for quality: no two neighbouring tiles alike, no tile of small unreadable text.
- The claim on screen by 0:12; under 2:55; dead-air check (silencedetect).
- Captions exported as `.srt` and uploaded with the video.
- No frame shows a GitHub URL (grep the captions and inspect the end card).
- `/benchmark judge` on the rendered film.
