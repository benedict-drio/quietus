"use client";

// The page's pulse: polls /ledger.json (the same cached chain read the page renders) every few
// seconds while the tab is visible, shows each chain's head and how fresh the read is, and when a
// newer discharge appears, refreshes the server-rendered page so the seal re-seals and breaks again.

import { startTransition, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { block } from "@/lib/format";

type Heads = { lasna: number; "base-sepolia": number; "unichain-sepolia": number };
type Props = { heads: Heads; readAt: string; latestTx: string | null };

const POLL_MS = 5000;
/** Refresh attempts per new discharge: 24 × 5 s = two minutes. */
const MAX_REFRESHES = 24;
const STALE_S = 15;

function ago(s: number) {
  if (s < 60) return `${Math.max(0, Math.round(s))} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

export function LiveHeads({ heads: initialHeads, readAt: initialReadAt, latestTx }: Props) {
  const router = useRouter();
  const [heads, setHeads] = useState(initialHeads);
  const [readAt, setReadAt] = useState(initialReadAt);
  const [now, setNow] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [beat, setBeat] = useState(0);
  // `latest` is the discharge the server-rendered page shows; `wanted` is a newer one the ledger
  // reported. A refresh can come back with a cached page, so keep refreshing until they match.
  const latest = useRef(latestTx);
  const wanted = useRef<string | null>(null);
  const refreshes = useRef(0);
  const lastRead = useRef(initialReadAt);

  useEffect(() => {
    latest.current = latestTx;
  }, [latestTx]);

  useEffect(() => {
    let timer = 0;
    let alive = true;
    let ticks = 0;
    const poll = async () => {
      try {
        // The heads are read fresh (cached a few seconds at most); the heavy ledger only every
        // fourth tick, to notice a newer discharge.
        const res = await fetch("/heads.json", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const h = (await res.json()) as { heads: Heads; readAt: string };
        if (!alive) return;
        setFailed(false);
        setHeads(h.heads);
        if (h.readAt !== lastRead.current) {
          lastRead.current = h.readAt;
          setReadAt(h.readAt);
          setBeat((b) => b + 1);
        }
        // A newer discharge is known but the page still shows the old one: refresh again (every
        // tick, for at most two minutes), until the server's cached read catches up.
        if (wanted.current && wanted.current !== latest.current) {
          if (refreshes.current++ < MAX_REFRESHES) startTransition(() => router.refresh());
          return;
        }
        if (ticks++ % 4 !== 0) return;
        const lr = await fetch("/ledger.json", { cache: "no-store" });
        if (!lr.ok) return;
        const j = (await lr.json()) as { latest: { acknowledged: { tx: string } } | null };
        if (!alive) return;
        const tx = j.latest?.acknowledged.tx ?? null;
        if (tx && tx !== latest.current && tx !== wanted.current) {
          wanted.current = tx;
          refreshes.current = 1;
          startTransition(() => router.refresh());
        }
      } catch {
        if (alive) setFailed(true);
      }
    };
    const start = () => {
      window.clearInterval(timer);
      if (document.visibilityState !== "visible") return;
      void poll();
      timer = window.setInterval(poll, POLL_MS);
    };
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    start();
    document.addEventListener("visibilitychange", start);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.clearInterval(clock);
      document.removeEventListener("visibilitychange", start);
    };
  }, [router]);

  const age = now === null ? null : (now - new Date(readAt).getTime()) / 1000;
  const state = failed ? "unreachable" : age !== null && age > STALE_S ? "stale" : "live";
  // The prefix is its own span so narrow phones can drop it and keep the line to one row:
  // the server's "14:23:41 UTC" and the client's "56 s ago" must never change the line count.
  const prefix = state === "unreachable" ? "ledger unreachable, last read " : "read ";
  const when = age === null ? `${new Date(readAt).toISOString().slice(11, 19)} UTC` : ago(age);

  return (
    <div className="live" data-state={state}>
      <p className="live-status">
        <span className="live-dot" key={beat} aria-hidden="true" />
        <span className="live-word">{state === "live" ? "Live" : state === "stale" ? "Delayed" : "Offline"}</span>
        <span className="live-when">
          <span className="live-when-prefix">{prefix}</span>
          <time dateTime={readAt}>{when}</time>
        </span>
      </p>
      <dl className="live-heads">
        <div>
          <dt>Base Sepolia</dt>
          <dd className="typed">{block(heads["base-sepolia"])}</dd>
        </div>
        <div>
          <dt>Unichain Sepolia</dt>
          <dd className="typed">{block(heads["unichain-sepolia"])}</dd>
        </div>
        <div>
          <dt>Lasna</dt>
          <dd className="typed">{block(heads.lasna)}</dd>
        </div>
      </dl>
    </div>
  );
}
