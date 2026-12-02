// Is an address armed? Reads its code on each destination chain and reports any EIP-7702
// designator (0xef0100 + delegate). It names the delegate only when it is one this page deployed.
import { isAddress, getAddress } from "viem";
import { ADDRESSES, readArmed } from "@/lib/chain";

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("address")?.trim() ?? "";
  if (!isAddress(raw)) {
    return Response.json({ error: "That isn't an Ethereum address: it should be 0x followed by 40 hex characters." }, { status: 400 });
  }
  const address = getAddress(raw);
  try {
    const armed = await readArmed(address);
    const known = Object.fromEntries(
      Object.entries(armed).map(([chain, a]) => [
        chain,
        { ...a, knownQuietusDelegate: a.delegate ? a.delegate.toLowerCase() === ADDRESSES.delegate[chain as keyof typeof ADDRESSES.delegate].toLowerCase() : false },
      ]),
    );
    return Response.json({ address, chains: known, readAt: new Date().toISOString() }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ error: "The chains didn't answer. Try again in a few seconds." }, { status: 502 });
  }
}
