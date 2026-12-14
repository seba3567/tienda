"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ShoppingBag, Truck, X } from "lucide-react";
import type { Product } from "@freemoney/api";
import { applyCampaign, categoryLabel, formatMoney, imageUrl, salePrice } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { useMeta } from "./providers";
import { useDialog } from "./ui/use-dialog";

export function QuickViewModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { currency, defaultMarkup, campaign, freeShippingMin = 0 } = useMeta();
  const add = useCart((s) => s.add);
  const [variantId, setVariantId] = useState<string>("");
  const panelRef = useDialog<HTMLDivElement>(Boolean(product), onClose);

  if (!product) return null;

  const base = salePrice(product, defaultMarkup);
  const { final: price, original, discountPct } = applyCampaign(base, campaign);
  const variants = product.variants ?? [];
  const selectedVariant = variants.find((v) => v.id === variantId) ?? (variants.length === 1 ? variants[0] : undefined);
  const stock = selectedVariant?.stock ?? product.stock;
  const soldOut = stock <= 0;
  const freeShip = freeShippingMin > 0 && price >= freeShippingMin;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-xs" onClick={onClose}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-view-title"
        tabIndex={-1}
        className="relative grid w-full max-w-2xl overflow-hidden rounded-panel bg-white shadow-2xl outline-none md:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          aria-label="Cerrar vista rápida"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 rounded-full bg-white/90 p-2 shadow hover:bg-white"
        >
          <X className="size-4" />
        </button>

        <div className="relative aspect-square bg-bg">
          {product.images?.[0] && (
            <Image src={imageUrl(product.images[0])!} alt={product.name} fill sizes="400px" className="object-cover" />
          )}
        </div>

        <div className="flex flex-col justify-between p-6">
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand">{categoryLabel(product.categoryName)}</p>
            <h3 id="quick-view-title" className="text-xl font-extrabold leading-tight">{product.name}</h3>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-black text-brand">{formatMoney(price, currency)}</span>
              {discountPct > 0 && <span className="text-sm text-muted line-through">{formatMoney(original, currency)}</span>}
            </div>
            <p className="text-xs text-muted">Hasta 6 cuotas de {formatMoney(Math.round(price / 6), currency)} con Mercado Pago</p>
            {freeShip && (
              <p className="inline-flex items-center gap-1 rounded-full bg-ok/10 px-2.5 py-1 text-xs font-semibold text-ok">
                <Truck className="size-3.5" /> Envío gratis incluido
              </p>
            )}
            <p className="line-clamp-4 text-sm text-muted">{product.description}</p>

            {variants.length > 1 && (
              <div className="pt-1">
                <p className="mb-1.5 text-xs font-semibold text-ink">Variante</p>
                <div className="flex flex-wrap gap-1.5">
                  {variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      disabled={v.stock <= 0}
                      onClick={() => setVariantId(v.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium ${
                        selectedVariant?.id === v.id ? "border-brand bg-brand/10 text-brand" : "border-line"
                      } ${v.stock <= 0 ? "opacity-40" : ""}`}
                    >
                      {v.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 space-y-2">
            <button
              disabled={soldOut}
              onClick={() => {
                add({
                  productId: product.id,
                  variantId: selectedVariant?.id,
                  name: product.name,
                  image: imageUrl(product.images?.[0]),
                  price,
                  maxStock: stock,
                });
                onClose();
              }}
              className="btn btn-primary w-full"
            >
              <ShoppingBag className="size-4" /> {soldOut ? "Agotado" : "Agregar al carrito"}
            </button>
            <Link href={`/products/${product.id}`} onClick={onClose} className="btn btn-ghost w-full text-xs">
              Ver ficha completa →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
