import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ChevronRight, ShieldCheck, Truck, Wallet } from "lucide-react";
import type { Product } from "@freemoney/api";
import { api, applyCampaign, categoryLabel, formatMoney, imageUrl, salePrice } from "@/lib/api";
import { AddToCart } from "@/components/add-to-cart";
import { ProductGallery } from "@/components/product-gallery";
import { ProductTabs } from "@/components/product-tabs";
import { ProductCard } from "@/components/product-card";
import { ShippingCalculator } from "@/components/shipping-calculator";
import { ProductReviews } from "@/components/product-reviews";
import { ProductViewTracker } from "@/components/product-view-tracker";

export const dynamic = "force-dynamic";

async function getProduct(id: string): Promise<Product | null> {
  try {
    return await api.product(id);
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const p = await getProduct((await params).id);
  if (!p) return { title: "Producto no encontrado" };
  return {
    title: p.name,
    description: p.description?.slice(0, 160),
    openGraph: { images: p.images?.slice(0, 1).map((i) => imageUrl(i)!) },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getProduct(id);
  if (!p) notFound();

  const [meta, relatedRes] = await Promise.all([
    api.meta().catch(() => null),
    p.categoryName
      ? api.products({ category: p.categoryName, limit: 8 }).catch(() => ({ objects: [] as Product[] }))
      : Promise.resolve({ objects: [] as Product[] }),
  ]);

  const markup = meta?.defaultMarkup ?? 1.5;
  const currency = meta?.currency ?? "CLP";
  const basePrice = salePrice(p, markup);
  const { final: price, original, discountPct } = applyCampaign(basePrice, meta?.campaign);
  const galleryImages = (p.images ?? []).map((src) => imageUrl(src)!).filter(Boolean);
  const galleryVideos = (p.videos ?? []).map((src) => imageUrl(src)!).filter(Boolean);
  const related = relatedRes.objects.filter((item) => item.id !== p.id).slice(0, 4);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    sku: p.sku,
    image: galleryImages,
    description: p.description,
    offers: {
      "@type": "Offer",
      priceCurrency: currency,
      price,
      availability: p.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Inicio", item: "/" },
      { "@type": "ListItem", position: 2, name: "Catálogo", item: "/products" },
      ...(p.categoryName
        ? [
            {
              "@type": "ListItem",
              position: 3,
              name: categoryLabel(p.categoryName),
              item: `/products?category=${encodeURIComponent(p.categoryName)}`,
            },
          ]
        : []),
      { "@type": "ListItem", position: p.categoryName ? 4 : 3, name: p.name },
    ],
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-28 pt-8 md:pb-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <ProductViewTracker id={p.id} name={p.name} price={price} currency={currency} />

      <nav aria-label="Migas de pan" className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <Link href="/" className="hover:text-ink">Inicio</Link>
        <ChevronRight className="size-3.5" />
        <Link href="/products" className="hover:text-ink">Catálogo</Link>
        {p.categoryName && (
          <>
            <ChevronRight className="size-3.5" />
            <Link href={`/products?category=${encodeURIComponent(p.categoryName)}`} className="hover:text-ink">
              {categoryLabel(p.categoryName)}
            </Link>
          </>
        )}
        <ChevronRight className="size-3.5" />
        <span className="line-clamp-1 text-ink">{p.name}</span>
      </nav>

      <div className="grid gap-10 md:grid-cols-2">
        <ProductGallery images={galleryImages} videos={galleryVideos} name={p.name} discountPct={discountPct} soldOut={p.stock <= 0} />

        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand">{categoryLabel(p.categoryName)}</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight md:text-4xl">{p.name}</h1>

          <div className="mt-4 flex flex-wrap items-baseline gap-3">
            <span className="text-3xl font-black text-brand">{formatMoney(price, currency)}</span>
            {discountPct > 0 && (
              <>
                <span className="text-lg text-muted line-through">{formatMoney(original, currency)}</span>
                <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-bold text-accent">
                  Ahorras {formatMoney(original - price, currency)}
                </span>
              </>
            )}
          </div>

          <p className="mt-1.5 text-xs text-muted">
            Hasta 6 cuotas sin interés de <b className="text-ink">{formatMoney(Math.round(price / 6), currency)}</b> con Mercado Pago
          </p>
          <p className="mt-2 text-sm font-medium text-ok">Pago online seguro · Despacho automático a todo Chile</p>

          <AddToCart product={p} price={price} />
          <ShippingCalculator productId={p.id} price={price} />

          <div className="mt-8 grid grid-cols-3 gap-3 text-center text-xs">
            <div className="rounded-2xl border border-line bg-card p-3">
              <Wallet className="mx-auto mb-1.5 size-5 text-brand" />
              <p className="font-semibold">Pago seguro</p>
            </div>
            <div className="rounded-2xl border border-line bg-card p-3">
              <Truck className="mx-auto mb-1.5 size-5 text-brand" />
              <p className="font-semibold">Todo Chile</p>
            </div>
            <div className="rounded-2xl border border-line bg-card p-3">
              <ShieldCheck className="mx-auto mb-1.5 size-5 text-brand" />
              <p className="font-semibold">Seguimiento</p>
            </div>
          </div>
        </div>
      </div>

      <ProductTabs description={p.description} sku={p.sku} />

      <ProductReviews productId={p.id} />

      {related.length > 0 && (
        <section className="mt-20">
          <div className="mb-6 flex items-end justify-between">
            <h2 className="text-2xl font-extrabold tracking-tight">También te puede interesar</h2>
            {p.categoryName && (
              <Link href={`/products?category=${encodeURIComponent(p.categoryName)}`} className="text-sm font-semibold text-brand">
                Ver más en {categoryLabel(p.categoryName)} →
              </Link>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {related.map((item, i) => (
              <ProductCard key={item.id} product={item} index={i} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
