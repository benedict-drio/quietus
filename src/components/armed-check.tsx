"use client";

// Paste an address, read its code on both destination chains, and say plainly whether it is armed.
// No wallet connection: it reads public chain state only.

import { useState } from "react";

type ChainResult = { delegated: boolean; delegate: string | null; hasOtherCode: boolean; knownQuietusDelegate: boolean };
type Result = { address: string; chains: Record<string, ChainResult>; readAt: string };
const NAMES: Record<string, string> = { "base-sepolia": "Base Sepolia", "unichain-sepolia": "Unichain Sepolia" };
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function ArmedCheck({ example }: { example: string }) {
  const [value, setValue] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");

  async function check(address: string) {
    setState("loading");
    setError("");
    try {
      const res = await fetch(`/armed.json?address=${encodeURIComponent(address)}`, { cache: "no-store" });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "The check failed.");
      setResult(j);
      setState("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The check failed.");
      setState("error");
    }
  }

  return (
    <div className="armed">
      <form
        className="armed-form"
        onSubmit={(e) => {
          e.preventDefault();
          void check(value);
        }}
      >
        <label htmlFor="armed-address" className="label">
          Is a wallet armed? Read its code on both chains
        </label>
        <div className="armed-row">
          <input
            id="armed-address"
            name="address"
            className="armed-input typed"
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="0x…"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            required
          />
          <button className="btn" type="submit" disabled={state === "loading"}>
            {state === "loading" ? "Reading both chains…" : "Check this address"}
          </button>
        </div>
        <button
          type="button"
          className="armed-example"
          onClick={() => {
            setValue(example);
            void check(example);
          }}
        >
          Try the demo wallet, <span className="typed">{short(example)}</span>
        </button>
      </form>
      <div aria-live="polite" className="armed-out">
        {state === "error" && <p className="armed-error">{error}</p>}
        {state === "done" && result && (
          <>
            <ul className="armed-list">
              {Object.entries(result.chains).map(([chain, r]) => (
                <li key={chain} data-armed={r.delegated && r.knownQuietusDelegate ? "yes" : "no"}>
                  <span>{NAMES[chain] ?? chain}</span>
                  <b>
                    {r.delegated
                      ? r.knownQuietusDelegate
                        ? `Armed: delegated to QuietusDelegate ${short(r.delegate!)}`
                        : `Delegated to ${short(r.delegate!)}, a contract this page didn't deploy`
                      : r.hasOtherCode
                        ? "A contract, not a delegated wallet"
                        : "Not delegated: approvals stay open until you revoke them"}
                  </b>
                </li>
              ))}
            </ul>
            <p className="armed-note">
              Read <span className="typed">{short(result.address)}</span> at {result.readAt.slice(11, 19)} UTC. Each armed wallet has its own QuietusReactive and delegate, so a delegate this page didn&rsquo;t deploy may still be one; this check can&rsquo;t tell.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
