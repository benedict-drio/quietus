// An address's standing ERC-20 approvals on each chain (D-012): candidates from Blockscout's
// index, every allowance read from chain.
import { isAddress, getAddress } from "viem";
import { readApprovals } from "@/lib/chain";

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("address") ?? "";
  if (!isAddress(raw)) {
    return Response.json({ error: "Give an address: /approvals.json?address=0x…" }, { status: 400, headers: { "cache-control": "no-store" } });
  }
  const view = await readApprovals(getAddress(raw));
  return new Response(JSON.stringify(view, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2), {
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}
