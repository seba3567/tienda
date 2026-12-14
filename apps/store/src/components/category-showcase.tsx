"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Car, CookingPot, Dumbbell, Smartphone, Sparkles } from "lucide-react";
import type { Product } from "@freemoney/api";
import { categoryLabel } from "@/lib/api";
import { ProductCard } from "./product-card";

const ICONS: Record<string, typeof Car> = {
  deporte: Dumbbell,
  autos: Car,
  menaje: CookingPot,
  tecnologia: Smartphone,
};

export function CategoryShowcase({ products }: { products: Product[] }) {
  const tabs = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const p of products) {
      const name = p.categoryName?.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const prev = counts.get(key);
      counts.set(key, { name: prev?.name ?? name, count: (prev?.count ?? 0) + 1 });
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 6)
      .map(([key, v]) => ({ key, name: v.name, icon: ICONS[key] ?? Sparkles }));
  }, [products]);

  const [selected, setSelected] = useState<string>("");
  const active = tabs.some((t) => t.key === selected) ? selected : (tabs[0]?.key ?? "");
  const activeTab = tabs.find((t) => t.key === active);
  const filtered = products.filter((p) => p.categoryName?.trim().toLowerCase() === active).slice(0, 4);

  if (tabs.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 pt-20">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight">Explora por tipo</h2>
          <p className="text-sm text-muted">Selecciona una categoría para ver sus productos.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tabs.map(({ key, name, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setSelected(key)}
              className={`btn !px-4 !py-2 text-sm ${active === key ? "btn-primary" : "btn-ghost"}`}
            >
              <Icon className="size-4" /> {categoryLabel(name)}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {filtered.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
      </div>

      {activeTab && (
        <div className="mt-6 text-center">
          <Link href={`/products?category=${encodeURIComponent(activeTab.name)}`} className="btn btn-ghost">
            Ver todo en {categoryLabel(activeTab.name)} →
          </Link>
        </div>
      )}
    </section>
  );
}
