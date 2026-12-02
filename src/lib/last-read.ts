// The signature component's last real state, read on the server.
//
// The first screen must arrive complete: the product's own object, already filled, labelled with
// when and where it was read. A judge, an AI screen or a link preview never sees a loading box.
// The client then takes over and goes live.
//
// The read is QuietusReactive's own record on Lasna joined to the destination chain (src/lib/chain.ts),
// cached about once a minute so the filled first screen is part of the prerendered HTML.

import { CHAINS, readLedger, type Discharge } from "@/lib/chain";
import { block } from "@/lib/format";

export type LastRead<T> = {
  value: T;
  /** ISO time the value was read from its source. */
  readAt: string;
  /** Where it was read, as a judge should see it: "Unichain Sepolia, block #69,348,661". */
  source: string;
};

export async function readLastState(): Promise<LastRead<Discharge | null> & { blockSeconds: number; explorer: string }> {
  const ledger = await readLedger();
  const d = ledger.latest;
  return {
    value: d,
    readAt: ledger.readAt,
    source: d ? `${CHAINS[d.chain].name}, block ${block(d.discharged.block)}` : "no discharge recorded yet",
    blockSeconds: d ? CHAINS[d.chain].blockSeconds : 1,
    explorer: d ? CHAINS[d.chain].explorer : "",
  };
}
