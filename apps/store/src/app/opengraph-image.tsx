import { ImageResponse } from "next/og";

export const alt = "Velkio — Compra online con envío a todo Chile";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          position: "relative",
          overflow: "hidden",
          background: "#12141a",
          color: "#ffffff",
          padding: "72px",
        }}
      >
        <div
          style={{
            position: "absolute",
            right: -140,
            top: -140,
            width: 460,
            height: 460,
            borderRadius: 9999,
            background: "#4f46e5",
            opacity: 0.4,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: -100,
            bottom: -180,
            width: 380,
            height: 380,
            borderRadius: 9999,
            background: "#cf3a12",
            opacity: 0.28,
          }}
        />

        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 76,
              height: 76,
              borderRadius: 22,
              background: "#4f46e5",
              fontSize: 42,
              fontWeight: 900,
            }}
          >
            V
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 36, fontWeight: 800, letterSpacing: -1 }}>Velkio</span>
            <span style={{ fontSize: 20, color: "#a7a9b3" }}>Tienda online · Chile</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 76, fontWeight: 900, lineHeight: 1.02, letterSpacing: -3 }}>
            <span>Lo que quieres,</span>
            <span style={{ color: "#a5b4fc" }}>directo a tu puerta.</span>
          </div>
          <span style={{ fontSize: 28, color: "#c9cad1" }}>
            Pago seguro · Despacho automático · Envío a todo Chile
          </span>
        </div>

        <div style={{ display: "flex", gap: 14 }}>
          {["Pago seguro", "Seguimiento en línea", "Envío a todo Chile"].map((label) => (
            <div
              key={label}
              style={{
                display: "flex",
                alignItems: "center",
                border: "1px solid rgba(255,255,255,0.22)",
                borderRadius: 9999,
                padding: "10px 20px",
                fontSize: 20,
                color: "#e8e9ee",
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
