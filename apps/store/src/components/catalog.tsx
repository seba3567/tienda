"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Heart, PackageSearch, Search, SlidersHorizontal, X } from "lucide-react";
import { api, categoryLabel, formatMoney } from "@/lib/api";
import { useFavorites } from "@/lib/favorites";
import { ProductCard } from "./product-card";
import { useDialog } from "./ui/use-dialog";
import { EmptyState } from "./ui/empty-state";

const PRICE_PRESETS = [
  { label: "Hasta $15.000", min: "", max: "15000" },
  { label: "$15.000 – $35.000", min: "15000", max: "35000" },
  { label: "Más de $35.000", min: "35000", max: "" },
];

export function Catalog() {
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const category = params.get("category") ?? "";
  const sort = params.get("sort") ?? "";
  const minPrice = params.get("minPrice") ?? "";
  const maxPrice = params.get("maxPrice") ?? "";
  const inStock = params.get("inStock") === "1";
  const onlyPopular = params.get("favorite") === "1";
  const onlySaved = params.get("saved") === "1";

  const [drawerOpen, setDrawerOpen] = useState(false);
  const favIds = useFavorites((s) => s.ids);
  const drawerRef = useDialog<HTMLDivElement>(drawerOpen, () => setDrawerOpen(false));

  // Los inputs y la paginación se reinician cuando cambian los filtros de la URL,
  // sin necesidad de un effect con setState.
  const signature = [q, category, sort, minPrice, maxPrice, inStock, onlyPopular, onlySaved].join("\u0000");
  const [draft, setDraft] = useState({ signature, text: q, min: minPrice, max: maxPrice });
  const currentDraft =
    draft.signature === signature ? draft : { signature, text: q, min: minPrice, max: maxPrice };
  const { text, min: minInput, max: maxInput } = currentDraft;
  const setText = (value: string) => setDraft({ ...currentDraft, text: value });
  const setMinInput = (value: string) => setDraft({ ...currentDraft, min: value });
  const setMaxInput = (value: string) => setDraft({ ...currentDraft, max: value });

  const [pagination, setPagination] = useState({ signature, limit: 24 });
  const limit = pagination.signature === signature ? pagination.limit : 24;
  const setLimit = (next: number | ((value: number) => number)) => {
    const value = typeof next === "function" ? next(limit) : next;
    setPagination({ signature, limit: value });
  };

  const update = (next: Record<string, string>) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    router.replace(`/products?${p.toString()}`);
  };

  const clearAll = () => router.replace("/products");

  const categories = useQuery({ queryKey: ["categories"], queryFn: api.categories, staleTime: 5 * 60_000 });
  const products = useQuery({
    queryKey: ["products", q, category, sort, minPrice, maxPrice, inStock, onlyPopular, limit],
    queryFn: () =>
      api.products({
        q,
        category,
        sort,
        minPrice: Number(minPrice) || undefined,
        maxPrice: Number(maxPrice) || undefined,
        inStock: inStock || undefined,
        favorite: onlyPopular || undefined,
        limit: onlySaved ? 500 : limit,
      }),
  });

  const rawList = products.data?.objects ?? [];
  const list = onlySaved ? rawList.filter((p) => favIds.includes(p.id)) : rawList;
  const total = onlySaved ? list.length : (products.data?.total ?? list.length);
  const hasFilters = Boolean(q || category || minPrice || maxPrice || inStock || onlyPopular || onlySaved);
  const filterCount = [q, category, minPrice, maxPrice, inStock, onlyPopular, onlySaved].filter(Boolean).length;

  const filterPanel = (
    <div className="space-y-6 text-sm">
      <div>
        <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted">Categorías</h3>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => { update({ category: "" }); setDrawerOpen(false); }}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition ${
              !category ? "bg-brand font-semibold text-white" : "hover:bg-bg"
            }`}
          >
            <span>Todas</span>
          </button>
          {(categories.data?.objects ?? []).map((c) => {
            const active = category.toLowerCase() === c.name.toLowerCase();
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => { update({ category: c.name }); setDrawerOpen(false); }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition ${
                  active ? "bg-brand font-semibold text-white" : "hover:bg-bg"
                }`}
              >
                <span>{categoryLabel(c.name)}</span>
                {c.count ? <span className={`text-xs ${active ? "text-white/80" : "text-muted"}`}>{c.count}</span> : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-line pt-5">
        <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted">Precio (CLP)</h3>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {PRICE_PRESETS.map((p) => {
            const active = minPrice === p.min && maxPrice === p.max;
            return (
              <button
                key={p.label}
                type="button"
                aria-pressed={active}
                onClick={() => update({ minPrice: p.min, maxPrice: p.max })}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                  active ? "border-brand bg-brand/10 text-brand" : "border-line hover:border-ink"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <form
          className="grid grid-cols-2 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            update({ minPrice: minInput, maxPrice: maxInput });
            setDrawerOpen(false);
          }}
        >
          <input
            className="input !py-1.5 text-xs"
            type="number"
            min={0}
            placeholder="Mín"
            value={minInput}
            onChange={(e) => setMinInput(e.target.value)}
          />
          <input
            className="input !py-1.5 text-xs"
            type="number"
            min={0}
            placeholder="Máx"
            value={maxInput}
            onChange={(e) => setMaxInput(e.target.value)}
          />
          <button type="submit" className="btn btn-ghost col-span-2 !py-1.5 text-xs">
            Aplicar rango
          </button>
        </form>
      </div>

      <div className="space-y-2 border-t border-line pt-5">
        <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-muted">Disponibilidad y destacados</h3>
        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <input type="checkbox" checked={inStock} onChange={(e) => update({ inStock: e.target.checked ? "1" : "" })} />
          Solo productos en stock
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <input type="checkbox" checked={onlyPopular} onChange={(e) => update({ favorite: e.target.checked ? "1" : "" })} />
          Solo populares
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <input type="checkbox" checked={onlySaved} onChange={(e) => update({ saved: e.target.checked ? "1" : "" })} />
          <Heart className="size-3.5 text-red-500" /> Mis favoritos ({favIds.length})
        </label>
      </div>

      {hasFilters && (
        <button type="button" onClick={clearAll} className="btn btn-ghost w-full !py-2 text-xs">
          Limpiar todos los filtros
        </button>
      )}
    </div>
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
      {/* Sidebar desktop */}
      <aside className="hidden h-fit rounded-3xl border border-line bg-card p-5 lg:sticky lg:top-28 lg:block">
        {filterPanel}
      </aside>

      {/* Drawer móvil */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <div
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="filters-title"
            tabIndex={-1}
            className="pb-safe relative z-10 flex h-full w-80 max-w-[85vw] flex-col overflow-y-auto bg-white p-5 shadow-2xl outline-none"
          >
            <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
              <h2 id="filters-title" className="font-bold">Filtros</h2>
              <button
                aria-label="Cerrar filtros"
                onClick={() => setDrawerOpen(false)}
                className="grid size-9 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink"
              >
                <X className="size-5" />
              </button>
            </div>
            {filterPanel}
          </div>
        </div>
      )}

      <div className="space-y-5">
        {/* Barra superior de búsqueda, filtros móvil y orden */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="btn btn-ghost !py-2 text-sm lg:hidden"
            aria-label={filterCount > 0 ? `Abrir filtros, ${filterCount} activos` : "Abrir filtros"}
          >
            <SlidersHorizontal className="size-4" /> Filtros
            {filterCount > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-brand text-[11px] font-bold text-white">
                {filterCount}
              </span>
            )}
          </button>
          <form
            className="relative min-w-52 flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              update({ q: text });
            }}
          >
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              className="input pl-10"
              placeholder="Buscar en el catálogo…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Buscar en el catálogo"
              enterKeyHint="search"
            />
          </form>
          <select
            className="input !w-auto"
            value={sort}
            onChange={(e) => update({ sort: e.target.value })}
            aria-label="Ordenar productos"
          >
            <option value="">Recomendados</option>
            <option value="featured">Más populares</option>
            <option value="price_asc">Menor precio</option>
            <option value="price_desc">Mayor precio</option>
            <option value="newest">Más nuevos</option>
          </select>
        </div>

        {/* Conteo real + chips de filtros activos */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span aria-live="polite">
            Mostrando <b className="text-ink">{list.length}</b> de <b className="text-ink">{total}</b> productos
          </span>
          {hasFilters && (
            <div className="flex flex-wrap items-center gap-1.5">
              {q && (
                <button onClick={() => update({ q: "" })} className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 font-medium text-brand">
                  “{q}” <X className="size-3" />
                </button>
              )}
              {category && (
                <button onClick={() => update({ category: "" })} className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 font-medium text-brand">
                  {categoryLabel(category)} <X className="size-3" />
                </button>
              )}
              {(minPrice || maxPrice) && (
                <button onClick={() => update({ minPrice: "", maxPrice: "" })} className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 font-medium text-brand">
                  {minPrice ? formatMoney(Number(minPrice)) : "$0"} – {maxPrice ? formatMoney(Number(maxPrice)) : "∞"} <X className="size-3" />
                </button>
              )}
              {inStock && (
                <button onClick={() => update({ inStock: "" })} className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 font-medium text-brand">
                  En stock <X className="size-3" />
                </button>
              )}
              {onlyPopular && (
                <button onClick={() => update({ favorite: "" })} className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 font-medium text-brand">
                  Populares <X className="size-3" />
                </button>
              )}
              {onlySaved && (
                <button onClick={() => update({ saved: "" })} className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 font-medium text-brand">
                  Favoritos <X className="size-3" />
                </button>
              )}
              <button onClick={clearAll} className="ml-1 underline hover:text-ink">Limpiar</button>
            </div>
          )}
        </div>

        {products.isLoading && (
          <div
            className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4"
            aria-busy="true"
            aria-label="Cargando productos"
          >
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="aspect-[3/4] animate-pulse rounded-card bg-line" />
            ))}
          </div>
        )}
        {products.isError && (
          <EmptyState
            icon={PackageSearch}
            title="No pudimos cargar el catálogo"
            description="Revisa tu conexión e inténtalo nuevamente en unos segundos."
            action={
              <button type="button" onClick={() => products.refetch()} className="btn btn-primary">
                Reintentar
              </button>
            }
          />
        )}
        {products.data && list.length === 0 && (
          <EmptyState
            icon={onlySaved ? Heart : PackageSearch}
            title={onlySaved ? "Aún no tienes favoritos" : "No hay productos con esos filtros"}
            description={
              onlySaved
                ? "Toca el corazón en cualquier producto para guardarlo y encontrarlo aquí."
                : "Prueba ampliando el rango de precio o quitando algún filtro."
            }
            action={
              hasFilters ? (
                <button type="button" onClick={clearAll} className="btn btn-primary">
                  Ver todo el catálogo
                </button>
              ) : undefined
            }
          />
        )}

        {list.length > 0 && (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {list.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
          </div>
        )}

        {!onlySaved && list.length < total && (
          <div className="pt-4 text-center">
            <button
              type="button"
              onClick={() => setLimit((n) => n + 24)}
              className="btn btn-ghost"
            >
              Cargar más productos ({total - list.length} restantes)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
