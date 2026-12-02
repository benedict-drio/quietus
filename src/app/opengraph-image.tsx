import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { readLedger } from "@/lib/chain";
import { amount, block, CHAIN_NAME, num } from "@/lib/format";
import site from "@/lib/site.json";

// The link preview on X, Discord and Telegram, and the gallery thumbnail: the same world as the page.
// The thesis beside the latest discharge's broken seal, with its real terms and timing.
export const alt = `${site.name}: ${site.thesis}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const C = {
  leather: "#0f2a1f",
  leatherDeep: "#0a2118",
  parchment: "#f2ecdb",
  dim: "#cbc5ad",
  waxHi: "#ef6a4a",
  wax: "#c9352a",
  waxLo: "#8e1f18",
  tape: "#c9506a",
  gilt: "#e6c06a",
};

export default async function Image() {
  const [display, black] = await Promise.all([
    readFile(join(process.cwd(), "src/app/og-fonts/LibreCaslonDisplay-Regular.ttf")),
    readFile(join(process.cwd(), "src/app/og-fonts/UnifrakturMaguntia-Book.ttf")),
  ]);
  const d = await readLedger()
    .then((l) => l.latest)
    .catch(() => null);
  const terms = d ? `${amount(d.granted.amount, d.token.decimals, 0)} ${d.token.symbol} · ${CHAIN_NAME[d.chain]} ${block(d.discharged.block)}` : "";
  const timing = d ? `${d.seconds === 0 ? "under 1 s" : `${num(d.seconds)} s`} · ${num(d.blocks)} blocks after first use` : "";

  const half = (side: "l" | "r") => (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: side === "l" ? 0 : 150,
        width: 150,
        height: 300,
        overflow: "hidden",
        display: "flex",
        transform: side === "l" ? "translate(-34px, 10px) rotate(-7deg)" : "translate(34px, 14px) rotate(6deg)",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: side === "l" ? 0 : -150,
          width: 300,
          height: 300,
          borderRadius: 150,
          background: `radial-gradient(circle at 36% 30%, ${C.waxHi}, ${C.wax} 55%, ${C.waxLo})`,
          boxShadow: "0 18px 30px rgba(0,0,0,0.55)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: 220,
            height: 220,
            borderRadius: 110,
            border: `5px solid ${C.waxLo}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "Black",
            fontSize: 140,
            color: C.waxLo,
            lineHeight: 1,
            paddingTop: 10,
          }}
        >
          Q
        </div>
      </div>
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: C.leather, color: C.parchment, position: "relative" }}>
        <div style={{ position: "absolute", left: 640, top: 262, width: 700, height: 44, background: C.tape, transform: "rotate(-4deg)", display: "flex" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "60px 0 56px 72px", width: 640 }}>
          <div style={{ fontFamily: "Black", fontSize: 46 }}>{site.name}</div>
          <div style={{ fontFamily: "Display", fontSize: 54, lineHeight: 1.08, letterSpacing: -0.5 }}>{site.thesis}</div>
          <div style={{ fontFamily: "Display", fontSize: 24, color: C.dim }}>Every value read from Base Sepolia, Unichain Sepolia and Reactive Lasna</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: 560, paddingTop: 10 }}>
          <div style={{ position: "relative", width: 300, height: 300, display: "flex" }}>
            {half("l")}
            {half("r")}
          </div>
          {d && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 26 }}>
              <div
                style={{
                  fontFamily: "Black",
                  fontSize: 52,
                  color: C.gilt,
                  background: C.leatherDeep,
                  padding: "4px 26px 10px",
                  borderTop: `2px solid ${C.gilt}`,
                  borderBottom: `2px solid ${C.gilt}`,
                }}
              >
                Quietus est
              </div>
              <div style={{ fontFamily: "Display", fontSize: 22, color: C.gilt, marginTop: 14 }}>{timing}</div>
              <div style={{ fontFamily: "Display", fontSize: 20, color: C.dim, marginTop: 6 }}>{terms}</div>
            </div>
          )}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Display", data: display, style: "normal", weight: 400 },
        { name: "Black", data: black, style: "normal", weight: 400 },
      ],
    },
  );
}
