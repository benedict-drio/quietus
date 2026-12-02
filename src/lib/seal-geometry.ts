// The seal's shape, drawn in a 400 x 400 space centred on (200, 200).
// Every seal is poured and broken differently: the outline is seeded by the approval's tx hash and the
// fracture by the revoke's, so the same discharge always breaks the same way, on server and client.

export type Pt = [number, number];

function rng(hex: string) {
  let h = 2166136261;
  for (let i = 2; i < hex.length; i++) h = Math.imul(h ^ hex.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** A closed, smooth path through points (Catmull-Rom as cubic Béziers). */
function smoothClosed(pts: Pt[]) {
  const n = pts.length;
  let d = `M${r1(pts[0][0])},${r1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${r1(c1[0])},${r1(c1[1])} ${r1(c2[0])},${r1(c2[1])} ${r1(p2[0])},${r1(p2[1])}`;
  }
  return `${d}Z`;
}

/** The poured wax: a disc whose rim spread unevenly when the matrix pressed down. */
export function waxOutline(seed: string, radius = 178) {
  const rand = rng(seed);
  const a = rand() * 6.28, b = rand() * 6.28, c = rand() * 6.28;
  const pts: Pt[] = [];
  const N = 44;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    const r = radius + 6 * Math.sin(3 * t + a) + 4 * Math.sin(5 * t + b) + 2.4 * Math.sin(9 * t + c) + (rand() - 0.5) * 4.5;
    pts.push([200 + r * Math.cos(t), 200 + r * Math.sin(t)]);
  }
  return smoothClosed(pts);
}

export type Fracture = {
  /** The main fracture, top to bottom. */
  line: Pt[];
  d: string;
  /** Clip regions for each half. */
  left: string;
  right: string;
  /** Hairline branches: where they leave the main line (0..1 along it) and their path. */
  branches: { at: number; d: string }[];
  /** Where each vertex sits along the line, 0..1, for a crack that runs in jerks. */
  stops: number[];
  /** Small fragments that fall from the break. */
  crumbs: { x: number; y: number; d: string; vx: number; vy: number; spin: number }[];
};

export function fracture(seed: string): Fracture {
  const rand = rng(seed);
  const line: Pt[] = [];
  const N = 11;
  let x = 196 + (rand() - 0.5) * 16;
  for (let i = 0; i <= N; i++) {
    const y = 14 + (372 * i) / N + (i > 0 && i < N ? (rand() - 0.5) * 18 : 0);
    if (i > 0) x += (rand() - 0.5) * 46 + (200 - x) * 0.35; // wander, pulled back towards the middle
    line.push([r1(x), r1(y)]);
  }
  const d = line.map((p, i) => `${i ? "L" : "M"}${p[0]},${p[1]}`).join("");
  const seg = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]));
  const total = seg.reduce((s, v) => s + v, 0);
  const stops = [0];
  seg.reduce((acc, v) => (stops.push((acc + v) / total), acc + v), 0);

  const path = line.map((p) => `${p[0]},${p[1]}`).join(" L");
  const left = `M-80,-80 L${line[0][0]},-80 L${path} L${line[N][0]},480 L-80,480Z`;
  const right = `M480,-80 L${line[0][0]},-80 L${path} L${line[N][0]},480 L480,480Z`;

  const branches = [2, 4, 7, 9].map((vi, k) => {
    const [bx, by] = line[vi];
    const dir = k % 2 ? 1 : -1;
    let px = bx, py = by;
    let bd = `M${bx},${by}`;
    const steps = 2 + Math.floor(rand() * 2);
    for (let s = 0; s < steps; s++) {
      px += dir * (10 + rand() * 16);
      py += (rand() - 0.3) * 18;
      bd += `L${r1(px)},${r1(py)}`;
    }
    return { at: stops[vi], d: bd };
  });

  const crumbs = Array.from({ length: 7 }, (_, i) => {
    const v = line[4 + Math.floor(rand() * 6)];
    const s = 2.5 + rand() * 4;
    const pts: Pt[] = [0, 1, 2, 3].map((j) => {
      const t = (j / 4) * Math.PI * 2 + rand() * 0.8;
      return [r1(Math.cos(t) * s * (0.6 + rand() * 0.6)), r1(Math.sin(t) * s * (0.6 + rand() * 0.6))];
    });
    return {
      x: v[0] + (rand() - 0.5) * 8,
      y: v[1],
      d: `M${pts.map((p) => p.join(",")).join("L")}Z`,
      vx: (i % 2 ? 1 : -1) * (30 + rand() * 90),
      vy: -60 - rand() * 120,
      spin: (rand() - 0.5) * 900,
    };
  });

  return { line, d, left, right, branches, stops, crumbs };
}

/** Beads around the inner ring of the matrix. */
export function beads(r: number, n: number) {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [r1(200 + r * Math.cos(t)), r1(200 + r * Math.sin(t))] as Pt;
  });
}
