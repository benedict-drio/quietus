// The same ledger the page renders, as JSON, so anyone can read exactly what Quietus shows.
import { readLedger } from "@/lib/chain";

export async function GET() {
  const ledger = await readLedger();
  return new Response(
    JSON.stringify(ledger, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2),
    { headers: { "content-type": "application/json; charset=utf-8" } },
  );
}
