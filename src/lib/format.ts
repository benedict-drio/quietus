// Formatting at render only. Amounts arrive as bigint base units and stay bigint until here.
// Every formatter is deterministic (fixed locale, UTC), so server and client render the same text.

import { formatUnits, maxUint256 } from "viem";

type ChainKey = "base-sepolia" | "unichain-sepolia";

export const CHAIN_NAME: Record<ChainKey | "lasna", string> = {
  "base-sepolia": "Base Sepolia",
  "unichain-sepolia": "Unichain Sepolia",
  lasna: "Lasna",
};

const int = new Intl.NumberFormat("en-US");
export const num = (n: number) => int.format(n);
export const block = (n: number) => `#${int.format(n)}`;

export const isUnlimited = (v: bigint) => v >= maxUint256 / 2n;

/** "100.00", "1,250.50": two decimals, grouped, never through a float. */
export function amount(v: bigint, decimals: number, places = 2): string {
  if (isUnlimited(v)) return "Unlimited";
  const [i, f = ""] = formatUnits(v, decimals).split(".");
  const grouped = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (places === 0) return grouped;
  return `${grouped}.${(f + "0".repeat(places)).slice(0, places)}`;
}

/** An amount too small for two decimals reads as base units, so it never shows as "0.00". */
export function amountExact(v: bigint, decimals: number): string {
  const shown = amount(v, decimals);
  if (v > 0n && /^0\.0+$/.test(shown)) return `${int.format(Number(v))} base unit${v === 1n ? "" : "s"}`;
  return shown;
}

const ONES = ["", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN", "ELEVEN", "TWELVE",
  "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN", "EIGHTEEN", "NINETEEN"];
const TENS = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"];
const SCALES = ["", "THOUSAND", "MILLION", "BILLION", "TRILLION"];

function under1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} HUNDRED`);
  if (r >= 20) parts.push(TENS[Math.floor(r / 10)] + (r % 10 ? `-${ONES[r % 10]}` : ""));
  else if (r) parts.push(ONES[r]);
  return parts.join(" ");
}

/** The amount as a deed writes it ("ONE HUNDRED"), or figures when words would mislead. */
export function amountWords(v: bigint, decimals: number): string {
  if (isUnlimited(v)) return "UNLIMITED";
  const unit = 10n ** BigInt(decimals);
  if (v % unit !== 0n || v / unit >= 10n ** 15n) return amount(v, decimals);
  let n = Number(v / unit);
  if (n === 0) return "NIL";
  const groups: string[] = [];
  for (let s = 0; n > 0; s++, n = Math.floor(n / 1000)) {
    const g = n % 1000;
    if (g) groups.unshift(`${under1000(g)}${SCALES[s] ? ` ${SCALES[s]}` : ""}`);
  }
  return groups.join(" ");
}

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
export const shortHash = (h: string) => `${h.slice(0, 6)}…${h.slice(-4)}`;

const timeFmt = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "UTC",
});
const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Unix seconds -> "08:24:42 UTC". */
export const utc = (unix: number) => `${timeFmt.format(new Date(unix * 1000))} UTC`;
/** Unix seconds -> "2 Dec 2026". */
export const utcDate = (unix: number) => dateFmt.format(new Date(unix * 1000));
export const isoOf = (unix: number) => new Date(unix * 1000).toISOString();

/** ISO -> "09:00:37 UTC, 2 Dec 2026". */
export function readAtLabel(iso: string) {
  const s = Math.floor(new Date(iso).getTime() / 1000);
  return `${utc(s)}, ${utcDate(s)}`;
}

/** Native coin, e.g. 0.004985 ETH: four significant decimals, never through a float. */
export function coin(wei: bigint, symbol: string, places = 4) {
  return `${amount(wei, 18, places)} ${symbol}`;
}

export function seconds(n: number) {
  return n === 0 ? "under 1 s" : `${num(n)} s`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
