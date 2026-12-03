"use client";

// "Check any wallet's approvals": the first screen's primary interaction (D-012).
// Blockscout's index suggests (token, spender) pairs; every allowance shown is a chain read at a
// stated block. Nothing is stored and no wallet is connected.

import { useState } from "react";
import { getAddress } from "viem";
import { amount } from "@/lib/format";

type ChainKey = "base-sepolia" | "unichain-sepolia";
type Standing = {
  chain: ChainKey;
  token: { address: string; symbol: string; decimals: number };
  spender: string;
  allowance: string;
  unlimited: boolean;
  granted: { block: number; tx: string };
};
type View = {
  address: string;
  armed: Record<ChainKey, { delegated: boolean; delegate: string | null; quietus: boolean }>;
  chains: Record<ChainKey, { standing: Standing[]; ended: number; pairs: number; readBlock: number; source?: "index" | "known"; error?: string }>;
  readAt: string;
};
export type Preview = { address: string; label: string; summary: string; tone: "armed" | "open" | "unknown" };

const NAME: Record<ChainKey, string> = { "base-sepolia": "Base Sepolia", "unichain-sepolia": "Unichain Sepolia" };
const short = (raw: string) => {
  let a = raw;
  try {
    a = getAddress(raw);
  } catch {}
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
};
const group = (n: number) => new Intl.NumberFormat("en-US").format(n);
const SHOW = 6;

export function ApprovalsCheck({ previews, explorers }: { previews: Preview[]; explorers: Record<ChainKey, string> }) {
  const [value, setValue] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState("");

  async function check(raw: string) {
    const address = raw.trim();
    setValue(address);
    setState("loading");
    setError("");
    try {
      const res = await fetch(`/approvals.json?address=${encodeURIComponent(address)}`, { cache: "no-store" });
      const j = await res.json();
      if (!res.ok) throw new Error(res.status === 400 ? "That isn't an address: it should be 0x followed by 40 hex characters." : j.error ?? "The check failed.");
      setView(j);
      setState("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The check failed. Try again in a few seconds.");
      setState("error");
    }
  }

  const chains = view ? (Object.keys(view.chains) as ChainKey[]) : [];
  const standing = view ? chains.flatMap((c) => view.chains[c].standing) : [];
  const ended = view ? chains.reduce((n, c) => n + view.chains[c].ended, 0) : 0;
  const armedOn = view ? chains.filter((c) => view.armed[c].quietus) : [];
  const elsewhere = view ? chains.filter((c) => view.armed[c].delegated && !view.armed[c].quietus) : [];
  const failed = view ? chains.filter((c) => view.chains[c].error) : [];

  return (
    <div className="check" id="check">
      <form
        className="check-form"
        onSubmit={(e) => {
          e.preventDefault();
          void check(value);
        }}
      >
        <label htmlFor="check-address" className="check-label">
          Check any wallet&rsquo;s approvals
        </label>
        <div className="check-row">
          <input
            id="check-address"
            name="address"
            className="check-input typed"
            autoComplete="off"
            spellCheck={false}
            placeholder="0x… a wallet address"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            required
          />
          <button className="btn btn-primary" type="submit" disabled={state === "loading"}>
            {state === "loading" ? "Reading…" : "Check"}
          </button>
        </div>
      </form>

      <div className="check-examples" role="group" aria-label="Examples: the same approve 100, pull 10 loop on two wallets">
        {previews.map((p) => (
          <button key={p.address} type="button" className="example" data-tone={p.tone} onClick={() => void check(p.address)}>
            <span className="example-label">{p.label}</span>
            <span className="example-summary">{p.summary}</span>
            <span className="example-addr typed">{short(p.address)}</span>
          </button>
        ))}
      </div>

      <div className="check-out" aria-live="polite">
        {state === "loading" && <p className="check-wait">Reading Base Sepolia and Unichain Sepolia…</p>}
        {state === "error" && <p className="check-error">{error}</p>}
        {state === "done" && view && (
          <div className="result">
            <p className="result-head">
              <span className="typed">{short(view.address)}</span>{" "}
              {armedOn.length === chains.length ? (
                <>
                  <b className="word-armed">Armed</b> on {armedOn.map((c) => NAME[c]).join(" and ")} · {group(standing.length)} standing approval{standing.length === 1 ? "" : "s"}
                  {ended > 0 && <> · {group(ended)} ended</>}
                </>
              ) : armedOn.length > 0 ? (
                <>
                  <b className="word-armed">Armed</b> on {armedOn.map((c) => NAME[c]).join(" and ")} only · {group(standing.length)} standing
                </>
              ) : (
                <>
                  <b className="word-in-force">Not armed</b> · {group(standing.length)} standing approval{standing.length === 1 ? "" : "s"}
                  {ended > 0 && <> · {group(ended)} already at zero</>}
                </>
              )}
            </p>
            {elsewhere.length > 0 && (
              <p className="result-note">
                On {elsewhere.map((c) => NAME[c]).join(" and ")} it is delegated to a contract this page didn&rsquo;t deploy (
                <span className="typed">{short(view.armed[elsewhere[0]].delegate!)}</span>).
              </p>
            )}
            {standing.length > 0 && (
              <>
                <ul className="result-list">
                  {standing.slice(0, SHOW).map((s) => (
                    <li key={`${s.chain}${s.token.address}${s.spender}`}>
                      <span className="result-amt typed">
                        {s.unlimited ? "Unlimited" : amount(BigInt(s.allowance), s.token.decimals)} {s.token.symbol}
                      </span>
                      <span className="result-to">
                        to <span className="typed">{short(s.spender)}</span> · {NAME[s.chain]}
                      </span>
                      <a className="typed result-tx" href={`${explorers[s.chain]}/tx/${s.granted.tx}`} target="_blank" rel="noopener noreferrer">
                        granted #{group(s.granted.block)}
                        <span className="sr-only"> (opens the explorer)</span>
                      </a>
                    </li>
                  ))}
                </ul>
                {standing.length > SHOW && <p className="result-note">and {group(standing.length - SHOW)} more.</p>}
                {armedOn.length < chains.length && (
                  <p className="result-would">
                    Quietus would end each of these at its first use. <a href="#arm-title">Arm a wallet (one deploy) →</a>
                  </p>
                )}
              </>
            )}
            {standing.length === 0 && failed.length === 0 && armedOn.length < chains.length && (
              <p className="result-note">No standing approvals found. New ones stay open until you revoke them, unless the wallet is armed.</p>
            )}
            {failed.map((c) => (
              <p key={c} className="check-error">
                {NAME[c]} couldn&rsquo;t be read completely ({view.chains[c].error}), so this list may be missing approvals.
              </p>
            ))}
            <p className="result-source">
              {chains.every((c) => view.chains[c].source === "known")
                ? "This demo wallet's token and spender pairs, from the project's deployment record"
                : "Found via Blockscout\u2019s index"}{" "}
              · allowances read from chain at{" "}
              {chains.map((c, i) => (
                <span key={c}>
                  {i > 0 && ", "}
                  {NAME[c]} <span className="typed">#{group(view.chains[c].readBlock)}</span>
                </span>
              ))}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
