// Everything Quietus shows is read here, from chain. Nothing is invented and nothing is stored.
//
// A discharge is assembled from QuietusReactive's own events on Reactive Lasna, then joined to the
// destination chain's receipts and block times:
//   Armed (Lasna)            -> the approval, with the approve tx hash
//   RevokeRequested (Lasna)  -> the order, with the pull tx hash that caused it (one per attempt)
//   Discharged (Lasna)       -> the acknowledgement, with the revoke tx hash at the wallet
// Elapsed time is always measured on the destination chain's own clock (pull block -> revoke block).

import "server-only";
import { cacheLife } from "next/cache";
import {
  createPublicClient,
  http,
  fallback,
  parseAbiItem,
  parseAbi,
  decodeFunctionData,
  getAddress,
  type Address,
  type Hash,
  type PublicClient,
  type Log,
} from "viem";
import { baseSepolia, unichainSepolia, reactiveTestnet } from "viem/chains";
import deployments from "../../contracts/deployments/testnet.json";
import refusalsFile from "../../contracts/deployments/refusals.json";

export type ChainKey = "base-sepolia" | "unichain-sepolia";

export const CHAINS: Record<ChainKey, { id: number; name: string; explorer: string; blockSeconds: number }> = {
  "base-sepolia": { id: 84532, name: "Base Sepolia", explorer: "https://sepolia.basescan.org", blockSeconds: 0.2 },
  "unichain-sepolia": { id: 1301, name: "Unichain Sepolia", explorer: "https://sepolia.uniscan.xyz", blockSeconds: 1 },
};
export const LASNA = { id: 5318007, name: "Reactive Lasna", explorer: "https://lasna.reactscan.net" };

const KEY_BY_ID: Record<number, ChainKey> = { 84532: "base-sepolia", 1301: "unichain-sepolia" };

const D = deployments as Record<string, string>;
export const ADDRESSES = {
  wallet: D.wallet as Address,
  reactive: D.reactive as Address,
  delegate: {
    "base-sepolia": D.baseSepoliaDelegate as Address,
    "unichain-sepolia": D.unichainSepoliaDelegate as Address,
  } satisfies Record<ChainKey, Address>,
  callbackProxy: {
    "base-sepolia": D.baseSepoliaCallbackProxy as Address,
    "unichain-sepolia": D.unichainSepoliaCallbackProxy as Address,
  } satisfies Record<ChainKey, Address>,
};
const REACTIVE_DEPLOY_BLOCK = BigInt(D.reactiveDeployBlock);
const LASNA_LOG_RANGE = 30_000n; // Lasna caps eth_getLogs at 30,000 blocks per request.

const transport = (url: string) => http(url, { batch: { batchSize: 50 }, retryCount: 3, timeout: 15_000 });
const lasna = createPublicClient({ chain: reactiveTestnet, transport: transport("https://lasna-rpc.rnk.dev/") });
// Public RPCs rate-limit (sepolia.base.org allows 25 requests a second, counting each call in a
// batch), so each chain falls back to a second public endpoint.
const dest: Record<ChainKey, PublicClient> = {
  "base-sepolia": createPublicClient({
    chain: baseSepolia,
    transport: fallback([transport("https://base-sepolia-rpc.publicnode.com"), transport("https://sepolia.base.org")]),
  }),
  "unichain-sepolia": createPublicClient({
    chain: unichainSepolia,
    transport: fallback([transport("https://unichain-sepolia-rpc.publicnode.com"), transport("https://sepolia.unichain.org")]),
  }),
} as Record<ChainKey, PublicClient>;

// A load-balanced public node can answer "no such receipt" for a mined transaction it hasn't
// indexed yet. That isn't a transport error, so fallback() never tries the other endpoint; ask each
// endpoint in turn instead.
const RPCS: Record<ChainKey, string[]> = {
  "base-sepolia": ["https://base-sepolia-rpc.publicnode.com", "https://sepolia.base.org"],
  "unichain-sepolia": ["https://unichain-sepolia-rpc.publicnode.com", "https://sepolia.unichain.org"],
};
const each: Record<ChainKey, PublicClient[]> = {
  "base-sepolia": RPCS["base-sepolia"].map((u) => createPublicClient({ chain: baseSepolia, transport: transport(u) }) as PublicClient),
  "unichain-sepolia": RPCS["unichain-sepolia"].map((u) => createPublicClient({ chain: unichainSepolia, transport: transport(u) }) as PublicClient),
};
async function firstAnswer<T>(chain: ChainKey, read: (c: PublicClient) => Promise<T>): Promise<T> {
  let last: unknown;
  for (const c of each[chain]) {
    try {
      return await read(c);
    } catch (e) {
      last = e;
    }
  }
  throw last;
}
const receiptOf = (chain: ChainKey, hash: Hash) => firstAnswer(chain, (c) => c.getTransactionReceipt({ hash }));

/** Run `fn` over `items` a few at a time, so one page view never floods an RPC. */
async function settleInGroups<T, R>(items: T[], size: number, fn: (t: T) => Promise<R>) {
  const out: PromiseSettledResult<R>[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.allSettled(items.slice(i, i + size).map(fn))));
  return out;
}

const ARMED = parseAbiItem(
  "event Armed(uint256 indexed chainId, address indexed token, address indexed spender, uint256 value, uint256 originTxHash)",
);
const REQUESTED = parseAbiItem(
  "event RevokeRequested(uint256 indexed chainId, address indexed token, address indexed spender, address wallet, uint256 originTxHash, uint8 attempt)",
);
const DISCHARGED = parseAbiItem(
  "event Discharged(uint256 indexed chainId, address indexed token, address indexed spender, uint256 revokeTxHash)",
);
const ERC20 = [
  parseAbiItem("function symbol() view returns (string)"),
  parseAbiItem("function decimals() view returns (uint8)"),
] as const;
const PROXY = [parseAbiItem("function reserves(address) view returns (uint256)")] as const;
// Emitted by the destination callback proxy when a delivered callback reverts in the target.
const CALLBACK_FAILURE = parseAbiItem("event CallbackFailure(address indexed target_, bytes payload_)");
const TRANSFER_FROM = parseAbi(["function transferFrom(address from, address to, uint256 value) returns (bool)"]);
const SYSTEM = [parseAbiItem("function debt(address) view returns (uint256)")] as const;

// ------------------------------------------------------------------ types (the data contract)

/** One transaction on one chain, as a judge can verify it. */
export type Step = {
  chain: ChainKey | "lasna";
  block: number;
  /** Unix seconds, from the block. */
  time: number;
  tx: Hash;
};

export type Token = { address: Address; symbol: string; decimals: number };

export type Discharge = {
  chain: ChainKey;
  token: Token;
  spender: Address;
  /** The approval: amount granted, in base units. */
  granted: Step & { amount: bigint };
  /** The first use: the pull that ended the approval, in base units. */
  firstUse: Step & { amount: bigint };
  /** Every order Lasna sent for this outflow (attempt 1, then any Cron retries). */
  ordered: (Step & { attempt: number })[];
  /** Deliveries that reverted in the wallet (the proxy's CallbackFailure), read only when there was a retry. */
  failed: Step[];
  /** The revoke, executed inside the wallet. */
  discharged: Step;
  /** QuietusReactive's acknowledgement on Lasna. */
  acknowledged: Step;
  /** Pull block -> revoke block on the destination chain. */
  blocks: number;
  seconds: number;
};

export type Refusal = Step & {
  status: "reverted";
  /** Decoded from the reverted transferFrom: who tried, on which token, for how much (base units). */
  token: Token | null;
  spender: Address | null;
  amount: bigint | null;
  /** The discharge of the same token and spender that preceded it, if one was read in detail. */
  after: (Step & { firstUseTx: Hash }) | null;
};

export type Ledger = {
  wallet: Address;
  reactive: Address;
  /** Most recent discharge (the signature component's object). */
  latest: Discharge | null;
  /** Most recent discharge that needed a retry, if any. */
  retried: Discharge | null;
  refusals: Refusal[];
  stats: {
    discharged: number;
    perChain: Record<
      ChainKey,
      {
        count: number;
        medianSeconds: number | null;
        maxSeconds: number | null;
        medianBlocks: number | null;
        /** Pull -> revoke seconds of each clean loop read in detail, oldest first. */
        samples: number[];
      }
    >;
  };
  status: {
    delegated: Record<ChainKey, boolean>;
    /** Prepaid callback reserve at each chain's proxy, in wei. */
    reserve: Record<ChainKey, bigint>;
    reactiveBalance: bigint;
    reactiveDebt: bigint;
  };
  heads: { lasna: number } & Record<ChainKey, number>;
  /** ISO time this ledger was read. */
  readAt: string;
};

// ------------------------------------------------------------------ reads

async function lasnaLogs<E extends typeof ARMED | typeof REQUESTED | typeof DISCHARGED>(event: E, head: bigint) {
  const ranges: [bigint, bigint][] = [];
  for (let from = REACTIVE_DEPLOY_BLOCK; from <= head; from += LASNA_LOG_RANGE) {
    const to = from + LASNA_LOG_RANGE - 1n;
    ranges.push([from, to > head ? head : to]);
  }
  const chunks = await Promise.all(
    ranges.map(([fromBlock, toBlock]) => lasna.getLogs({ address: ADDRESSES.reactive, event, fromBlock, toBlock })),
  );
  return chunks.flat();
}

const toHash = (v: bigint) => `0x${v.toString(16).padStart(64, "0")}` as Hash;
const keyOf = (chainId: bigint, token: Address, spender: Address) =>
  `${chainId}:${token.toLowerCase()}:${spender.toLowerCase()}`;
const ord = (l: Log) => [Number(l.blockNumber), Number(l.logIndex)] as const;
const before = (a: Log, b: Log) => {
  const [ab, ai] = ord(a);
  const [bb, bi] = ord(b);
  return ab < bb || (ab === bb && ai <= bi);
};

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** How many of the most recent discharges get full detail (receipts and block times). */
const DETAIL_LIMIT = 60;

export async function readLedger(): Promise<Ledger> {
  "use cache";
  cacheLife("minutes");

  const [lasnaHead, baseHead, uniHead] = await Promise.all([
    lasna.getBlockNumber(),
    dest["base-sepolia"].getBlockNumber(),
    dest["unichain-sepolia"].getBlockNumber(),
  ]);

  const [armed, requested, discharged] = await Promise.all([
    lasnaLogs(ARMED, lasnaHead),
    lasnaLogs(REQUESTED, lasnaHead),
    lasnaLogs(DISCHARGED, lasnaHead),
  ]);

  // Match each acknowledgement to its orders (since the previous acknowledgement of the same
  // approval) and to the approval that armed it.
  type Raw = {
    chain: ChainKey;
    token: Address;
    spender: Address;
    armed: (typeof armed)[number] | undefined;
    orders: typeof requested;
    ack: (typeof discharged)[number];
  };
  const raws: Raw[] = [];
  const lastAck = new Map<string, (typeof discharged)[number]>();
  for (const ack of discharged) {
    const { chainId, token, spender } = ack.args;
    if (chainId === undefined || !token || !spender) continue;
    const chain = KEY_BY_ID[Number(chainId)];
    if (!chain) continue;
    const k = keyOf(chainId, token, spender);
    const prev = lastAck.get(k);
    const orders = requested.filter(
      (r) =>
        keyOf(r.args.chainId!, r.args.token!, r.args.spender!) === k && before(r, ack) && (!prev || !before(r, prev)),
    );
    if (!orders.length) continue;
    const arming = armed
      .filter((a) => keyOf(a.args.chainId!, a.args.token!, a.args.spender!) === k && before(a, orders[0]))
      .at(-1);
    raws.push({ chain, token, spender, armed: arming, orders, ack });
    lastAck.set(k, ack);
  }

  const detailed = raws.slice(-DETAIL_LIMIT);

  // Destination receipts and block times, batched per chain.
  const lasnaTimes = new Map<bigint, number>();
  const lasnaTime = async (n: bigint) => {
    if (!lasnaTimes.has(n)) lasnaTimes.set(n, Number((await lasna.getBlock({ blockNumber: n })).timestamp));
    return lasnaTimes.get(n)!;
  };
  const destTimes = new Map<string, number>();
  const destTime = async (chain: ChainKey, n: bigint) => {
    const k = `${chain}:${n}`;
    if (!destTimes.has(k)) destTimes.set(k, Number((await dest[chain].getBlock({ blockNumber: n })).timestamp));
    return destTimes.get(k)!;
  };
  const tokens = new Map<string, Token>();
  const tokenOf = async (chain: ChainKey, address: Address): Promise<Token> => {
    const k = `${chain}:${address.toLowerCase()}`;
    if (!tokens.has(k)) {
      const [symbol, decimals] = await Promise.all([
        dest[chain].readContract({ address, abi: ERC20, functionName: "symbol" }),
        dest[chain].readContract({ address, abi: ERC20, functionName: "decimals" }),
      ]);
      tokens.set(k, { address, symbol, decimals });
    }
    return tokens.get(k)!;
  };

  const results = await settleInGroups(
    detailed,
    4,
    async (r): Promise<Discharge> => {
      const c = dest[r.chain];
      const pullHash = toHash(r.orders[0].args.originTxHash!);
      const revokeHash = toHash(r.ack.args.revokeTxHash!);
      const approveHash = r.armed ? toHash(r.armed.args.originTxHash!) : null;
      const [pull, revoke, approve, token] = await Promise.all([
        receiptOf(r.chain, pullHash),
        receiptOf(r.chain, revokeHash),
        approveHash ? receiptOf(r.chain, approveHash) : Promise.resolve(null),
        tokenOf(r.chain, r.token),
      ]);
      const pulled = pull.logs.find(
        (l) =>
          l.address.toLowerCase() === r.token.toLowerCase() &&
          l.topics[0] === "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef" &&
          l.topics[1]?.toLowerCase().endsWith(ADDRESSES.wallet.slice(2).toLowerCase()),
      );
      const failures =
        r.orders.length > 1
          ? await c.getLogs({
              address: ADDRESSES.callbackProxy[r.chain],
              event: CALLBACK_FAILURE,
              args: { target_: ADDRESSES.wallet },
              fromBlock: pull.blockNumber,
              toBlock: revoke.blockNumber,
            })
          : [];
      const failTimes = await Promise.all(failures.map((l) => destTime(r.chain, l.blockNumber)));
      const [pullTime, revokeTime, approveTime, ackTime, ...orderTimes] = await Promise.all([
        destTime(r.chain, pull.blockNumber),
        destTime(r.chain, revoke.blockNumber),
        approve ? destTime(r.chain, approve.blockNumber) : Promise.resolve(0),
        lasnaTime(r.ack.blockNumber!),
        ...r.orders.map((o) => lasnaTime(o.blockNumber!)),
      ]);
      return {
        chain: r.chain,
        token,
        spender: r.spender,
        granted: {
          chain: r.chain,
          block: approve ? Number(approve.blockNumber) : 0,
          time: approveTime,
          tx: approveHash ?? ("0x" as Hash),
          amount: r.armed?.args.value ?? 0n,
        },
        firstUse: {
          chain: r.chain,
          block: Number(pull.blockNumber),
          time: pullTime,
          tx: pullHash,
          amount: pulled ? BigInt(pulled.data) : 0n,
        },
        ordered: r.orders.map((o, i) => ({
          chain: "lasna" as const,
          block: Number(o.blockNumber),
          time: orderTimes[i],
          tx: o.transactionHash!,
          attempt: o.args.attempt ?? i + 1,
        })),
        failed: failures.map((l, i) => ({ chain: r.chain, block: Number(l.blockNumber), time: failTimes[i], tx: l.transactionHash })),
        discharged: { chain: r.chain, block: Number(revoke.blockNumber), time: revokeTime, tx: revokeHash },
        acknowledged: { chain: "lasna", block: Number(r.ack.blockNumber), time: ackTime, tx: r.ack.transactionHash! },
        blocks: Number(revoke.blockNumber - pull.blockNumber),
        seconds: revokeTime - pullTime,
      };
    },
  );
  results.forEach((r, i) => {
    if (r.status === "rejected") console.error("quietus: discharge detail unreadable", detailed[i].ack.transactionHash, String(r.reason).slice(0, 300));
  });
  const discharges = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));

  // Refusals: reverted txs emit no logs, so the harness records their hashes; we re-read each receipt
  // and decode the transferFrom it carried, then pair it with the discharge it came after.
  const refusals = (
    await Promise.allSettled(
      (refusalsFile.refusals as { chain: ChainKey; tx: Hash }[]).map(async ({ chain, tx }): Promise<Refusal | null> => {
        const [r, t] = await Promise.all([
          receiptOf(chain, tx),
          firstAnswer(chain, (c) => c.getTransaction({ hash: tx })),
        ]);
        if (r.status !== "reverted") return null;
        let amount: bigint | null = null;
        try {
          const call = decodeFunctionData({ abi: TRANSFER_FROM, data: t.input });
          if (call.args[0].toLowerCase() === ADDRESSES.wallet.toLowerCase()) amount = call.args[2];
        } catch {
          // Not a transferFrom: shown without an amount.
        }
        const token = t.to ? await tokenOf(chain, t.to).catch(() => null) : null;
        const block = Number(r.blockNumber);
        const prior = discharges
          .filter(
            (d) =>
              d.chain === chain &&
              d.token.address.toLowerCase() === t.to?.toLowerCase() &&
              d.spender.toLowerCase() === t.from.toLowerCase() &&
              d.discharged.block <= block,
          )
          .at(-1);
        return {
          chain,
          tx,
          block,
          time: await destTime(chain, r.blockNumber),
          status: "reverted",
          token,
          spender: getAddress(t.from),
          amount,
          after: prior ? { ...prior.discharged, firstUseTx: prior.firstUse.tx } : null,
        };
      }),
    )
  )
    .flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : []))
    .sort((a, b) => a.time - b.time);

  const [baseCode, uniCode, baseReserve, uniReserve, reactiveBalance, reactiveDebt] = await Promise.all([
    dest["base-sepolia"].getCode({ address: ADDRESSES.wallet }),
    dest["unichain-sepolia"].getCode({ address: ADDRESSES.wallet }),
    dest["base-sepolia"].readContract({ address: ADDRESSES.callbackProxy["base-sepolia"], abi: PROXY, functionName: "reserves", args: [ADDRESSES.wallet] }),
    dest["unichain-sepolia"].readContract({ address: ADDRESSES.callbackProxy["unichain-sepolia"], abi: PROXY, functionName: "reserves", args: [ADDRESSES.wallet] }),
    lasna.getBalance({ address: ADDRESSES.reactive }),
    lasna.readContract({ address: "0x8888888888888888888888888888888888888888", abi: SYSTEM, functionName: "debt", args: [ADDRESSES.reactive] }),
  ]);
  const designator = (chain: ChainKey) => `0xef0100${ADDRESSES.delegate[chain].slice(2).toLowerCase()}`;

  const perChain = Object.fromEntries(
    (Object.keys(CHAINS) as ChainKey[]).map((chain) => {
      // Timing stats count clean loops only; a retried revoke is shown on its own.
      const xs = discharges.filter((d) => d.chain === chain && d.ordered.length === 1);
      return [
        chain,
        {
          count: raws.filter((r) => r.chain === chain).length,
          medianSeconds: median(xs.map((d) => d.seconds)),
          maxSeconds: xs.length ? Math.max(...xs.map((d) => d.seconds)) : null,
          medianBlocks: median(xs.map((d) => d.blocks)),
          samples: xs.map((d) => d.seconds),
        },
      ];
    }),
  ) as Ledger["stats"]["perChain"];

  return {
    wallet: ADDRESSES.wallet,
    reactive: ADDRESSES.reactive,
    latest: discharges.filter((d) => d.ordered.length === 1).at(-1) ?? discharges.at(-1) ?? null,
    retried: discharges.filter((d) => d.ordered.length > 1).at(-1) ?? null,
    refusals,
    stats: { discharged: raws.length, perChain },
    status: {
      delegated: { "base-sepolia": baseCode === designator("base-sepolia"), "unichain-sepolia": uniCode === designator("unichain-sepolia") },
      reserve: { "base-sepolia": baseReserve, "unichain-sepolia": uniReserve },
      reactiveBalance,
      reactiveDebt,
    },
    heads: { lasna: Number(lasnaHead), "base-sepolia": Number(baseHead), "unichain-sepolia": Number(uniHead) },
    readAt: new Date().toISOString(),
  };
}

export const txUrl = (s: Pick<Step, "chain" | "tx">) =>
  `${s.chain === "lasna" ? LASNA.explorer : CHAINS[s.chain].explorer}/tx/${s.tx}`;
export const addressUrl = (chain: ChainKey | "lasna", a: Address) =>
  `${chain === "lasna" ? LASNA.explorer : CHAINS[chain].explorer}/address/${a}`;

/**
 * The three chain heads, read fresh: a light read (three calls) that the live indicator polls, so
 * "Live" never shows a head older than about ten seconds while the heavy ledger stays cached.
 */
export async function readHeads(): Promise<{ heads: Ledger["heads"]; readAt: string }> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 5, expire: 60 });
  const [l, b, u] = await Promise.all([
    lasna.getBlockNumber(),
    firstAnswer("base-sepolia", (c) => c.getBlockNumber()),
    firstAnswer("unichain-sepolia", (c) => c.getBlockNumber()),
  ]);
  return {
    heads: { lasna: Number(l), "base-sepolia": Number(b), "unichain-sepolia": Number(u) },
    readAt: new Date().toISOString(),
  };
}

/** What EIP-7702 delegation, if any, an address carries on each destination chain. */
export async function readArmed(address: Address) {
  const chains = Object.keys(CHAINS) as ChainKey[];
  const codes = await Promise.all(chains.map((c) => firstAnswer(c, (cl) => cl.getCode({ address }))));
  return Object.fromEntries(
    chains.map((c, i) => {
      const code = (codes[i] ?? "0x").toLowerCase();
      const delegate = code.startsWith("0xef0100") && code.length === 48 ? (`0x${code.slice(8)}` as Address) : null;
      return [c, { delegated: delegate !== null, delegate, hasOtherCode: !delegate && code !== "0x" }];
    }),
  ) as Record<ChainKey, { delegated: boolean; delegate: Address | null; hasOtherCode: boolean }>;
}
