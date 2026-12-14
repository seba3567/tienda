import { Suspense } from "react";
import { Catalog } from "@/components/catalog";

export const metadata = { title: "Catálogo" };

export default function ProductsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-extrabold tracking-tight">Catálogo</h1>
      <Suspense fallback={<p className="text-muted">Cargando…</p>}>
        <Catalog />
      </Suspense>
    </div>
  );
}
