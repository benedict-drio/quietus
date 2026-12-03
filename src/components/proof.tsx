// The proof sections: every value here is read by src/lib/chain.ts and links to where it came from.
// Server components only: no JavaScript ships for anything below the first screen.

import type { Discharge, Ledger, Refusal, Step } from "@/lib/chain";
import { ADDRESSES, CHAINS, LASNA, addressUrl, txUrl } from "@/lib/chain";
import {
  amount,
  amountExact,
  block,
  CHAIN_NAME,
  coin,
  isoOf,
  num,
  plural,
  readAtLabel,
  short,
  shortHash,
  utc,
} from "@/lib/format";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

export function Tx({ step, label, logs }: { step: Pick<Step, "chain" | "tx">; label?: string; logs?: boolean }) {
  return (
    <a className="tx typed" href={`${txUrl(step)}${logs ? "?tab=logs" : ""}`} target="_blank" rel="noopener noreferrer">
      {label ?? shortHash(step.tx)}
      {logs && <span className="tx-logs">logs</span>}
      <span className="sr-only">
        {" "}
        ({logs ? "event logs of the " : ""}transaction on {CHAIN_NAME[step.chain]}, opens the explorer)
      </span>
      <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true" focusable="false">
        <path d="M4 2.5h5.5V8M9.2 2.8 2.5 9.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
      </svg>
    </a>
  );
}

function Prov({ step, from, logs }: { step: Step; from?: number; logs?: boolean }) {
  return (
    <span className="prov">
      {from !== undefined && (
        <span className="prov-offset typed" title={`${CHAIN_NAME[step.chain]}'s clock`}>
          {step.time - from >= 0 ? "+" : "−"}
          {num(Math.abs(step.time - from))} s
        </span>
      )}
      <span>
        {CHAIN_NAME[step.chain]} <span className="typed">{block(step.block)}</span>
      </span>
      <time className="typed" dateTime={isoOf(step.time)}>
        {utc(step.time)}
      </time>
      <Tx step={step} logs={logs} />
    </span>
  );
}

function SectionHead({ id, kicker, title, beat, children }: { id: string; kicker: string; title: string; beat?: string; children?: React.ReactNode }) {
  return (
    <header className="sec-head">
      <p className="kicker">{kicker}</p>
      <h2 id={id} className="sec-title">
        {title}
        {beat && (
          <>
            {" "}
            <em>{beat}</em>
          </>
        )}
      </h2>
      {children && <div className="sec-intro">{children}</div>}
    </header>
  );
}

// ------------------------------------------------------------------ On the record

export function OnTheRecord({ d, refusal }: { d: Discharge; refusal: Refusal | null }) {
  const sym = d.token.symbol;
  const dec = d.token.decimals;
  const after = d.granted.amount > d.firstUse.amount ? d.granted.amount - d.firstUse.amount : 0n;
  const own = refusal?.after?.tx === d.discharged.tx;
  type Row = { word: string; kind: string; text: React.ReactNode; step: Step; value: React.ReactNode };
  const rows: Row[] = [
    {
      word: "Granted",
      kind: "in-force",
      text: (
        <>
          The wallet approved <span className="typed">{short(d.spender)}</span> to take {amount(d.granted.amount, dec)} {sym}.
        </>
      ),
      step: d.granted,
      value: amount(d.granted.amount, dec),
    },
    {
      word: "First use",
      kind: "in-force",
      text: (
        <>
          The spender took {amount(d.firstUse.amount, dec)} {sym}. {amount(after, dec)} {sym} was still in force.
        </>
      ),
      step: d.firstUse,
      value: amount(after, dec),
    },
    ...d.ordered.map((o) => ({
      word: d.ordered.length > 1 ? `Ordered · attempt ${o.attempt}` : "Ordered",
      kind: "plain",
      text: <>QuietusReactive on Lasna saw the transfer and ordered the wallet to revoke.</>,
      step: o,
      value: "—",
    })),
    {
      word: "Discharged",
      kind: "discharged",
      text: (
        <>
          The wallet set its own allowance to zero, {d.seconds === 0 ? "within the second" : `${num(d.seconds)} s`} and {plural(d.blocks, "block")} after first use.
        </>
      ),
      step: d.discharged,
      value: amount(0n, dec),
    },
    {
      word: "Acknowledged",
      kind: "plain",
      text: <>The wallet&rsquo;s Revoked event reached Lasna. Nothing left to retry.</>,
      step: d.acknowledged,
      value: "—",
    },
  ];

  return (
    <section className="sec sec-record sheet" aria-labelledby="record-title">
      <SectionHead id="record-title" kicker="The proof" title="On the record," beat="by the chain">
        <p>
          The latest discharge, step by step. Each line is a transaction you can open on its explorer. The offset is seconds from first use, and each time is its own chain&rsquo;s block time, so a Lasna entry can read a second earlier than the {CHAIN_NAME[d.chain]} step it follows.
        </p>
      </SectionHead>
      <ol className="record">
        {rows.map((r, i) => (
          <li key={i} className="entry" data-kind={r.kind}>
            <span className="entry-n" aria-hidden="true">
              {ROMAN[i]}.
            </span>
            <p className="entry-text">
              <b className="entry-word">{r.word}</b> {r.text}
            </p>
            <p className="entry-value typed" aria-label={typeof r.value === "string" && r.value !== "—" ? `${r.value} ${sym} remaining` : undefined}>
              {r.value}
            </p>
            <Prov step={r.step} from={d.firstUse.time} />
          </li>
        ))}
        {refusal && own && (
          <li className="entry" data-kind="refused">
            <span className="entry-n" aria-hidden="true">
              {ROMAN[rows.length]}.
            </span>
            <p className="entry-text">
              <b className="entry-word">Refused</b> The spender tried again. The chain reverted it: the allowance is zero.
            </p>
            <p className="entry-value typed">
              <span className="void-stamp">Void</span>
            </p>
            <Prov step={refusal} />
          </li>
        )}
      </ol>
      {refusal && !own && (
        <div className="also" aria-labelledby="also-title">
          <p id="also-title" className="also-head">
            On an earlier run · a second pull, refused
          </p>
          <p className="entry-value typed" style={{ gridColumn: 2, gridRow: "1 / span 2" }}>
            <span className="void-stamp">Void</span>
          </p>
          <p className="entry-text">
            After an earlier discharge of {refusal.token?.symbol ?? "the token"} on {CHAIN_NAME[refusal.chain]}
            {refusal.after ? (
              <>
                {" "}
                at{" "}
                <Tx step={refusal.after} label={block(refusal.after.block)} />,
              </>
            ) : (
              ","
            )}{" "}
            the same spender tried to take {refusal.amount !== null && refusal.token ? amountExact(refusal.amount, refusal.token.decimals) : "more"}
            {refusal.amount === 1n ? ", the smallest amount there is" : ""}. The chain reverted it.
          </p>
          <Prov step={refusal} />
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ The retry

export function WhenItFails({ d }: { d: Discharge }) {
  const t0 = d.firstUse.time;
  const span = Math.max(1, d.seconds);
  const at = (t: number) => Math.min(100, Math.max(0, ((t - t0) / span) * 100));
  type Ev = { n: string; t: number; word: string; kind: string; text: React.ReactNode; step: Step };
  const events: Ev[] = [
    { n: "i", t: d.firstUse.time, word: "First use", kind: "plain", text: <>The spender pulled {amount(d.firstUse.amount, d.token.decimals)} {d.token.symbol}.</>, step: d.firstUse },
    ...d.ordered.slice(0, 1).map((o) => ({
      n: "ii",
      t: o.time,
      word: "Ordered · attempt 1",
      kind: "plain",
      text: <>Lasna ordered the revoke at once.</>,
      step: o,
    })),
    ...d.failed.map((f) => ({
      n: "iii",
      t: f.time,
      word: "Delivery failed",
      kind: "refused",
      text: (
        <>
          The revoke reverted inside the wallet. The outer transaction succeeds; the failure is its CallbackFailure log. No acknowledgement came back.
        </>
      ),
      step: f,
    })),
    ...d.ordered.slice(1).map((o, k) => ({
      n: ["iv", "v", "vi", "vii"][k] ?? "·",
      t: o.time,
      word: `Ordered again · attempt ${o.attempt}`,
      kind: "plain",
      text: <>A Cron tick on Lasna found the revoke unacknowledged and ordered it again.</>,
      step: o,
    })),
  ];
  const last = { n: ["iv", "v", "vi", "vii", "viii"][events.length - 3] ?? "·", t: d.discharged.time, word: "Discharged", kind: "discharged", text: <>The second attempt landed: allowance zero, acknowledged on Lasna.</>, step: d.discharged };
  events.push(last);
  events.forEach((e, i) => (e.n = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"][i] ?? "·"));
  // Events in the same second share one mark on the ruler ("i, ii").
  const marks: { left: number; label: string; kind: string }[] = [];
  for (const e of events) {
    const left = at(e.t);
    const prev = marks.at(-1);
    if (prev && Math.abs(prev.left - left) < 0.5) {
      prev.label += `, ${e.n}`;
      if (e.kind !== "plain") prev.kind = e.kind;
    } else marks.push({ left, label: e.n, kind: e.kind });
  }
  const ticks = Array.from({ length: span + 1 }, (_, i) => i);

  return (
    <section className="sec sec-retry" aria-labelledby="retry-title">
      <SectionHead id="retry-title" kicker="Failure path" title="When a revoke fails," beat="it is ordered again">
        <p>
          Reactive doesn&rsquo;t retry a failed callback on its own. So QuietusReactive counts a revoke as done only when the wallet&rsquo;s own Revoked event reaches Lasna; until then a Cron tick orders it again, up to six attempts. To prove it on chain, this run used {d.token.symbol}, a test token built to refuse a zero allowance for 8 seconds after a pull.
        </p>
      </SectionHead>

      <div className="retry">
        <p className="retry-total">
          <span className="retry-num">{num(d.seconds)}</span>
          <span className="retry-unit">
            seconds
            <span>
              first use to revoke, {CHAIN_NAME[d.chain]}, after {plural(d.ordered.length, "attempt")}
            </span>
          </span>
        </p>

        <figure className="ruler" aria-label={`Timeline over ${num(d.seconds)} seconds after first use`}>
          <div className="ruler-track" aria-hidden="true">
            {ticks.map((s) => (
              <span key={s} className={`ruler-tick${s % 5 === 0 ? " is-major" : ""}`} style={{ left: `${(s / span) * 100}%` }}>
                {s % 5 === 0 && <i>{s}</i>}
              </span>
            ))}
            {marks.map((m, i) => (
              <span key={i} className="ruler-mark" data-kind={m.kind} data-tier={i % 2} style={{ left: `${m.left}%` }}>
                <b>{m.label}</b>
              </span>
            ))}
          </div>
          <figcaption className="ruler-axis">seconds after first use, by each chain&rsquo;s block time</figcaption>
        </figure>

        <ol className="retry-events">
          {events.map((e, i) => (
            <li key={i} data-kind={e.kind}>
              <span className="retry-n" aria-hidden="true">
                {e.n}
              </span>
              <span className="retry-t typed">+{num(Math.max(0, e.t - t0))} s</span>
              <p>
                <b className="entry-word">{e.word}</b> {e.text}
              </p>
              <Prov step={e.step} logs={e.kind === "refused"} />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Measured

function Tally({ n }: { n: number }) {
  const groups = Math.ceil(n / 5);
  const w = groups * 34;
  return (
    <svg className="tally" viewBox={`0 0 ${Math.max(w, 1)} 30`} width={Math.max(w, 1)} height="30" aria-hidden="true" focusable="false">
      {Array.from({ length: groups }, (_, g) => {
        const k = Math.min(5, n - g * 5);
        const x = g * 34;
        return (
          <g key={g}>
            {Array.from({ length: Math.min(4, k) }, (_, i) => (
              <path key={i} d={`M${x + 3 + i * 6},${4 + ((g + i) % 3)} L${x + 2.4 + i * 6},${27 - ((g * 2 + i) % 3)}`} />
            ))}
            {k === 5 && <path d={`M${x - 1},${22} L${x + 26},${8}`} />}
          </g>
        );
      })}
    </svg>
  );
}

export function Measured({ ledger }: { ledger: Ledger }) {
  const chains = Object.keys(CHAINS) as (keyof typeof CHAINS)[];
  return (
    <section className="sec sec-measured" aria-labelledby="measured-title">
      <SectionHead id="measured-title" kicker="Measured" title={`${num(ledger.stats.discharged)} approvals discharged,`} beat="each one timed on chain">
        <p>
          Every discharge QuietusReactive has acknowledged on Lasna, joined to the destination chain&rsquo;s block times. Timings count clean loops only; the retried one is shown above, on its own.
        </p>
      </SectionHead>
      <div className="measured">
        {chains.map((c) => {
          const s = ledger.stats.perChain[c];
          const buckets = new Map<number, number>();
          s.samples.forEach((v) => buckets.set(v, (buckets.get(v) ?? 0) + 1));
          const keys = [...buckets.keys()].sort((a, b) => a - b);
          return (
            <article key={c} className="measure" aria-labelledby={`m-${c}`}>
              <h3 id={`m-${c}`} className="measure-chain">
                {CHAINS[c].name}
              </h3>
              <p className="measure-hero">
                <span className="measure-num">{s.medianSeconds === null ? "—" : num(s.medianSeconds)}</span>
                <span className="measure-unit">
                  {s.medianSeconds === null ? "no discharges yet" : "s"}
                  <span>median, first use to revoke</span>
                </span>
              </p>
              <dl className="measure-facts">
                <div>
                  <dt>Discharged</dt>
                  <dd className="typed">{num(s.count)}</dd>
                </div>
                <div>
                  <dt>Slowest</dt>
                  <dd className="typed">{s.maxSeconds === null ? "—" : `${num(s.maxSeconds)} s`}</dd>
                </div>
                <div>
                  <dt>Median blocks</dt>
                  <dd className="typed">{s.medianBlocks === null ? "—" : num(s.medianBlocks)}</dd>
                </div>
              </dl>
              {keys.length > 0 && (
                <div className="tallies">
                  <p className="tallies-head">
                    {plural(s.samples.length, "clean loop")} timed, one notch each
                  </p>
                  <ul>
                    {keys.map((k) => (
                      <li key={k}>
                        <span className="tally-k typed">{k === 0 ? "<1 s" : `${num(k)} s`}</span>
                        <Tally n={buckets.get(k)!} />
                        <span className="tally-n typed">{num(buckets.get(k)!)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          );
        })}
      </div>
      <p className="measure-source">
        Source: QuietusReactive&rsquo;s Armed, RevokeRequested and Discharged events on{" "}
        <a href={addressUrl("lasna", ADDRESSES.reactive)} target="_blank" rel="noopener noreferrer">
          Lasna
        </a>
        , joined to each chain&rsquo;s receipts. Read <time dateTime={ledger.readAt}>{readAtLabel(ledger.readAt)}</time>. Every number, raw:{" "}
        <a href="/ledger.json" className="typed">
          /ledger.json
        </a>
        .
      </p>
    </section>
  );
}

// ------------------------------------------------------------------ How it works

function Vignette({ step }: { step: 1 | 2 | 3 | 4 }) {
  // Drawn in the seal's world: the deed's tape, the seal, the order from Lasna, the broken seal.
  return (
    <svg className="vignette" viewBox="0 0 240 150" aria-hidden="true" focusable="false">
      <path className="v-tape" d={step === 4 ? "M0,82 Q60,104 104,90 M136,92 Q180,106 240,80" : "M0,86 L240,70"} />
      {step === 4 && (
        <>
          <path className="v-wax" d="M118,40 L111,58 L119,76 L110,96 L116,118 A40,40 0 0,1 118,40Z" transform="translate(-10 4) rotate(-8 112 80)" />
          <path className="v-wax" d="M122,40 L115,58 L123,76 L114,96 L120,118 A40,40 0 0,0 122,40Z" transform="translate(10 6) rotate(7 126 80)" />
          <rect className="v-gilt-box" x="78" y="122" width="88" height="20" />
          <text className="v-gilt" x="122" y="137" textAnchor="middle">
            Quietus est
          </text>
        </>
      )}
      {step !== 4 && (
        <>
          <circle className="v-wax" cx="120" cy="78" r="40" />
          <circle className="v-ring" cx="120" cy="78" r="31" />
          <text className="v-q" x="120" y="92" textAnchor="middle">
            Q
          </text>
        </>
      )}
      {step === 2 && (
        <>
          <path className="v-crack" d="M118,38 L124,54 L114,70 L121,84" />
          <circle className="v-coin" cx="196" cy="40" r="11" />
          <path className="v-arrow" d="M160,58 L184,46 M176,44 L185,46 L181,54" />
        </>
      )}
      {step === 3 && (
        <>
          <path className="v-crack" d="M118,38 L124,54 L114,70 L121,84 L113,100 L119,118" />
          <g transform="translate(26 26) rotate(-8)">
            <rect className="v-writ" x="0" y="0" width="42" height="28" />
            <path className="v-writ-line" d="M6,9 H36 M6,15 H30 M6,21 H34" />
          </g>
          <path className="v-arrow" d="M72,46 Q88,52 92,62 M86,58 L92,63 L95,56" />
          <text className="v-label" x="22" y="18">
            Lasna
          </text>
        </>
      )}
    </svg>
  );
}

export function HowItWorks({ ledger }: { ledger: Ledger }) {
  const medians = (Object.keys(CHAINS) as (keyof typeof CHAINS)[])
    .filter((c) => ledger.stats.perChain[c].medianSeconds !== null)
    .map((c) => `${num(ledger.stats.perChain[c].medianSeconds!)} s on ${CHAINS[c].name}`);
  const steps: { title: string; body: React.ReactNode }[] = [
    {
      title: "You sign an approval, as you always have.",
      body: (
        <>
          Your wallet signs <code>approve(spender, amount)</code> on Base Sepolia or Unichain Sepolia. Nothing about signing changes. QuietusReactive, on Reactive Network&rsquo;s Lasna, is already subscribed to your wallet&rsquo;s Approval events and records the approval as in force.
        </>
      ),
    },
    {
      title: "The spender uses it once.",
      body: (
        <>
          When a token leaves your wallet, the Transfer event reaches QuietusReactive through the same subscription. That first use is the moment the authority should end.
        </>
      ),
    },
    {
      title: "Lasna orders the revoke.",
      body: (
        <>
          QuietusReactive emits a callback addressed to your own wallet on the token&rsquo;s chain. Reactive&rsquo;s callback proxy delivers it and pays for it from a reserve the wallet prepaid.
        </>
      ),
    },
    {
      title: "Your wallet breaks its own seal.",
      body: (
        <>
          The delegate code in your wallet calls <code>approve(spender, 0)</code> and emits Revoked. When that event reaches Lasna the revoke is acknowledged; until it does, a Cron tick orders it again.
        </>
      ),
    },
  ];
  return (
    <section className="sec sec-how sheet" aria-labelledby="how-title">
      <SectionHead id="how-title" kicker="How it works" title="Four steps," beat="and only the first is yours" />
      <ol className="how">
        {steps.map((s, i) => (
          <li key={i} className="how-step">
            <Vignette step={(i + 1) as 1 | 2 | 3 | 4} />
            <p className="how-n" aria-hidden="true">
              {ROMAN[i]}
            </p>
            <h3 className="how-title">{s.title}</h3>
            <p className="how-body">{s.body}</p>
          </li>
        ))}
      </ol>

      <div className="why" aria-labelledby="why-title">
        <h3 id="why-title" className="why-title">
          Why it needs Reactive
        </h3>
        <p className="why-lede">
          Ending an approval at its first use means watching the chain for that use and answering at once. Without Reactive&rsquo;s subscriptions and callbacks, that watcher is a bot on someone&rsquo;s server, and to revoke for you it needs authority over your wallet.
        </p>
        <table className="why-table">
          <caption className="sr-only">What each way of limiting an approval leaves open, and what it costs</caption>
          <thead>
            <tr>
              <th scope="col">Approach</th>
              <th scope="col">What stays open</th>
              <th scope="col">What it costs you</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Approve the exact amount</th>
              <td>The approval until it is spent in full; an unlimited approval never is.</td>
              <td>Editing the amount in your wallet before every approval</td>
            </tr>
            <tr>
              <th scope="row">Revoke by hand (revoke.cash and others)</th>
              <td>Everything, until you remember to revoke</td>
              <td>A transaction you sign and pay for, for each approval</td>
            </tr>
            <tr>
              <th scope="row">Permit2 expiry</th>
              <td>The Permit2 allowance until the expiry the app sets; your token approval to Permit2 itself stays. Only for apps that use Permit2</td>
              <td>Nothing extra, where it applies</td>
            </tr>
            <tr>
              <th scope="row">A revoke bot</th>
              <td>Nothing, while it runs</td>
              <td>A key with authority over your wallet, on a server you trust to stay up and honest</td>
            </tr>
            <tr className="why-ours">
              <th scope="row">Quietus</th>
              <td>The approval until its first use, then nothing. Measured median, first use to revoke: {medians.join(", ")}</td>
              <td>
                Any outflow of a token ends every approval of that token, so an active trader re-approves before each swap. Testnet only, unaudited
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Arm your wallet

export const REPO = "https://github.com/benedict-drio/quietus";

export function ArmYourWallet({ children }: { children?: React.ReactNode }) {
  return (
    <section className="sec sec-arm sheet" aria-labelledby="arm-title">
      <SectionHead id="arm-title" kicker="Use it" title="Arm your wallet," beat="with your own contracts">
        <p>
          Quietus isn&rsquo;t a service you sign up to. Each wallet gets its own QuietusReactive on Lasna and its own delegate on each chain, so arming is one script you run with your own keys. Testnet only.
        </p>
      </SectionHead>
      <ol className="arm-steps">
        <li>
          <h3 className="arm-title">Get the code</h3>
          <p>
            Clone{" "}
            <a href={REPO} target="_blank" rel="noopener noreferrer">
              benedict-drio/quietus
            </a>
            . You need Foundry and Python 3.
          </p>
          <pre className="arm-code">
            <code>git clone {REPO}</code>
          </pre>
        </li>
        <li>
          <h3 className="arm-title">Fill in .env</h3>
          <p>
            Copy <code>.env.example</code> to <code>.env</code>. Set <code>WALLET_PK</code> and <code>WALLET_ADDR</code> for the wallet to protect, <code>DEPLOYER_PK</code> for the key that pays for the deploys, and <code>SPENDER_ADDR</code> for any second address the demo loop can pull to. Fund the deployer with testnet ETH on Base Sepolia and Unichain Sepolia, and with lREACT on Lasna.
          </p>
        </li>
        <li>
          <h3 className="arm-title">Run the deploy</h3>
          <pre className="arm-code">
            <code>UNICHAIN=1 contracts/script/deploy.sh</code>
          </pre>
          <p>
            It deploys your QuietusReactive on Lasna, funded with 2 lREACT, and a QuietusDelegate on each chain bound to it. It signs the EIP-7702 delegation from your wallet, checks the wallet&rsquo;s code now points at the delegate, and prepays 0.005 ETH of callback fees per chain. It also deploys a test token and funds a test spender so you can run a loop; the delegate needs neither.
          </p>
        </li>
        <li>
          <h3 className="arm-title">Disarm, any time</h3>
          <p>Delegate the wallet to the zero address. Your key never loses control in between.</p>
        </li>
      </ol>
      <p className="arm-check">
        Already armed, or curious about a wallet? <a href="#check">Check any wallet&rsquo;s approvals</a> at the top of the page.
      </p>
      {children}
    </section>
  );
}

// ------------------------------------------------------------------ The delegate's terms

export function DelegateTerms() {
  const clauses: { lead: string; body: React.ReactNode }[] = [
    { lead: "It keeps no storage.", body: <>The callback proxy and our reactive contract are immutables in its bytecode, so delegating can&rsquo;t collide with anything already stored at your wallet.</> },
    { lead: "It has one state-changing path.", body: <><code>approve(spender, 0)</code> on a token. It can never move funds, raise an allowance or call anything else.</> },
    { lead: "Only through the callback proxy, only for our contract.", body: <>Every call is checked twice: the sender must be Reactive&rsquo;s callback proxy, and the order must come from QuietusReactive.</> },
    { lead: "It refuses addresses without code.", body: <>An approve to an empty address would &ldquo;succeed&rdquo; doing nothing, so the delegate reverts instead of pretending.</> },
    { lead: "Your key keeps full control.", body: <>You can still sign anything, including new approvals, and the wallet still receives ETH, ERC-721 and ERC-1155 tokens.</> },
    { lead: "It comes off in one transaction.", body: <>Delegating your wallet to the zero address removes the code entirely.</> },
  ];
  return (
    <section className="sec sec-terms sheet" aria-labelledby="terms-title">
      <SectionHead id="terms-title" kicker="Security" title="The delegate’s terms," beat="in full">
        <p>
          With EIP-7702 your wallet runs <span className="typed">QuietusDelegate</span>&rsquo;s code as its own. That code is small enough to state completely.
        </p>
      </SectionHead>
      <ol className="clauses">
        {clauses.map((c, i) => (
          <li key={i}>
            <span className="clause-n typed" aria-hidden="true">
              ({i + 1})
            </span>
            <p>
              <b>{c.lead}</b> {c.body}
            </p>
          </li>
        ))}
      </ol>
      <p className="clauses-source">
        Read the deployed code:{" "}
        {(Object.keys(CHAINS) as (keyof typeof CHAINS)[]).map((c, i) => (
          <span key={c}>
            {i > 0 && " · "}
            <a href={addressUrl(c, ADDRESSES.delegate[c])} target="_blank" rel="noopener noreferrer">
              QuietusDelegate on {CHAINS[c].name}
            </a>
          </span>
        ))}
      </p>
    </section>
  );
}

// ------------------------------------------------------------------ Standing and limits

export function Standing({ ledger }: { ledger: Ledger }) {
  const chains = Object.keys(CHAINS) as (keyof typeof CHAINS)[];
  const s = ledger.status;
  return (
    <section className="sec sec-standing" aria-labelledby="standing-title">
      <SectionHead id="standing-title" kicker="Status" title="Where it stands," beat="and where it stops" />
      <div className="standing">
        <div className="standing-now">
          <h3 className="sub-title">Standing now</h3>
          <dl className="ledger-lines">
            {chains.map((c) => (
              <div key={c}>
                <dt>
                  Wallet delegated on {CHAINS[c].name}
                  <span>EIP-7702 designator points at QuietusDelegate</span>
                </dt>
                <dd>
                  <a href={addressUrl(c, ADDRESSES.wallet)} target="_blank" rel="noopener noreferrer" className={s.delegated[c] ? "yes" : "no"}>
                    {s.delegated[c] ? "Delegated" : "Not delegated"}
                  </a>
                </dd>
              </div>
            ))}
            {chains.map((c) => (
              <div key={`r-${c}`}>
                <dt>
                  Callback reserve, {CHAINS[c].name}
                  <span>prepaid at Reactive&rsquo;s callback proxy</span>
                </dt>
                <dd className="typed">
                  <a href={addressUrl(c, ADDRESSES.callbackProxy[c])} target="_blank" rel="noopener noreferrer">
                    {coin(s.reserve[c], "ETH", 6)}
                  </a>
                </dd>
              </div>
            ))}
            <div>
              <dt>
                QuietusReactive balance
                <span>pays for its work on Lasna</span>
              </dt>
              <dd className="typed">
                <a href={addressUrl("lasna", ADDRESSES.reactive)} target="_blank" rel="noopener noreferrer">
                  {coin(s.reactiveBalance, "lREACT")}
                </a>
              </dd>
            </div>
            <div>
              <dt>
                QuietusReactive debt
                <span>owed to Reactive Network; zero means paid up</span>
              </dt>
              <dd className="typed">{coin(s.reactiveDebt, "lREACT")}</dd>
            </div>
          </dl>
          <p className="standing-read">
            Read <time dateTime={ledger.readAt}>{readAtLabel(ledger.readAt)}</time>, at heads Base Sepolia{" "}
            <span className="typed">{block(ledger.heads["base-sepolia"])}</span>, Unichain Sepolia{" "}
            <span className="typed">{block(ledger.heads["unichain-sepolia"])}</span> and Lasna <span className="typed">{block(ledger.heads.lasna)}</span>.
          </p>
        </div>
        <div className="limits">
          <h3 className="sub-title">Limits, stated plainly</h3>
          <ul>
            <li>
              <b>Testnet only.</b> Base Sepolia, Unichain Sepolia and Reactive Lasna. No real funds are at stake, and none should be.
            </li>
            <li>
              <b>ERC-20 only.</b> NFT operator approvals (<code>setApprovalForAll</code>) are not watched or revoked.
            </li>
            <li>
              <b>The next outflow ends it.</b> An approval ends the next time its token leaves the wallet, even if a different spender, or you, moved it.
            </li>
            <li>
              <b>Not audited.</b> The contracts are tested, including every guard on the delegate, but no one has audited them.
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Footer

export function SiteFooter({ ledger }: { ledger: Ledger }) {
  const groups: { where: string; chain: keyof typeof CHAINS | "lasna"; rows: { name: string; address: string }[] }[] = [
    { where: LASNA.name, chain: "lasna", rows: [{ name: "QuietusReactive", address: ADDRESSES.reactive }] },
    ...(Object.keys(CHAINS) as (keyof typeof CHAINS)[]).map((c) => ({
      where: CHAINS[c].name,
      chain: c,
      rows: [
        { name: "QuietusDelegate", address: ADDRESSES.delegate[c] },
        { name: "Demo wallet", address: ADDRESSES.wallet },
        { name: "Callback proxy", address: ADDRESSES.callbackProxy[c] },
      ],
    })),
  ];
  return (
    <footer className="foot" aria-labelledby="foot-title">
      <div className="foot-top">
        <p className="wordmark foot-mark" aria-hidden="true">
          Quietus
        </p>
        <h2 id="foot-title" className="sr-only">
          Contracts and data
        </h2>
        <p className="foot-json">
          <a href={REPO} target="_blank" rel="noopener noreferrer">
            Source on GitHub
          </a>
          Everything on this page, as JSON:{" "}
          <a href="/ledger.json" className="typed">
            /ledger.json
          </a>
          <span>
            Read <time dateTime={ledger.readAt}>{readAtLabel(ledger.readAt)}</time>
          </span>
        </p>
      </div>
      <div className="addresses">
        {groups.map((g) => (
          <div key={g.where} className="addr-group">
            <h3 className="addr-chain">{g.where}</h3>
            <ul>
              {g.rows.map((r) => (
                <li key={r.name}>
                  <span className="addr-name">{r.name}</span>
                  <a className="typed addr-link" href={addressUrl(g.chain, r.address as `0x${string}`)} target="_blank" rel="noopener noreferrer">
                    {short(r.address)}
                    <span className="sr-only"> on {g.where}, opens the explorer</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="foot-note">Testnet software. Unaudited. No mocks: every value above was read from Base Sepolia, Unichain Sepolia and Reactive Lasna.</p>
    </footer>
  );
}
