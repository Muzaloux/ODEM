import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "ETS ODEM — business supply and distribution in Douala, Cameroon";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const runtime = "nodejs";

const logoBytes = await readFile(join(process.cwd(), "src/odemlogo.png"));
const logoData = `data:image/png;base64,${logoBytes.toString("base64")}`;

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        gap: 58,
        padding: 72,
        color: "#ffffff",
        background: "linear-gradient(135deg, #123b35 0%, #18394d 100%)",
        fontFamily: "Arial, Helvetica, sans-serif",
      }}
    >
      <div
        style={{
          width: 430,
          height: 430,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 22,
          borderRadius: 28,
          background: "#ffffff",
        }}
      >
        <img src={logoData} width={386} height={376} alt="" style={{ objectFit: "contain" }} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
        <div style={{ color: "#d8bd86", fontSize: 22, fontWeight: 700, letterSpacing: 4 }}>
          ETS ODEM · DOUALA, CAMEROON
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 30, fontSize: 58, lineHeight: 1.12, fontWeight: 700, letterSpacing: -1 }}>
          Business supply<br />&amp; distribution
        </div>
        <div style={{ width: 84, height: 5, marginTop: 32, background: "#c6a66b" }} />
        <div style={{ display: "flex", flexDirection: "column", marginTop: 24, color: "#e2ebe8", fontSize: 25, lineHeight: 1.35 }}>
          A reliable sourcing partner<br />for your business.
        </div>
      </div>
    </div>,
    size,
  );
}
