import { Signature } from "@/components/signature";
import { LiveHeads } from "@/components/live-heads";
import { ArmedCheck } from "@/components/armed-check";
import { ArmYourWallet, DelegateTerms, HowItWorks, REPO, Measured, OnTheRecord, SiteFooter, Standing, WhenItFails } from "@/components/proof";
import { CHAINS, readLedger, txUrl } from "@/lib/chain";
import site from "@/lib/site.json";

// One page, read from chain. readLedger() is cached about once a minute, so every visitor gets HTML
// that's already filled; the header's poller refreshes the page when a newer discharge is acknowledged.
export default async function Home() {
  const ledger = await readLedger();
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
          <li><a href="#terms-title">Security model</a></li>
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
          <p className="lede">{site.lede}</p>
          {latest && (
            <div className="hero-actions">
              <a className="btn btn-primary" href="#arm-title">
                Arm your wallet
              </a>
              <a className="btn btn-link" href={txUrl(latest.discharged)} target="_blank" rel="noopener noreferrer">
                Check the revoke on {CHAINS[latest.chain].name}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
          )}
          <p className="hero-caveat">
            <b>By design,</b> any outflow of a token ends every approval on it, even a transfer you make yourself.{" "}
            <a href="#standing-title">The limits, stated plainly</a>
          </p>
          <Signature />
        </section>
        {latest && <OnTheRecord d={latest} refusal={refusal} />}
        {ledger.retried && <WhenItFails d={ledger.retried} />}
        <Measured ledger={ledger} />
        <HowItWorks ledger={ledger} />
        <ArmYourWallet>
          <ArmedCheck example={ledger.wallet} />
        </ArmYourWallet>
        <DelegateTerms />
        <Standing ledger={ledger} />
      </main>
      <SiteFooter ledger={ledger} />
    </div>
  );
}
