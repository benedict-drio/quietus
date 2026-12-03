<p align="center">
  <img src="docs/readme/cover.jpg" alt="Quietus live page: the latest real discharge drawn as a broken wax seal stamped with the approval's terms, 'Quietus est · 3 s · 3 blocks after first use', the allowance at 0.00" width="100%">
</p>

# Quietus

### Every ERC-20 approval your wallet signs ends within seconds of its first use, in the wallet you already have.

**[Live page](https://quietus-tau.vercel.app)** · **[Demo video (2:20)](https://youtu.be/voKDJJx7Cf4)** ([captions](docs/film/quietus.srt)) · **[The data, as JSON](https://quietus-tau.vercel.app/ledger.json)** · **[Check a wallet](https://quietus-tau.vercel.app/approvals.json?address=0xDEDF02d0D1E36De456eb3ca0B0d91DeE6557B1Fc)** · **[Proof](#proof-nothing-here-is-a-mockup)** · **[Verify it yourself](#verify-without-trusting-this-readme)** · **[How it works](#how-it-works)** · **[Arm your wallet](#arm-your-wallet)** · **[Limits](#limits)**

Reactive Omni Buildathon · track **Set It and Forget It** · testnet: Reactive Lasna with Base Sepolia and Unichain Sepolia.

## The problem

Approvals outlive their purpose. You approve a router to swap once, and it can still pull that token next month, whatever has happened to it since. The fixes on offer all leave a gap:

- **Approving the exact amount** works until an app asks for unlimited, and an unlimited approval is never spent in full.
- **Revoking by hand** (revoke.cash and the like) closes the gap only when you remember, and each revoke is a transaction you sign.
- **Permit2 expiry** only covers apps that use Permit2, and your approval *to* Permit2 itself stays standing.
- **A revoke bot** needs a key with authority over your wallet, on a server you trust to stay up and stay honest. That's the very exposure you were trying to remove.

Quietus closes the approval itself, within seconds of its first use, from inside your own wallet. Nobody holds a key on your behalf; the only watcher is a contract on Reactive Network that can do nothing but ask your wallet to zero an allowance.

## Who it's for

- **Anyone who uses apps from a hot wallet.** Every swap, bridge or mint can leave an approval behind, often unlimited. If that spender contract is later upgraded, compromised or simply forgotten, the approval still works. Quietus ends each approval once it has done its job, with nothing to remember and no extra transaction to sign.
- **Agent wallets.** Software that approves and spends tokens unattended (trading agents, payment bots) leaves approvals behind with nobody watching. With Quietus, the cleanup is built into the wallet the agent already holds, and it needs no extra key.
- **Wallet teams adding EIP-7702 features.** The delegate is one small contract with one function, so a wallet could offer "end approvals after first use" as a setting instead of sending users to a revoke tool.

## Proof: nothing here is a mockup

Everything below is live on testnet. Click it.

**The page** reads every value from chain on each request: the latest discharge, every step's transaction, the measured times, the delegation and the reserves. Nothing is stored and there is no backend. [`/ledger.json`](https://quietus-tau.vercel.app/ledger.json) serves the same data.

**Measured, on testnet.** Each loop: the wallet approves 100 tokens, a spender pulls 10, and Quietus revokes the rest. Time is measured from the pull's block to the revoke's block, on that chain's own clock.

| Chain | Loops | Allowance ended at 0 | Pull → revoke, median | Worst | Evidence |
|---|---|---|---|---|---|
| Base Sepolia (200 ms blocks) | 21 | 21 / 21 | 6 blocks · 1 s | 9 blocks · 2 s | [E-005](docs/evidence/E-005-latency.md) |
| Unichain Sepolia (1 s blocks) | 11 | 11 / 11 | 2 blocks · 2 s | 3 blocks · 3 s | [E-007](docs/evidence/E-007-unichain.md) |

**One loop, every hop** ([E-005](docs/evidence/E-005-latency.md), row 20):

| Step | Chain | Transaction |
|---|---|---|
| 1. The wallet approves the spender for 100 QTT | Base Sepolia #66,393,640 | [0x0d7b…090e](https://base-sepolia.blockscout.com/tx/0x0d7bc55bd6494410e4a958ccbfc800646355753f59faedb5ddc86c682650090e) |
| 2. The spender pulls 10 QTT (the first use) | Base Sepolia #66,393,668 | [0x7e7a…cb32](https://base-sepolia.blockscout.com/tx/0x7e7ac87d88627016eca27210b7f0bd2a260fd0188fdda4cb5da232cf89d5cb32) |
| 3. QuietusReactive sees the Transfer and orders the revoke | Lasna #9,761,652 | [0x78d8…066b](https://lasna.reactscan.net/tx/0x78d88861f8450230b35812d27ed8184c8681dc70464080afee8cde9dfc05066b) |
| 4. The wallet sets the allowance to 0 itself (callback, 7 blocks / 1 s after the pull) | Base Sepolia #66,393,675 | [0x5654…ade8](https://base-sepolia.blockscout.com/tx/0x5654ab4124e7be16147156f768adff64847210d0e6acfad595adf0487c6aade8) |
| 5. QuietusReactive receives the wallet's `Revoked` acknowledgement | Lasna | [0x3b25…62b9](https://lasna.reactscan.net/tx/0x3b251ccb515690a6ceabeaf38edab0abc060bae3a8297ecc9ea561f36f4a62b9) |
| 6. The spender tries again: **reverted** | Base Sepolia | [0x7822…7c7f](https://base-sepolia.blockscout.com/tx/0x7822d05b18eb43451198636f9b1f36ea565ffdeed5e066d9c1294f61249b7c7f) |

**When a revoke fails, it is ordered again** ([E-006](docs/evidence/E-006-retry.md)). Reactive doesn't retry a failed callback by itself, so QuietusReactive counts a revoke as done only when the wallet's own `Revoked` event reaches Lasna. Until then, a Cron tick orders it again. To prove this on chain, one run used a test token built to refuse a zero allowance for 8 s after a pull. The first delivery failed at the callback proxy ([`CallbackFailure`](https://base-sepolia.blockscout.com/tx/0xff095cd45616ce5cbde03891ef33921b5acacdc5f79041c783e41b7709c64770?tab=logs)). Attempt 2 ([Lasna](https://lasna.reactscan.net/tx/0x420e9a8f3570408799bebefa0b04fbdbea24c0576ac5ad37936afa7514e58a9b)) landed the revoke 28 s after the pull ([revoke](https://base-sepolia.blockscout.com/tx/0x3cb67ecdf3893435ac861bf8b417ffb28f8df92515360968bb8bd889a9990293)), and Lasna recorded the acknowledgement.

**Tests:** 32 Foundry tests, including every guard on the delegate, duplicate and ERC-721-shaped logs, the retry and give-up paths, both chains, and an end-to-end loop through a real EIP-7702-delegated wallet. `forge lint --deny warnings` is clean ([E-004](docs/EVIDENCE.md)).

**CI:** GitHub Actions won't start jobs on this account (a billing lock: the runs end in 3 s with no steps), so the red ✗ on recent commits means the jobs never ran, not that a check failed. The same gate as [`ci.yml`](.github/workflows/ci.yml) runs locally on a fresh clone of the committed code with `npm run ci:local` ([`scripts/ci-local.sh`](scripts/ci-local.sh)): lint with zero warnings, typecheck, build, `forge fmt --check`, `forge lint --deny warnings`, `forge build`, `forge test`, and gitleaks over the full history.

Every transaction cited here also has a saved receipt in [`docs/evidence/`](docs/evidence/), in case a testnet explorer goes away.

### Verify without trusting this README

No wallet and no keys needed; any RPC client works. With [Foundry](https://getfoundry.sh)'s `cast`:

```bash
# 1. The protected wallet is an ordinary address with EIP-7702 delegate code:
#    0xef0100 followed by QuietusDelegate's address
cast code 0x00f231E4F01F782F3aeE42bba286952D9228139D --rpc-url https://sepolia.base.org

# 2. The spender's allowance after the loops: 0
cast call 0x27EC1F49c5caC95D97155F6e5B5Eb441b87a0fCB "allowance(address,address)(uint256)" \
  0x00f231E4F01F782F3aeE42bba286952D9228139D 0x57De59dB1Aca3d40620959F8A3C12C7544f9F3DA \
  --rpc-url https://sepolia.base.org

# 3. The spender's second pull reverted: 0x0
cast receipt 0x7822d05b18eb43451198636f9b1f36ea565ffdeed5e066d9c1294f61249b7c7f --json \
  --rpc-url https://sepolia.base.org | jq -r .status
```

Run the tests from a clean clone, with no keys and no network:

```bash
git clone --recurse-submodules https://github.com/benedict-drio/quietus && cd quietus/contracts
forge test      # 32 tests
```

## How it works

```mermaid
sequenceDiagram
    autonumber
    participant W as Your wallet (EIP-7702 → QuietusDelegate)
    participant T as Any ERC-20
    participant S as Spender
    participant R as QuietusReactive (Reactive Lasna)
    W->>T: approve(spender, 100)
    T-->>R: Approval(owner = wallet) · subscribed
    S->>T: transferFrom(wallet, spender, 10)
    T-->>R: Transfer(from = wallet) · subscribed
    R->>W: callback via the proxy: revoke(token, spender)
    W->>T: approve(spender, 0), from inside the wallet
    W-->>R: Revoked(token, spender) · subscribed = acknowledgement
    Note over R: unacknowledged? a Cron tick orders it again
```

1. **Your wallet delegates** (EIP-7702) to [`QuietusDelegate`](contracts/src/QuietusDelegate.sol). It's still the same address and the same key; it just gains one extra function.
2. **[`QuietusReactive`](contracts/src/QuietusReactive.sol) on Lasna subscribes** to your wallet's `Approval` and `Transfer` events on *any* token contract, on each chain ([lines 93–98](contracts/src/QuietusReactive.sol#L93-L98)).
3. **When a token leaves the wallet**, `react()` ([line 132](contracts/src/QuietusReactive.sol#L132)) orders a callback for every live approval of that token ([line 219](contracts/src/QuietusReactive.sol#L219)). It also emits `RevokeRequested` with the pull that caused it, so every revoke links back to its origin.
4. **The wallet sets the allowance to 0 itself** in [`revoke()`](contracts/src/QuietusDelegate.sol#L41-L54). That emits `Revoked`, which QuietusReactive also subscribes to, as the acknowledgement ([line 226](contracts/src/QuietusReactive.sol#L226)). Unacknowledged revokes are retried on Cron10 ([line 236](contracts/src/QuietusReactive.sol#L236)). The Cron subscription is held only while something is waiting.

### Why it needs Reactive

Take Reactive's subscription and callback away, and revoking needs a bot that watches every token for your wallet's outflows and holds authority to act on your wallet. Quietus removes exactly that party. The subscription does the watching, and the only thing that can call the wallet's revoke is the callback proxy, acting for this wallet's own reactive contract. Omni's ~1 s blocks with instant finality are what put the revoke within seconds of the pull: a median of 1 s on Base Sepolia.

### The delegate's terms

`QuietusDelegate` runs as your wallet, so its whole surface is on the record:

- **It declares no storage.** The proxy and the authorised reactive contract are immutables in its bytecode, so delegation can't collide with anything already stored at your address (tested).
- **It has one state-changing path:** `approve(spender, 0)` on a token, and nothing else.
- **It answers only to the callback proxy** (`onlyServiceProvider`), **and only for your own reactive contract** (`onlyCallbackSender`). Any other caller, or any other reactive contract, reverts (tested).
- **It refuses addresses without code**, so a revoke can never be "acknowledged" against a non-token (tested).
- **Your wallet can still receive** ETH, ERC-721 and ERC-1155 (tested).
- **Your key keeps full control.** Delegating to the zero address removes Quietus.

## Arm your wallet

Quietus isn't a service you sign up for. Each wallet gets its own QuietusReactive on Lasna and its own delegate on each chain, deployed with your keys. Testnet only.

1. **Get the code:** `git clone --recurse-submodules https://github.com/benedict-drio/quietus`. You need Foundry and Python 3.
2. **Fill in `.env`:** copy `.env.example` to `.env` and set `WALLET_PK` and `WALLET_ADDR` for the wallet to protect, `DEPLOYER_PK` for the key that pays for the deploys, and `SPENDER_ADDR` for any second address the demo loop can pull to. Fund the deployer with testnet ETH on Base Sepolia and Unichain Sepolia, and with lREACT on Lasna ([faucet](https://dev.reactive.network/reactive-mainnet)).
3. **Deploy:** `UNICHAIN=1 contracts/script/deploy.sh`. This:
   - deploys your QuietusReactive, funded with 2 lREACT
   - deploys a QuietusDelegate on each chain, bound to it
   - signs the EIP-7702 delegation from your wallet and checks its code
   - prepays 0.005 ETH of callback fees per chain

   It also deploys a test token for the demo loop. Every address is recorded in `contracts/deployments/testnet.json`.
4. **Try it:** `python3 -I contracts/script/loop.py 1 --second-pull` runs a full loop and records every hash.
5. **Disarm any time:** delegate the wallet to the zero address.

**Check any wallet first.** The page's first screen takes any address and lists its standing ERC-20 approvals on both chains, and says whether it's armed. [Blockscout's index](https://base-sepolia.blockscout.com) finds the candidates, and every allowance is read from chain at a stated block. An unarmed control wallet that went through the same approve-and-pull still has 90 QTT standing; the Quietus wallet has none ([E-009](docs/EVIDENCE.md)).

## The judging criteria

**Execution: "Does it run? We want to see the reactive transactions and the callbacks they trigger on-chain."** Yes: 35 loops across two chains, every reactive transaction and callback linked above and on the page, plus a retry and two reverted second pulls ([E-005](docs/evidence/E-005-latency.md), [E-006](docs/evidence/E-006-retry.md), [E-007](docs/evidence/E-007-unichain.md)).

**Integration: "Does the reactive contract do real work, or is it bolted on?"** The subscription is the product. It watches one wallet's approvals and outflows across every token contract on two chains, orders the revoke, and subscribes to the wallet's own acknowledgement so it can retry on Cron. Without it, a bot holding authority over your wallet comes back.

**Usefulness: "Does it solve a problem real users have?"** A standing approval lets its spender pull long after the purpose it was signed for. Quietus ends each one on its first use, in the wallet you already have, with no key handed to anyone.

**Craft: "Readable code, a working demo, and documentation someone else could follow."** Two small contracts with every guard tested, a live page that reads everything from chain, the steps to arm your own wallet, and the evidence for every number.

## Limits

- **Testnet only:** Reactive Lasna, Base Sepolia, Unichain Sepolia. Not audited.
- **ERC-20 only.** NFT operator approvals (`setApprovalForAll`) are not covered.
- **An approval ends the next time its token leaves the wallet,** whichever spender pulled. If you trade a token often, you re-approve before each swap.
- **Until the revoke lands, the approval stands.** That's typically a second or two, so a spender could pull again inside that window.
- **It runs while it's funded:** QuietusReactive pays for reactions in REACT, and the wallet's callback reserve pays for revokes on each chain. The page shows both.
- **Each wallet needs its own deploy;** there's no shared service.

## What's next

These are plans, not features. Nothing below is built yet.

1. **Arm in one step.** Replace the deploy script with a factory that deploys a wallet's QuietusReactive and delegates and funds them from a single signature on the page.
2. **Spenders you trust.** A short allow-list of spenders whose approvals are left standing, for tokens you trade constantly, so active traders don't re-approve before every swap.
3. **NFT operator approvals.** Extend the same loop to `setApprovalForAll`, ending an operator's approval when an ERC-721 or ERC-1155 leaves the wallet.
4. **Mainnet, after an audit.** The delegate runs as the user's wallet, so it gets an external audit before it goes anywhere near real funds. Then it ships on the chains Reactive mainnet serves.

## Repo

```text
contracts/       QuietusReactive (Lasna), QuietusDelegate (each chain), tests, deploy and loop scripts
src/             the page (Next.js): every value read from chain; /ledger.json, /heads.json, /approvals.json
docs/            evidence for every claim (docs/EVIDENCE.md), decisions, dependency notes
```

App: `npm ci && npm run dev`. Contracts: `cd contracts && forge test`.
