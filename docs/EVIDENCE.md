# Evidence
Every public claim, and the proof behind it. Proofs are append-only. Claims are re-checked against live state before anything is published.

## Claims
| # | Claim (verbatim) | Appears in | Proof | Status | Checked |
|---|---|---|---|---|---|
| C-1 | Every ERC-20 approval your wallet signs ends within seconds of its first use, in the wallet you already have. | site h1, (planned) repo description, README subtitle, form, video close | E-001 shows one loop on spike contracts. Needs the product contracts, ack + retry (D-004) and ≥20 measured loops | unverified | 2026-11-30 |

## Proofs
| # | Date | Claim | Proof | Commit |
|---|---|---|---|---|
| E-001 | 2026-11-30 | Spike (throwaway contracts, not the product): a Reactive callback is delivered to, executed in, and paid for by an EIP-7702-delegated EOA on Base Sepolia. Pull → revoke: 5 blocks, 1 s on Base Sepolia's clock; the second pull reverts | `docs/evidence/E-001/` (receipts + Reactive MCP trace) · [pull](https://sepolia.basescan.org/tx/0x566295e159557f74efb0547bf5a3687fddd76de09fb4f0c5c448995bb8c6bd97) · [reaction](https://lasna.reactscan.net/tx/0x78c7b87069135e694a57a8e77f01e1905087be9c3a664b086e5873bf24464a13) · [revoke](https://sepolia.basescan.org/tx/0x6f50a885f140c9f95b43cc32905e5dc829de3ead017fdba46506976cbe439d5a) | pre-repo spike |
| E-002 | 2026-11-30 | Production deploy serves the thesis as a server-rendered h1; first-screen audit has no FAIL lines (1 WARN: the headline runs 6 lines on a phone) | https://quietus-tau.vercel.app · `curl -s https://quietus-tau.vercel.app \| grep '<h1'` | 251ebc1 |

### E-001 output
~~~text
Delegation (7702, self-sponsored): 0x383a20ff77b31cf87fcde007174ede2496eb73b14ad8eccc955f4e3809d3f6c1  block 65670078  → owner code 0xef0100c9857b533201340d1f76077bb4e7383f96c27320
Approve (owner → spender, 100 SPK): 0x9479cc5e33eba9b365830175dad3acf63fb34cbd9b407c08644d4a4519cd7cfb  block 65670178
Pull (spender transferFrom 10 SPK):  0x566295e159557f74efb0547bf5a3687fddd76de09fb4f0c5c448995bb8c6bd97  block 65670206
Lasna reaction (react ok, 1 callback): 0x78c7b87069135e694a57a8e77f01e1905087be9c3a664b086e5873bf24464a13  block 9628332
Revoke callback (via proxy, status 1): 0x6f50a885f140c9f95b43cc32905e5dc829de3ead017fdba46506976cbe439d5a  block 65670211
Pull → revoke: 5 blocks, 1 s (block timestamps). Second pull: reverted, ERC20InsufficientAllowance.
~~~
n = 1. No number from this goes on a public surface until the product contracts reproduce it over ≥20 loops.
