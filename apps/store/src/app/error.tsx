"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";

export default function ErrorPage({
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
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <span className="mx-auto mb-5 grid size-14 place-items-center rounded-2xl bg-danger-soft text-danger">
        <AlertTriangle className="size-6" />
      </span>
      <h1 className="text-2xl font-extrabold tracking-tight">Algo salió mal</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">
        No pudimos cargar esta sección. Puedes intentarlo nuevamente o volver al inicio.
      </p>
      {error.digest && <p className="mt-3 text-xs text-muted">Código de error: {error.digest}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => retry()} className="btn btn-primary">
          <RefreshCw className="size-4" /> Reintentar
        </button>
        <Link href="/" className="btn btn-ghost">
          <Home className="size-4" /> Ir al inicio
        </Link>
      </div>
    </div>
  );
}
