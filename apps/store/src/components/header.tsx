"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, PackageSearch, Search, ShoppingBag, Truck, UserRound, X } from "lucide-react";
import { api, applyCampaign, categoryLabel, formatMoney, imageUrl, salePrice } from "@/lib/api";
import { cartCount, useCart } from "@/lib/cart";
import { track } from "@/lib/analytics";
import { useSession } from "@/lib/session";
import { useMeta } from "./providers";
import { BrandLogo } from "./brand-logo";
import { CampaignBanner } from "./campaign-banner";

const subscribeNoop = () => () => {};

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function Header() {
  const meta = useMeta();
  const router = useRouter();
  const { customer } = useSession();
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [focused, setFocused] = useState(false);
  const [mobileSearch, setMobileSearch] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const searchRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const lines = useCart((s) => s.lines);
  const setOpen = useCart((s) => s.setOpen);
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const count = mounted ? cartCount(lines) : 0;

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 220);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current?.contains(target) || mobileSearchRef.current?.contains(target)) return;
      setFocused(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => {
    if (!mobileSearch) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileSearch(false);
    };
    document.addEventListener("keydown", onKey);
    const timer = window.setTimeout(() => mobileInputRef.current?.focus(), 40);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [mobileSearch]);

  const cats = useQuery({
    queryKey: ["categories"],
    queryFn: api.categories,
    staleTime: 5 * 60_000,
  });
  const liveSearch = useQuery({
    queryKey: ["live-search", debouncedQ],
    queryFn: () => api.products({ q: debouncedQ, limit: 6 }),
    enabled: debouncedQ.length >= 2,
    staleTime: 30_000,
  });

  const navCats = cats.data?.objects ?? [];
  const results = liveSearch.data?.objects ?? [];
  const showDropdown = focused && debouncedQ.length >= 2;
  const currentActive = activeIndex >= 0 && activeIndex < results.length ? activeIndex : -1;
  const selectedResult = currentActive >= 0 ? results[currentActive] : undefined;

  const closeSearch = () => {
    setFocused(false);
    setMobileSearch(false);
    setActiveIndex(-1);
  };

  const goToResults = () => {
    const term = q.trim();
    if (term) track("search", { search_term: term });
    closeSearch();
    router.push(term ? `/products?q=${encodeURIComponent(term)}` : "/products");
  };

  const clearSearch = (input: HTMLInputElement | null) => {
    setQ("");
    setActiveIndex(-1);
    input?.focus();
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeSearch();
      event.currentTarget.blur();
      return;
    }
    if (!showDropdown || results.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (index <= 0 ? results.length - 1 : index - 1));
    } else if (event.key === "Enter" && selectedResult) {
      event.preventDefault();
      closeSearch();
      router.push(`/products/${selectedResult.id}`);
    }
  };

  const searchResults = (prefix: "desktop" | "mobile") => (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-float">
      {liveSearch.isFetching && results.length === 0 && (
        <p className="p-4 text-xs text-muted" role="status">
          Buscando…
        </p>
      )}
      {liveSearch.isError && (
        <div className="flex items-center justify-between gap-3 p-4 text-xs text-danger" role="alert">
          <span>No pudimos buscar. Revisa tu conexión.</span>
          <button type="button" onClick={() => liveSearch.refetch()} className="font-semibold underline">
            Reintentar
          </button>
        </div>
      )}
      {!liveSearch.isFetching && !liveSearch.isError && results.length === 0 && (
        <p className="p-4 text-xs text-muted" role="status">
          Sin resultados para “{debouncedQ}”. Prueba con otra palabra o explora las categorías.
        </p>
      )}
      {results.length > 0 && (
        <div role="listbox" id={`${prefix}-search-listbox`} aria-label="Resultados de búsqueda">
          {results.map((p, index) => {
            const { final } = applyCampaign(salePrice(p, meta.defaultMarkup), meta.campaign);
            const active = index === currentActive;
            return (
              <Link
                key={p.id}
                href={`/products/${p.id}`}
                id={`${prefix}-search-option-${p.id}`}
                role="option"
                aria-selected={active}
                tabIndex={-1}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={closeSearch}
                className={`flex items-center gap-3 border-b border-line/60 px-3.5 py-2.5 last:border-0 ${
                  active ? "bg-bg" : "hover:bg-bg"
                }`}
              >
                <div className="relative size-11 shrink-0 overflow-hidden rounded-lg bg-bg">
                  {p.images?.[0] && (
                    <Image src={imageUrl(p.images[0])!} alt="" fill sizes="44px" className="object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{p.name}</p>
                  <p className="text-xs text-muted">
                    {categoryLabel(p.categoryName)} · {p.stock > 0 ? "En stock" : "Agotado"}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-extrabold text-brand">
                  {formatMoney(final, meta.currency)}
                </span>
              </Link>
            );
          })}
        </div>
      )}
      {results.length > 0 && (
        <Link
          href={`/products?q=${encodeURIComponent(debouncedQ)}`}
          onClick={closeSearch}
          className="flex items-center justify-center gap-1.5 bg-bg px-4 py-2.5 text-center text-xs font-semibold text-brand hover:underline"
        >
          Ver todos los resultados ({liveSearch.data?.total ?? results.length})
          <ArrowRight className="size-3.5" />
        </Link>
      )}
    </div>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur">
      {meta.campaign ? (
        <CampaignBanner />
      ) : (
        <div className="bg-ink px-4 py-1.5 text-center text-[11px] font-medium text-white sm:text-xs">
          <Truck className="mr-1 inline size-3.5" /> Pago online seguro · Envío a todo Chile
        </div>
      )}

      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
        <Link href="/" aria-label={`${meta.store.name} — Inicio`} className="shrink-0" onClick={closeSearch}>
          <BrandLogo name={meta.store.name} />
        </Link>

        <div ref={searchRef} className="relative mx-auto hidden w-full max-w-xl md:block">
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              goToResults();
            }}
          >
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              ref={desktopInputRef}
              value={q}
              onFocus={() => setFocused(true)}
              onChange={(e) => {
                setQ(e.target.value);
                setActiveIndex(-1);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Buscar productos, categorías o SKU…"
              aria-label="Buscar productos"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={showDropdown}
              aria-controls={showDropdown && results.length > 0 ? "desktop-search-listbox" : undefined}
              aria-activedescendant={
                showDropdown && selectedResult ? `desktop-search-option-${selectedResult.id}` : undefined
              }
              enterKeyHint="search"
              autoComplete="off"
              className="input rounded-field pl-10 pr-10"
            />
            {q && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => clearSearch(desktopInputRef.current)}
                className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink"
              >
                <X className="size-4" />
              </button>
            )}
          </form>

          {showDropdown && <div className="absolute left-0 right-0 top-full z-40 mt-2">{searchResults("desktop")}</div>}
        </div>

        <nav aria-label="Navegación principal" className="ml-auto flex items-center gap-1 md:gap-4">
          <Link href="/products" className="hidden text-sm font-medium hover:text-brand md:inline" onClick={closeSearch}>
            Catálogo
          </Link>
          <Link href="/tracking" className="hidden text-sm font-medium hover:text-brand lg:inline" onClick={closeSearch}>
            Seguimiento
          </Link>

          <button
            type="button"
            aria-label="Abrir búsqueda"
            aria-expanded={mobileSearch}
            onClick={() => setMobileSearch((v) => !v)}
            className="grid size-10 place-items-center rounded-field border border-line bg-white text-ink hover:border-ink md:hidden"
          >
            {mobileSearch ? <X className="size-5" /> : <Search className="size-5" />}
          </button>

          <Link
            href="/tracking"
            aria-label="Seguimiento de pedido"
            className="grid size-10 place-items-center rounded-field border border-line bg-white text-ink hover:border-ink lg:hidden"
            onClick={closeSearch}
          >
            <PackageSearch className="size-5" />
          </Link>

          <Link
            href="/cuenta"
            aria-label={customer ? `Mi cuenta de ${customer.name}` : "Ingresar a mi cuenta"}
            title={customer ? "Mi cuenta" : "Ingresar"}
            onClick={closeSearch}
            className="grid size-10 place-items-center rounded-field border border-line bg-white text-ink hover:border-ink"
          >
            {customer ? (
              <span className="grid size-7 place-items-center rounded-full bg-brand text-[11px] font-bold text-white">
                {initials(customer.name)}
              </span>
            ) : (
              <UserRound className="size-5" />
            )}
          </Link>

          <button
            aria-label={count > 0 ? `Abrir carrito, ${count} productos` : "Abrir carrito"}
            onClick={() => setOpen(true)}
            className="relative grid size-10 place-items-center rounded-field border border-line bg-white text-ink hover:border-ink"
          >
            <ShoppingBag className="size-5" />
            {count > 0 && (
              <span className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-white">
                {count}
              </span>
            )}
          </button>
        </nav>
      </div>

      {mobileSearch && (
        <div ref={mobileSearchRef} className="border-t border-line bg-card px-4 py-3 md:hidden">
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              goToResults();
            }}
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                ref={mobileInputRef}
                value={q}
                onFocus={() => setFocused(true)}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActiveIndex(-1);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Buscar productos…"
                aria-label="Buscar productos"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={showDropdown}
                aria-controls={showDropdown && results.length > 0 ? "mobile-search-listbox" : undefined}
                aria-activedescendant={
                  showDropdown && selectedResult ? `mobile-search-option-${selectedResult.id}` : undefined
                }
                enterKeyHint="search"
                autoComplete="off"
                className="input pl-10 pr-10"
              />
              {q && (
                <button
                  type="button"
                  aria-label="Limpiar búsqueda"
                  onClick={() => clearSearch(mobileInputRef.current)}
                  className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </form>
          <div className="mt-2">
            {showDropdown ? (
              searchResults("mobile")
            ) : (
              <p className="px-1 text-xs text-muted">Escribe al menos 2 caracteres para buscar en el catálogo.</p>
            )}
          </div>
        </div>
      )}

      {navCats.length > 0 && (
        <div className="border-t border-line/60 bg-bg/70">
          <nav
            aria-label="Categorías"
            className="scrollbar-none mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 py-1.5 text-xs font-medium"
          >
            <Link href="/products" className="shrink-0 rounded-full px-3 py-1 text-muted hover:bg-card hover:text-ink" onClick={closeSearch}>
              Todo
            </Link>
            {navCats.map((c) => (
              <Link
                key={c.id}
                href={`/products?category=${encodeURIComponent(c.name)}`}
                className="shrink-0 rounded-full px-3 py-1 text-muted hover:bg-card hover:text-brand"
                onClick={closeSearch}
              >
                {categoryLabel(c.name)}
                {c.count ? <span className="ml-1 opacity-60">({c.count})</span> : null}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
