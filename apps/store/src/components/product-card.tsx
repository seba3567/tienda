"use client";

import Image from "next/image";
import Link from "next/link";
import { useSyncExternalStore, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Eye, Heart, ShoppingBag, Truck } from "lucide-react";
import type { Product } from "@freemoney/api";
import { applyCampaign, categoryLabel, formatMoney, imageUrl, salePrice } from "@/lib/api";
import { track } from "@/lib/analytics";
import { useCart } from "@/lib/cart";
import { useFavorites } from "@/lib/favorites";
import { useMeta } from "./providers";
import { QuickViewModal } from "./quick-view-modal";

const noop = () => () => {};

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const { currency, defaultMarkup, campaign, freeShippingMin = 0 } = useMeta();
  const add = useCart((s) => s.add);
  const { ids, toggle } = useFavorites();
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [quickOpen, setQuickOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const shouldReduce = mounted && reduceMotion;

  const base = salePrice(product, defaultMarkup);
  const { final: price, original, discountPct } = applyCampaign(base, campaign);
  const variantCount = product.variants?.length ?? 0;
  const variant = variantCount === 1 ? product.variants?.[0] : undefined;
  const needsVariant = variantCount > 1;
  const soldOut = product.stock <= 0;
  const lowStock = !soldOut && product.stock <= 5;
  const freeShip = !soldOut && freeShippingMin > 0 && price >= freeShippingMin;
  const isFav = mounted && ids.includes(product.id);

  return (
    <>
      <motion.article
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ delay: shouldReduce ? 0 : Math.min(index, 8) * 0.04, duration: shouldReduce ? 0 : 0.35 }}
        className="group flex flex-col overflow-hidden rounded-card border border-line bg-card transition-shadow hover:shadow-float"
      >
        <div className="relative aspect-square overflow-hidden bg-bg">
          <Link href={`/products/${product.id}`} className="relative block size-full">
            {product.images?.[0] && (
              <Image
                src={imageUrl(product.images[0])!}
                alt={product.name}
                fill
                sizes="(max-width: 768px) 50vw, 25vw"
                className="object-cover transition-transform duration-500 group-hover:scale-105"
              />
            )}
          </Link>
          <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-wrap gap-1">
            {soldOut && <span className="rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-semibold text-white">Agotado</span>}
            {!soldOut && discountPct > 0 && (
              <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-white">-{discountPct}%</span>
            )}
            {freeShip && (
              <span className="inline-flex items-center gap-1 rounded-full bg-ok px-2 py-0.5 text-[11px] font-semibold text-white">
                <Truck className="size-3" /> Envío gratis
              </span>
            )}
            {lowStock && (
              <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white">Últimas {product.stock}</span>
            )}
          </div>
          <div className="absolute right-2.5 top-2.5 flex flex-col gap-1.5">
            <button
              type="button"
              aria-label={isFav ? "Quitar de favoritos" : "Guardar en favoritos"}
              aria-pressed={isFav}
              onClick={() => toggle(product.id)}
              className={`grid size-8 place-items-center rounded-full bg-white/90 shadow-sm transition hover:scale-105 ${isFav ? "text-red-500" : "text-ink"}`}
            >
              <Heart className="size-4" fill={isFav ? "currentColor" : "none"} />
            </button>
            <button
              type="button"
              aria-label={`Vista rápida de ${product.name}`}
              onClick={() => setQuickOpen(true)}
              className="grid size-8 place-items-center rounded-full bg-white/90 text-ink opacity-100 shadow-sm transition hover:scale-105 focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100"
            >
              <Eye className="size-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between space-y-2 p-3.5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{categoryLabel(product.categoryName)}</p>
            <Link href={`/products/${product.id}`} className="mt-0.5 line-clamp-2 min-h-10 text-sm font-semibold leading-snug hover:text-brand">
              {product.name}
            </Link>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-1.5">
                <span className="text-lg font-extrabold">{formatMoney(price, currency)}</span>
                {discountPct > 0 && (
                  <span className="text-xs text-muted line-through">{formatMoney(original, currency)}</span>
                )}
              </div>
              <button
                disabled={soldOut}
                aria-label={
                  needsVariant
                    ? `Elegir variante de ${product.name}`
                    : `Agregar ${product.name} al carrito`
                }
                title={needsVariant ? "Elegir variante" : "Agregar al carrito"}
                onClick={() => {
                  if (needsVariant) {
                    setQuickOpen(true);
                    return;
                  }
                  add({
                    productId: product.id,
                    variantId: variant?.id,
                    name: product.name,
                    image: imageUrl(product.images?.[0]),
                    price,
                    maxStock: variant?.stock ?? product.stock,
                  });
                  track("add_to_cart", {
                    item_id: product.id,
                    item_name: product.name,
                    price,
                    currency,
                    quantity: 1,
                  });
                }}
                className="btn btn-primary !p-2.5"
              >
                <ShoppingBag className="size-4" />
              </button>
            </div>
            <p className="text-[11px] text-muted">6x {formatMoney(Math.round(price / 6), currency)} sin interés</p>
          </div>
        </div>
      </motion.article>
      {quickOpen && <QuickViewModal product={product} onClose={() => setQuickOpen(false)} />}
    </>
  );
}
