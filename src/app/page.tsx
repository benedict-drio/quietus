import { Signature } from "@/components/signature";
import { LiveHeads } from "@/components/live-heads";
import { DelegateTerms, HowItWorks, Measured, OnTheRecord, SiteFooter, Standing, WhenItFails } from "@/components/proof";
import { readLedger } from "@/lib/chain";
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
      <main>
        <section className="hero" aria-labelledby="thesis">
          <h1 id="thesis" className="thesis">
            {site.thesis}
          </h1>
          <p className="lede">{site.lede}</p>
          <Signature />
        </section>
        {latest && <OnTheRecord d={latest} refusal={refusal} />}
        {ledger.retried && <WhenItFails d={ledger.retried} />}
        <Measured ledger={ledger} />
        <HowItWorks />
        <DelegateTerms />
        <Standing ledger={ledger} />
      </main>
      <SiteFooter ledger={ledger} />
    </div>
  );
}
