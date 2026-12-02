"use client";

// The Seal: one approval, drawn as a wax seal impressed with its real terms, over red tape.
// The server renders the final state of the latest discharge (seal broken, Quietus est entered).
// On the client it replays that discharge: the crack runs for exactly the real interval between the
// pull and the revoke on the destination chain's clock, then the seal splits at the revoke block.
// A newer discharge arriving from the poller re-seals the wax with the new terms and breaks it again.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { Discharge } from "@/lib/chain";
import { amount, amountWords, block, CHAIN_NAME, isoOf, isUnlimited, num, readAtLabel, short, utc, utcDate } from "@/lib/format";
import { beads, fracture, waxOutline } from "@/lib/seal-geometry";

type Phase = "rewind" | "sealed" | "used" | "ordered" | "discharged";

export type SignatureProps = {
  d: Discharge;
  /** The destination chain's block time, for a sub-second interval. */
  blockSeconds: number;
  readAt: string;
  /** The destination chain's explorer, so every block on the first screen opens its transaction. */
  explorer: string;
  walletAddress: string;
  /** True when the token is one of the project's own test tokens. */
  testToken: boolean;
};

// The timeline of a replay, in seconds. Only the crack's duration is real; the rest is staging.
const REWIND = 0.7;
const HOLD = 1.1;
const SETTLE = 1.8;

// Where each half comes to rest, as a share of the seal's box.
const LEFT = { x: -5.2, y: 3.4, r: -9.5 };
const RIGHT = { x: 5.8, y: 4.8, r: 7.8 };

/** A damped spring from 0 to 1, in closed form so any moment of the replay can be computed. */
function spring(t: number, w: number, z: number) {
  if (t <= 0) return 0;
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
}
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeInOut = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);

// Tape geometry, in the seal's 400-unit space (the seal spans 0..400).
const TAPE_ANGLE = Math.tan((4 * Math.PI) / 180);
const yAt = (x: number) => 200 - TAPE_ANGLE * (x - 200);
const AX = -80;
const BX = 2000;

function tapePaths(s: number) {
  const left = `M${AX},${yAt(AX) + 6 * s} Q${(AX + 200) / 2},${yAt((AX + 200) / 2) + 30 * s} ${200 - 12 * s},${200 + 10 * s}`;
  const right = `M${200 + 12 * s},${200 + 12 * s} C${380},${yAt(380) + 46 * s} ${760},${yAt(760) + 22 * s} ${BX},${yAt(BX) + 8 * s}`;
  return [left, right] as const;
}

export function SignatureLive({ d, blockSeconds, readAt, explorer, walletAddress, testToken }: SignatureProps) {
  const txHref = (tx: string) => `${explorer}/tx/${tx}`;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = (s: string) => `q${uid}${s}`;

  const outline = useMemo(() => waxOutline(d.granted.tx || d.discharged.tx), [d.granted.tx, d.discharged.tx]);
  const crack = useMemo(() => fracture(d.discharged.tx), [d.discharged.tx]);
  const beadPts = useMemo(() => beads(118, 60), []);

  const sym = d.token.symbol;
  const dec = d.token.decimals;
  const unlimited = isUnlimited(d.granted.amount);
  const afterUse = unlimited ? d.granted.amount : d.granted.amount > d.firstUse.amount ? d.granted.amount - d.firstUse.amount : 0n;
  const terms = `${sym} · ${amountWords(d.granted.amount, dec)} · TO ${short(d.spender).toUpperCase().replace("0X", "0x")} · GRANTED ${block(d.granted.block)} ·`;
  const crackSeconds = d.seconds > 0 ? d.seconds : Math.max(d.blocks * blockSeconds, 0.4);
  const orderAt = clamp(d.ordered[0] ? d.ordered[0].time - d.firstUse.time : 0, Math.min(0.45, crackSeconds * 0.3), crackSeconds * 0.85);
  const chain = CHAIN_NAME[d.chain];
  const spent = d.seconds > 0 ? `${num(d.seconds)} s` : "Under 1 s";

  const [phase, setPhase] = useState<Phase>("discharged");
  const [playing, setPlaying] = useState(false);
  const [announce, setAnnounce] = useState("");

  const stage = useRef<HTMLDivElement>(null);
  const whole = useRef<HTMLDivElement>(null);
  const halfL = useRef<HTMLDivElement>(null);
  const halfR = useRef<HTMLDivElement>(null);
  const edges = useRef<SVGGElement[]>([]);
  const crackLayer = useRef<SVGSVGElement>(null);
  const crackMain = useRef<SVGPathElement[]>([]);
  const branchEls = useRef<SVGPathElement[]>([]);
  const crumbEls = useRef<SVGPathElement[]>([]);
  const tapeL = useRef<SVGPathElement>(null);
  const tapeR = useRef<SVGPathElement>(null);
  const tapeLayer = useRef<SVGSVGElement>(null);
  const tailL = useRef<SVGGElement>(null);
  const tailR = useRef<SVGGElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLElement>(null);
  const stageClock = useRef<HTMLElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const glint = useRef<SVGCircleElement>(null);
  const light = useRef<SVGFEPointLightElement>(null);

  const raf = useRef(0);
  const phaseRef = useRef<Phase>("discharged");
  const env = useRef({ reduce: false, lowPower: false });
  const firstTx = useRef(d.discharged.tx);

  /** Draw the moment `t` seconds into a replay. Pure: the same t always draws the same frame. */
  const draw = useCallback(
    (t: number, rewind: boolean) => {
      const R0 = rewind ? REWIND : 0;
      const P = R0 + HOLD;
      const D = P + crackSeconds;
      const reduce = env.current.reduce;

      // How far apart the halves are: 1 = at rest, broken.
      let open: number;
      if (t < R0) open = 1 - easeInOut(t / R0);
      else if (t < D) open = 0;
      else open = reduce ? 1 : spring(t - D, 11, 0.52);
      const shake = !reduce && t >= D && t < D + 0.09 ? Math.sin((t - D) * 220) * 0.5 : 0;

      const hl = halfL.current, hr = halfR.current, wh = whole.current;
      if (hl && hr && wh) {
        hl.style.transform = `translate(${LEFT.x * open + shake}%, ${LEFT.y * open}%) rotate(${LEFT.r * open}deg)`;
        hr.style.transform = `translate(${RIGHT.x * open - shake}%, ${RIGHT.y * open}%) rotate(${RIGHT.r * open}deg)`;
        const split = (t < R0 && open > 0.002) || t >= D;
        wh.style.visibility = split ? "hidden" : "visible";
        hl.style.visibility = hr.style.visibility = split ? "visible" : "hidden";
        if (reduce) {
          // No movement: the seal fades between intact and broken.
          const f = t >= D ? clamp((t - D) / 0.25) : 1;
          hl.style.opacity = hr.style.opacity = String(f);
        } else hl.style.opacity = hr.style.opacity = "1";
      }
      edges.current.forEach((e) => e && (e.style.opacity = String(clamp(open * 4))));

      // The crack runs from the first use to the revoke block, in jerks, as wax fails.
      const cl = crackLayer.current;
      if (cl) {
        const u = clamp((t - P) / crackSeconds);
        const N = crack.stops.length - 1;
        const seg = Math.min(N - 1, Math.floor(u * N));
        const local = u * N - seg;
        const p = u >= 1 ? 1 : crack.stops[seg] + (crack.stops[seg + 1] - crack.stops[seg]) * (1 - Math.pow(1 - local, 3));
        cl.style.opacity = t >= P && t < D + 0.02 ? (reduce ? String(clamp((t - P) / 0.3)) : "1") : "0";
        crackMain.current.forEach((m) => m && (m.style.strokeDashoffset = String(reduce ? 0 : 1 - p)));
        branchEls.current.forEach((b, i) => {
          if (b) b.style.strokeDashoffset = String(reduce ? 0 : 1 - clamp((p - crack.branches[i].at) / 0.1));
        });
        // A glint of fresh fracture at the running tip, so the crack reads at a glance.
        const g = glint.current;
        if (g) {
          const k = Math.max(1, crack.stops.findIndex((v) => v >= p));
          const f = (p - crack.stops[k - 1]) / Math.max(1e-6, crack.stops[k] - crack.stops[k - 1]);
          const [ax, ay] = crack.line[k - 1], [bx, by] = crack.line[k];
          g.setAttribute("cx", (ax + (bx - ax) * f).toFixed(1));
          g.setAttribute("cy", (ay + (by - ay) * f).toFixed(1));
          g.style.opacity = !reduce && t >= P && u < 1 ? "1" : "0";
        }
      }

      // Wax crumbs fall from the break under gravity.
      const ct = t - D;
      crumbEls.current.forEach((c, i) => {
        if (!c) return;
        const k = crack.crumbs[i];
        if (reduce || env.current.lowPower || ct < 0 || ct > 0.9) {
          c.style.opacity = "0";
          return;
        }
        const x = k.x + k.vx * ct;
        const y = k.y + k.vy * ct + 0.5 * 1400 * ct * ct;
        c.setAttribute("transform", `translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${(k.spin * ct).toFixed(0)})`);
        c.style.opacity = String(1 - clamp((ct - 0.45) / 0.45));
      });

      // The tape goes slack and its tails swing free.
      const slack = t < R0 ? open : t < D ? 0 : reduce ? 1 : spring(t - D, 7, 0.42);
      const [lp, rp] = tapePaths(slack);
      tapeL.current?.setAttribute("d", lp);
      tapeR.current?.setAttribute("d", rp);
      tapeLayer.current?.style.setProperty("--slack", String(clamp(slack)));
      const swing = t < R0 ? open : t < D ? 0 : reduce ? 1 : spring(t - D - 0.05, 6, 0.32);
      tailL.current?.setAttribute("transform", `rotate(${(16 + 16 * swing).toFixed(2)} 178 296) translate(0 ${(10 * swing).toFixed(2)})`);
      tailR.current?.setAttribute("transform", `rotate(${(-13 - 14 * swing).toFixed(2)} 222 296) translate(0 ${(12 * swing).toFixed(2)})`);

      // Quietus est is entered once the halves part.
      const lb = label.current;
      if (lb) {
        const lt = t - D - 0.28;
        const show = t < R0 ? 1 - clamp(t / (R0 * 0.5)) : clamp(lt / 0.2);
        lb.style.opacity = String(show);
        lb.style.transform = reduce || t < R0 ? "none" : `translateY(${((1 - spring(lt, 15, 0.55)) * -0.9).toFixed(3)}rem)`;
      }

      // The clock counts the real interval, on the destination chain's clock.
      const ticking = t < P ? "—" : t < D ? `${(t - P).toFixed(2)} s` : spent;
      if (clock.current) clock.current.textContent = ticking;
      if (stageClock.current) stageClock.current.textContent = ticking;
      // The stage narrates the state in the label's place until Quietus est is entered, so the
      // numbers are on screen with the seal even where the docket sits below the fold.
      if (status.current) status.current.style.opacity = String(lb ? 1 - Number(lb.style.opacity || 0) : 0);

      const next: Phase = t < R0 ? "rewind" : t < P ? "sealed" : t < P + orderAt ? "used" : t < D ? "ordered" : "discharged";
      if (next !== phaseRef.current) {
        phaseRef.current = next;
        setPhase(next);
        if (next === "discharged" && !reduce) stage.current?.classList.add("is-entered");
      }
      return t >= D + SETTLE;
    },
    [crack, crackSeconds, orderAt, spent],
  );

  const play = useCallback(
    (rewind: boolean) => {
      cancelAnimationFrame(raf.current);
      stage.current?.classList.remove("is-entered");
      setPlaying(true);
      const t0 = performance.now();
      const tick = (now: number) => {
        const done = draw((now - t0) / 1000, rewind);
        if (done) setPlaying(false);
        else raf.current = requestAnimationFrame(tick);
      };
      raf.current = requestAnimationFrame(tick);
    },
    [draw],
  );

  const skip = useCallback(() => {
    cancelAnimationFrame(raf.current);
    draw(1e6, false);
    setPlaying(false);
  }, [draw]);

  // On mount: read the device, then replay once if the seal is on screen and motion is welcome.
  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    const lowPower =
      (nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) <= 2 || nav.connection?.saveData === true;
    env.current = { reduce, lowPower };
    stage.current?.toggleAttribute("data-low-power", lowPower);
    if (reduce) return;
    const rect = stage.current?.getBoundingClientRect();
    if (rect && rect.top < innerHeight && rect.bottom > 0) play(true);
    return () => cancelAnimationFrame(raf.current);
  }, [play]);

  // A newer discharge read from chain: re-seal with its terms and break it again.
  useEffect(() => {
    if (firstTx.current === d.discharged.tx) return;
    firstTx.current = d.discharged.tx;
    setAnnounce(
      `New discharge read from chain: ${amount(d.firstUse.amount, dec)} ${sym} taken on ${chain}, allowance set to zero ${spent.toLowerCase()} later at block ${num(d.discharged.block)}.`,
    );
    if (env.current.reduce) draw(1e6, false);
    else play(true);
  }, [d, dec, sym, chain, spent, draw, play]);

  // The lamp follows a fine pointer, on a spring, while the authority stands or after it ends.
  useEffect(() => {
    const el = stage.current;
    const pl = light.current;
    if (!el || !pl) return;
    if (env.current.reduce || env.current.lowPower || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const pos = { x: 120, y: 60 }, vel = { x: 0, y: 0 }, target = { x: 120, y: 60 };
    let id = 0;
    const step = () => {
      for (const k of ["x", "y"] as const) {
        vel[k] = (vel[k] + (target[k] - pos[k]) * 0.08) * 0.78;
        pos[k] += vel[k];
      }
      pl.setAttribute("x", pos.x.toFixed(1));
      pl.setAttribute("y", pos.y.toFixed(1));
      id = Math.abs(vel.x) + Math.abs(vel.y) + Math.abs(target.x - pos.x) + Math.abs(target.y - pos.y) > 0.4 ? requestAnimationFrame(step) : 0;
    };
    const move = (e: PointerEvent) => {
      const r = el.querySelector(".seal-box")!.getBoundingClientRect();
      target.x = clamp(((e.clientX - r.left) / r.width) * 400, -120, 520);
      target.y = clamp(((e.clientY - r.top) / r.height) * 400 - 80, -160, 380);
      if (!id) id = requestAnimationFrame(step);
    };
    const leave = () => {
      target.x = 120;
      target.y = 60;
      if (!id) id = requestAnimationFrame(step);
    };
    const zone = el.closest(".hero") ?? el;
    zone.addEventListener("pointermove", move as EventListener);
    zone.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(id);
      zone.removeEventListener("pointermove", move as EventListener);
      zone.removeEventListener("pointerleave", leave);
    };
  }, []);

  const [tl, tr] = tapePaths(1);

  const rows: { key: Phase; label: string; value: bigint; at: number; tx: string }[] = [
    { key: "sealed", label: "Granted", value: d.granted.amount, at: d.granted.block, tx: d.granted.tx },
    { key: "used", label: "After first use", value: afterUse, at: d.firstUse.block, tx: d.firstUse.tx },
    { key: "discharged", label: "Discharged", value: 0n, at: d.discharged.block, tx: d.discharged.tx },
  ];
  const current = phase === "ordered" ? "used" : phase === "rewind" ? "sealed" : phase;
  const at = rows.findIndex((r) => r.key === current);
  const big = phase === "sealed" || phase === "rewind" ? d.granted.amount : phase === "discharged" ? 0n : afterUse;

  const description = `Wax seal on an approval of ${amount(d.granted.amount, dec)} ${sym} to spender ${d.spender}, granted at ${chain} block ${num(d.granted.block)}. First used at block ${num(d.firstUse.block)}, when ${amount(d.firstUse.amount, dec)} ${sym} was taken. The wallet broke the seal ${spent.toLowerCase()} and ${num(d.blocks)} blocks later, at block ${num(d.discharged.block)}: the allowance is zero.`;

  return (
    <>
      <figure className="hero-stage" aria-labelledby={id("desc")}>
        <div className="seal-stage" ref={stage} data-phase={phase}>
          <svg className="seal-defs" width="0" height="0" aria-hidden="true" focusable="false">
            <defs>
              <radialGradient id={id("body")} cx="36%" cy="30%" r="78%">
                <stop offset="0" style={{ stopColor: "var(--wax-hi)" }} />
                <stop offset="0.55" style={{ stopColor: "var(--wax)" }} />
                <stop offset="1" style={{ stopColor: "var(--wax-lo)" }} />
              </radialGradient>
              <radialGradient id={id("floor")} cx="40%" cy="34%" r="70%">
                <stop offset="0" style={{ stopColor: "var(--wax-floor-hi)" }} />
                <stop offset="1" style={{ stopColor: "var(--wax-floor)" }} />
              </radialGradient>
              <linearGradient id={id("lip")} x1="0.15" y1="0.1" x2="0.85" y2="0.9">
                <stop offset="0" style={{ stopColor: "var(--wax-deep)", stopOpacity: 0.85 }} />
                <stop offset="0.5" style={{ stopColor: "var(--wax-deep)", stopOpacity: 0.1 }} />
                <stop offset="1" style={{ stopColor: "var(--wax-sheen)", stopOpacity: 0.7 }} />
              </linearGradient>
              <filter id={id("emboss")} x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
                <feOffset in="SourceAlpha" dx="-1.1" dy="-1.1" result="o1" />
                <feFlood floodColor="#ffc6ad" floodOpacity="0.55" />
                <feComposite in2="o1" operator="in" result="hi" />
                <feOffset in="SourceAlpha" dx="1.3" dy="1.6" result="o2" />
                <feFlood floodColor="#2a0603" floodOpacity="0.7" />
                <feComposite in2="o2" operator="in" result="sh" />
                <feMerge>
                  <feMergeNode in="sh" />
                  <feMergeNode in="hi" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              {/* The lamp: specular gloss that follows the pointer, plus a fixed raking key light
                  whose diffuse shading gives the relief its depth. Both read one height map. */}
              <filter id={id("light")} x="-8%" y="-8%" width="116%" height="116%" colorInterpolationFilters="sRGB">
                <feGaussianBlur in="SourceAlpha" stdDeviation="1.9" result="h" />
                <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="4" result="n" />
                <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.05 0 0 0 0" result="na" />
                <feComposite in="h" in2="na" operator="arithmetic" k2="1" k3="1" result="hm" />
                <feSpecularLighting in="hm" surfaceScale="7" specularConstant="1" specularExponent="34" lightingColor="#ffe6d6" result="s">
                  <fePointLight ref={light} x="120" y="60" z="230" />
                </feSpecularLighting>
                <feComposite in="s" in2="SourceAlpha" operator="in" />
              </filter>
              <filter id={id("shade")} x="-8%" y="-8%" width="116%" height="116%" colorInterpolationFilters="sRGB">
                <feGaussianBlur in="SourceAlpha" stdDeviation="2.4" result="h" />
                <feDiffuseLighting in="h" surfaceScale="9" diffuseConstant="1.32" lightingColor="#fff" result="d">
                  <feDistantLight azimuth="225" elevation="42" />
                </feDiffuseLighting>
                {/* Shading as darkness only (black, alpha = how far a slope turns from the lamp), so
                    it composites normally and stays inside each half's clip. */}
                <feColorMatrix in="d" type="matrix" values="0 0 0 0 0.05  0 0 0 0 0.01  0 0 0 0 0  -1.15 0 0 0 1.02" />
              </filter>
              <filter id={id("tapeShadow")} x="-5%" y="-50%" width="110%" height="200%">
                <feGaussianBlur stdDeviation="7" />
              </filter>
              <clipPath id={id("clipL")}>
                <path d={crack.left} />
              </clipPath>
              <clipPath id={id("clipR")}>
                <path d={crack.right} />
              </clipPath>
              <clipPath id={id("clipBlob")}>
                <path d={outline} />
              </clipPath>
              <path id={id("ring")} d="M200,200 m-131,0 a131,131 0 1,1 262,0 a131,131 0 1,1 -262,0" />
              <g id={id("design")}>
                <circle cx="200" cy="200" r="143" fill="none" strokeWidth="4.5" />
                <circle cx="200" cy="200" r="110" fill="none" strokeWidth="2" />
                {beadPts.map(([x, y], i) => (
                  <circle key={i} cx={x} cy={y} r="1.9" stroke="none" />
                ))}
                <text fontSize="17" fontWeight="700" stroke="none" style={{ fontFamily: "var(--font-text)" }}>
                  <textPath href={`#${id("ring")}`} textLength={804} lengthAdjust="spacing">
                    {terms}
                  </textPath>
                </text>
                <text x="200" y="250" textAnchor="middle" fontSize="150" stroke="none" style={{ fontFamily: "var(--font-black)" }}>
                  Q
                </text>
              </g>
              {/* The height of the wax: rolled rim highest, the pressed floor lowest, the terms raised. */}
              <g id={id("height")}>
                <path d={`${outline} M200,49 a151,151 0 1,0 0.01,0Z`} fill="#fff" fillOpacity="0.5" fillRule="evenodd" />
                <circle cx="200" cy="200" r="151" fill="#fff" fillOpacity="0.26" />
                <circle cx="200" cy="200" r="161" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="15" />
                <use href={`#${id("design")}`} style={{ fill: "#fff", stroke: "#fff" }} opacity="0.66" />
              </g>
              <g id={id("face")}>
                <path d={outline} fill={`url(#${id("body")})`} />
                <path d={outline} fill="none" style={{ stroke: "var(--wax-deep)" }} strokeOpacity="0.45" strokeWidth="2.5" />
                <circle cx="200" cy="200" r="151" fill={`url(#${id("floor")})`} />
                <circle cx="200" cy="200" r="151" fill="none" stroke={`url(#${id("lip")})`} strokeWidth="3.5" />
                <use href={`#${id("design")}`} filter={`url(#${id("emboss")})`} style={{ fill: "var(--wax-design)", stroke: "var(--wax-design)" }} />
                <g className="seal-shade" clipPath={`url(#${id("clipBlob")})`}>
                  <use href={`#${id("height")}`} filter={`url(#${id("shade")})`} />
                </g>
                <g className="seal-light" clipPath={`url(#${id("clipBlob")})`}>
                  <use href={`#${id("height")}`} filter={`url(#${id("light")})`} />
                </g>
              </g>
            </defs>
          </svg>

          <div className="seal-box">
            <svg className="seal-tape" ref={tapeLayer} viewBox="-400 0 2400 400" aria-hidden="true" focusable="false">
              <defs>
                <path id={id("tl")} ref={tapeL} d={tl} />
                <path id={id("tr")} ref={tapeR} d={tr} />
                <clipPath id={id("cut")}>
                  <path d="M-62,0 L2400,0 L2400,600 L-96,600Z" />
                </clipPath>
              </defs>
              <g ref={tailL} transform="rotate(32 178 296) translate(0 10)">
                <path className="tail" d="M160,296 h36 v122 l-18,-14 l-18,14Z" />
              </g>
              <g ref={tailR} transform="rotate(-27 222 296) translate(0 12)">
                <path className="tail" d="M204,296 h36 v112 l-18,-14 l-18,14Z" />
              </g>
              <g clipPath={`url(#${id("cut")})`}>
                {[id("tl"), id("tr")].map((p) => (
                  <g key={p}>
                    <use href={`#${p}`} className="tape-shadow" filter={`url(#${id("tapeShadow")})`} transform="translate(0 12)" />
                    <use href={`#${p}`} className="tape-base" />
                    <use href={`#${p}`} className="tape-rib" />
                    <use href={`#${p}`} className="tape-sheen" transform="translate(0 -15)" />
                  </g>
                ))}
              </g>
            </svg>

            <div className="seal-face seal-whole" ref={whole} style={{ visibility: "hidden" }}>
              <svg viewBox="-20 -20 440 440" aria-hidden="true" focusable="false">
                <use href={`#${id("face")}`} />
              </svg>
            </div>
            {(["L", "R"] as const).map((side, i) => (
              <div
                key={side}
                className={`seal-face seal-half seal-half-${side}`}
                ref={side === "L" ? halfL : halfR}
                style={{
                  transform: `translate(${(side === "L" ? LEFT : RIGHT).x}%, ${(side === "L" ? LEFT : RIGHT).y}%) rotate(${(side === "L" ? LEFT : RIGHT).r}deg)`,
                }}
              >
                <svg viewBox="-20 -20 440 440" aria-hidden="true" focusable="false">
                  <g clipPath={`url(#${id(`clip${side}`)})`}>
                    <use href={`#${id("face")}`} />
                    <g ref={(el) => void (el && (edges.current[i] = el))} className="seal-edge" clipPath={`url(#${id("clipBlob")})`}>
                      {/* The broken face: the wax's lit interior, lighter and glossy, under a dark lip. */}
                      <path d={crack.d} fill="none" strokeWidth="11" style={{ stroke: "var(--wax-interior)" }} />
                      <path d={crack.d} fill="none" strokeWidth="3" style={{ stroke: "var(--wax-deep)" }} strokeOpacity="0.85" />
                      <path d={crack.d} fill="none" strokeWidth="1.4" style={{ stroke: "var(--wax-sheen)" }} strokeOpacity="0.75" transform={`translate(${side === "L" ? -4.4 : 4.4} 0)`} />
                    </g>
                  </g>
                </svg>
              </div>
            ))}

            <svg className="seal-crack" ref={crackLayer} viewBox="-20 -20 440 440" aria-hidden="true" focusable="false" style={{ opacity: 0 }}>
              <g clipPath={`url(#${id("clipBlob")})`}>
                <path ref={(el) => void (el && (crackMain.current[0] = el))} d={crack.d} pathLength={1} className="crack-core" />
                <path ref={(el) => void (el && (crackMain.current[1] = el))} d={crack.d} pathLength={1} className="crack-lip" transform="translate(1.1 0.9)" />
                <circle ref={glint} r="3.2" className="crack-glint" style={{ opacity: 0 }} />
                {crack.branches.map((b, i) => (
                  <path key={i} ref={(el) => void (el && (branchEls.current[i] = el))} d={b.d} pathLength={1} className="crack-branch" />
                ))}
              </g>
              {crack.crumbs.map((c, i) => (
                <path key={i} ref={(el) => void (el && (crumbEls.current[i] = el))} d={c.d} className="crumb" style={{ opacity: 0 }} />
              ))}
            </svg>
          </div>

          <p className="stage-status" ref={status} aria-hidden="true" style={{ opacity: 0 }} data-phase={phase}>
            {phase === "rewind" && (
              <>
                Replaying {chain} <span className="typed">{block(d.granted.block)}</span> → <span className="typed">{block(d.discharged.block)}</span>
              </>
            )}
            {phase === "sealed" && (
              <>
                <b>In force</b> <span className="typed">{amount(d.granted.amount, dec)} {sym}</span>
              </>
            )}
            {(phase === "used" || phase === "ordered") && (
              <>
                <b>Used once</b> <span className="typed">{amount(afterUse, dec)} {sym}</span> in force ·{" "}
                <b className="typed stage-clock" ref={stageClock}>
                  0.00 s
                </b>
              </>
            )}
          </p>
          <div className="quit" ref={label}>
            <b className="quit-word">
              <span>Quietus est</span>
            </b>
            <span className="quit-terms">
              {spent} · {d.blocks === 0 ? "the same block" : `${num(d.blocks)} block${d.blocks === 1 ? "" : "s"}`} after first use
            </span>
          </div>
        </div>
        <div className="stage-actions">
          <button type="button" className="btn" onClick={() => {
              if (playing) return skip();
              // Bring the seal into view first: the replay is only worth watching where it plays.
              const r = stage.current?.getBoundingClientRect();
              if (r && (r.top < 0 || r.bottom > innerHeight)) stage.current?.scrollIntoView({ block: "center", behavior: env.current.reduce ? "auto" : "smooth" });
              if (env.current.reduce) reducedReplay();
              else play(true);
            }}>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
              {playing ? (
                <path d="M5 4l7 6-7 6zM13 4h2.2v12H13z" fill="currentColor" />
              ) : (
                <path d="M10 3.5a6.5 6.5 0 1 1-6.1 4.3M3.4 3.6v4.6h4.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              )}
            </svg>
            {playing ? "Skip to the end" : `Replay the real ${spent.toLowerCase()}`}
          </button>
          <p className="docket-note">
            The crack runs for the real {crackSeconds === d.seconds ? spent.toLowerCase() : `${crackSeconds.toFixed(1)} s`} between pull and revoke, on {chain}&rsquo;s clock.
          </p>
        </div>
        <p id={id("desc")} className="sr-only">
          {description}
        </p>
      </figure>

      <div className="docket" data-phase={phase}>
        <p className="docket-object">
          The demo wallet <span className="typed">{short(walletAddress)}</span> let spender <span className="typed">{short(d.spender)}</span> take{" "}
          {amount(d.granted.amount, dec)} {sym}
          {testToken ? " (a test token)" : ""}. This is that approval, replayed from chain.
        </p>
        <div className="docket-head">
          <p className="label">
            <span className="long">Allowance left</span>
            <span className="short" aria-hidden="true">
              Allowance left
            </span>
            <span className="docket-to">
              {sym} → <span className="typed">{short(d.spender)}</span>
            </span>
          </p>
          <p className="docket-clock">
            <span className="label">
              <span className="long">Since first use</span>
              <span className="short" aria-hidden="true">
                Since use
              </span>
            </span>
            <b className="typed" ref={clock}>
              {spent}
            </b>
          </p>
        </div>
        <p className={`docket-big typed ${phase === "discharged" ? "is-discharged" : "is-in-force"}`} key={current}>
          {amount(big, dec)}
          <small> {sym}</small>
        </p>
        <ol className="docket-rows">
          {rows.map((r, i) => (
            <li key={r.key} data-state={i === at ? "current" : i < at ? "past" : "future"} data-kind={r.key}>
              <span className="docket-row-label">{r.label}</span>
              <span className="typed docket-row-value">{amount(r.value, dec)}</span>
              <a className="typed docket-row-block" href={txHref(r.tx)} target="_blank" rel="noopener noreferrer">
                {block(r.at)}
                <span className="sr-only"> ({r.label.toLowerCase()} transaction on {chain}, opens the explorer)</span>
              </a>
            </li>
          ))}
        </ol>
        <p className="docket-state" aria-live="off">
          {(phase === "sealed" || phase === "rewind") && (
            <>
              <b className="word-in-force">Sealed</b> in force since {chain} <span className="typed">{block(d.granted.block)}</span>
            </>
          )}
          {phase === "used" && (
            <>
              <b className="word-in-force">Used once</b> {amount(afterUse, dec)} {sym} still in force. Lasna is answering
            </>
          )}
          {phase === "ordered" && (
            <>
              <b className="word-in-force">Used once</b> Lasna <span className="typed">{block(d.ordered[0]?.block ?? 0)}</span> ordered the revoke
            </>
          )}
          {phase === "discharged" && (
            <>
              <b className="word-discharged">Discharged</b> the wallet set its own allowance to 0 at <span className="typed">{block(d.discharged.block)}</span>
            </>
          )}
        </p>
        <div className="stage-caption">
          <span className="stage-terms">
            The wax is impressed with the approval&rsquo;s real terms: {amount(d.granted.amount, dec)} {sym} to{" "}
            <span className="typed">{short(d.spender)}</span>, granted at <span className="typed">{block(d.granted.block)}</span>.{" "}
            <i lang="la">Quietus est</i>: &ldquo;it is discharged&rdquo;.
          </span>
          <span>
            Latest discharge, <time dateTime={isoOf(d.discharged.time)}>{utc(d.discharged.time)}, {utcDate(d.discharged.time)}</time> · seal broken on {chain} at{" "}
            <a className="typed" href={txHref(d.discharged.tx)} target="_blank" rel="noopener noreferrer">
              {block(d.discharged.block)}
              <span className="sr-only"> (the revoke transaction, opens the explorer)</span>
            </a>{" "}
            · read from chain <time dateTime={readAt}>{readAtLabel(readAt)}</time>
          </span>
        </div>
        <p className="sr-only" aria-live="polite">
          {announce}
        </p>
      </div>
    </>
  );

  function reducedReplay() {
    // Reduced motion: the same sequence of states, with fades only, at the same real speed.
    play(false);
  }
}
