import { ImageResponse } from "next/og";

const SIZE = { width: 1080, height: 1350 };
// Short cache: a card changes when the result or the points change.
const HEADERS = { "Cache-Control": "public, max-age=300, s-maxage=300" };

type Box = { label: string; value: string; strong: boolean };

export function card(input: { top: string; title: string[]; note: string; boxes: Box[]; bottom: string;
  logo?: string | null; rows?: [string, string][]; footer?: string; photo?: string | null;
}) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#07080b", color: "#f8fafc" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", fontSize: 56, fontWeight: 700 }}>
              <span>Kapiira</span>
              <span style={{ color: "#34d399" }}>IQ</span>
            </div>
            {input.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={input.logo} alt="" width={260} height={130} style={{ objectFit: "contain", background: "#ffffff", borderRadius: 16 }} />
            ) : null}
          </div>
          <div style={{ display: "flex", marginTop: 12, fontSize: 36, color: "#94a3b8" }}>{input.top}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          {input.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={input.photo} alt="" width={320} height={320} style={{ borderRadius: 32, marginBottom: 24 }} />
          ) : null}
          {input.title.map((line, i) => (
            <div key={i} style={{ display: "flex", fontSize: 84, fontWeight: 700, lineHeight: 1.2 }}>{line}</div>
          ))}
          <div style={{ display: "flex", marginTop: 24, fontSize: 40, color: "#34d399" }}>{input.note}</div>
        </div>

        {input.rows ? (
          <div style={{ display: "flex", flexDirection: "column", fontSize: 34 }}>
            {input.rows.map(([label, value]) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "2px solid #151a23" }}>
                <span>{label}</span>
                <span style={{ fontWeight: 700 }}>{value}</span>
              </div>
            ))}
          </div>
        ) : null}

        <div style={{ display: "flex", justifyContent: "space-between" }}>
          {input.boxes.map((box) => (
            <div key={box.label} style={{ display: "flex", flexDirection: "column", alignItems: "center", flexGrow: 1, flexBasis: 0, margin: 8, padding: "36px 8px", borderRadius: 32, background: box.strong ? "#059669" : "#151a23" }}>
              <div style={{ display: "flex", fontSize: 34 }}>{box.label}</div>
              <div style={{ display: "flex", marginTop: 8, fontSize: 80, fontWeight: 700 }}>{box.value}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", fontSize: 32, color: "#94a3b8" }}>
          <div style={{ display: "flex", color: "#f8fafc" }}>{input.bottom}</div>
          <div style={{ display: "flex", marginTop: 8 }}>{input.footer ?? "18+. Statistical estimates, not betting advice."}</div>
        </div>
      </div>
    ),
    { ...SIZE, headers: HEADERS },
  );
}
