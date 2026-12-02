// The chain heads, read fresh (cached for at most a few seconds), for the page's live indicator.
import { readHeads } from "@/lib/chain";

export async function GET() {
  const h = await readHeads();
  return Response.json(h, { headers: { "cache-control": "public, max-age=0, s-maxage=5, stale-while-revalidate=10" } });
}
