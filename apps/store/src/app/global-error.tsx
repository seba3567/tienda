"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="es-CL">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#f7f7f5",
          color: "#12141a",
          fontFamily: "system-ui, sans-serif",
          padding: 24,
        }}
      >
        <div style={{ maxWidth: 480, textAlign: "center" }}>
          <p style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1.5, color: "#4f46e5" }}>VELKIO</p>
          <h1 style={{ fontSize: 28, margin: "12px 0 8px" }}>No pudimos cargar la tienda</h1>
          <p style={{ color: "#5f6470", fontSize: 14, lineHeight: 1.6 }}>
            Ocurrió un error inesperado. Intenta recargar la página en unos segundos.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              marginTop: 20,
              border: 0,
              borderRadius: 10,
              background: "#4f46e5",
              color: "#fff",
              padding: "12px 20px",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reintentar
          </button>
        </div>
      </body>
    </html>
  );
}
