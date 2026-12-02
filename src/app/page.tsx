import { Signature } from "@/components/signature";
import { LiveHeads } from "@/components/live-heads";
import { ApprovalsCheck, type Preview } from "@/components/approvals-check";
import { ArmYourWallet, DelegateTerms, HowItWorks, REPO, Measured, OnTheRecord, SiteFooter, Standing, WhenItFails } from "@/components/proof";
import { ADDRESSES, CHAINS, readApprovals, readLedger, txUrl, type ApprovalsView, type ChainKey } from "@/lib/chain";
import { amount } from "@/lib/format";
import site from "@/lib/site.json";

// One page, read from chain. readLedger() is cached about once a minute, so every visitor gets HTML
// that's already filled; the header's poller refreshes the page when a newer discharge is acknowledged.
/** One line for an example button: armed or not, and what still stands. Read from chain. */
function summarize(v: ApprovalsView | null): Pick<Preview, "summary" | "tone"> {
  if (!v) return { summary: "couldn't be read just now", tone: "unknown" };
  const chains = Object.keys(v.chains) as ChainKey[];
  // Armed status comes from each chain's code (an RPC read), so it's known even when the index isn't.
  const armed = chains.every((c) => v.armed[c].quietus);
  const read = chains.filter((c) => !v.chains[c].error);
  const unread = chains.filter((c) => v.chains[c].error);
  const status = armed ? "Armed" : "Not armed";
  if (!read.length) return { summary: `${status} · approvals unreadable just now`, tone: armed ? "armed" : "unknown" };
  const standing = read.flatMap((c) => v.chains[c].standing);
  const what =
    standing.length === 1
      ? `${standing[0].unlimited ? "unlimited" : amount(standing[0].allowance, standing[0].token.decimals)} ${standing[0].token.symbol} still standing`
      : `${standing.length} standing`;
  const partial = unread.length ? ` (${unread.map((c) => CHAINS[c].name).join(", ")} unread)` : "";
  return { summary: `${status} · ${what}${partial}`, tone: armed && standing.length === 0 ? "armed" : "open" };
}

export default async function Home() {
  const [ledger, quietusView, controlView] = await Promise.all([
    readLedger(),
    readApprovals(ADDRESSES.wallet).catch(() => null),
    ADDRESSES.controlWallet ? readApprovals(ADDRESSES.controlWallet).catch(() => null) : Promise.resolve(null),
  ]);
  const previews: Preview[] = [
    { address: ADDRESSES.wallet, label: "Try the Quietus wallet", ...summarize(quietusView) },
    ...(ADDRESSES.controlWallet ? [{ address: ADDRESSES.controlWallet, label: "Try an unarmed wallet", ...summarize(controlView) }] : []),
  ];
  const explorers = Object.fromEntries((Object.keys(CHAINS) as ChainKey[]).map((c) => [c, CHAINS[c].explorer])) as Record<ChainKey, string>;
  const latest = ledger.latest;
  const refusal =
    ledger.refusals.find((r) => latest && r.after?.tx === latest.discharged.tx) ?? ledger.refusals.at(-1) ?? null;

  return (
    <div className="page">
      <a className="skip" href="#record-title">
        Skip to the record
      </a>
      <header className="masthead">
        <p className="wordmark">
          <span className="sr-only">{site.name}: </span>
          <span aria-hidden="true">{site.name}</span>
        </p>
        <LiveHeads heads={ledger.heads} readAt={ledger.readAt} latestTx={latest?.acknowledged.tx ?? null} />
      </header>
      <nav className="toc" aria-label="Sections">
        <ol>
          <li><a href="#arm-title">Arm your wallet</a></li>
          <li><a href="#record-title">The record</a></li>
          <li><a href="#retry-title">When it fails</a></li>
          <li><a href="#measured-title">Measured</a></li>
          <li><a href="#how-title">How it works</a></li>
          <li><a href="#terms-title">Security</a></li>
          <li><a href="#standing-title">Status and limits</a></li>
          <li>
            <a href={REPO} target="_blank" rel="noopener noreferrer">
              Source
            </a>
          </li>
        </ol>
      </nav>
      <main>
        <section className="hero" aria-labelledby="thesis">
          <h1 id="thesis" className="thesis">
            {site.thesis}
          </h1>
          <p className="lede">
            <span className="lede-long">{site.lede}</span>
            <span className="lede-short">{site.ledeShort}</span>
          </p>
          <ApprovalsCheck previews={previews} explorers={explorers} />
          {latest && (
            <div className="hero-actions">
              <a className="btn btn-link" href="#arm-title">
                Arm a wallet (one deploy)
              </a>
              <a className="btn btn-link" href={txUrl(latest.discharged)} target="_blank" rel="noopener noreferrer">
                Check the revoke on {CHAINS[latest.chain].name}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
          )}
          <p className="hero-caveat">
            <b>By design,</b> any outflow of a token ends every approval on it, even a transfer you make yourself.{" "}
            <a href="#standing-title">See the limits →</a>
          </p>
          <Signature />
        </section>
        {latest && <OnTheRecord d={latest} refusal={refusal} />}
        {ledger.retried && <WhenItFails d={ledger.retried} />}
        <Measured ledger={ledger} />
        <HowItWorks ledger={ledger} />
        <ArmYourWallet />
        <DelegateTerms />
        <Standing ledger={ledger} />
      </main>
      <SiteFooter ledger={ledger} />
    </div>
  );
}
