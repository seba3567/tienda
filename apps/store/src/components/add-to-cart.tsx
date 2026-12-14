"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Minus, Plus, Share2, ShoppingBag, Zap } from "lucide-react";
import type { Product } from "@freemoney/api";
import { useCart } from "@/lib/cart";
import { formatMoney, imageUrl } from "@/lib/api";
import { track } from "@/lib/analytics";
import { useMeta } from "./providers";

export function AddToCart({ product, price }: { product: Product; price: number }) {
  const router = useRouter();
  const { currency } = useMeta();
  const add = useCart((s) => s.add);
  const setOpen = useCart((s) => s.setOpen);
  const variants = product.variants ?? [];
  const [variantId, setVariantId] = useState(variants.length === 1 ? variants[0].id : "");
  const [qty, setQty] = useState(1);
  const [copied, setCopied] = useState(false);

  const variant = variants.find((v) => v.id === variantId);
  const needsVariant = variants.length > 1 && !variant;
  const stock = variant?.stock ?? product.stock;
  const soldOut = stock <= 0;

  const payload = {
    productId: product.id,
    variantId: variant?.id,
    name: variant ? `${product.name} — ${variant.name}` : product.name,
    image: imageUrl(product.images?.[0]),
    price,
    maxStock: stock,
  };

  const trackAdd = () =>
    track("add_to_cart", {
      item_id: product.id,
      item_name: payload.name,
      price,
      currency,
      quantity: qty,
    });

  const handleShare = async () => {    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: product.name, url });
        return;
      } catch {}
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <div className="mt-6 space-y-4">
        {variants.length > 1 && (
          <div>
            <p className="mb-2 text-sm font-semibold">Variante</p>
            <div className="flex flex-wrap gap-2">
              {variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  disabled={v.stock <= 0}
                  onClick={() => setVariantId(v.id)}
                  className={`btn !py-2 text-sm ${v.id === variantId ? "btn-primary" : "btn-ghost"} disabled:opacity-40`}
                >
                  {v.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-full border border-line bg-white px-2 py-1">
            <button aria-label="Menos" className="p-2" onClick={() => setQty((q) => Math.max(1, q - 1))}><Minus className="size-4" /></button>
            <span className="w-6 text-center font-semibold">{qty}</span>
            <button aria-label="Más" className="p-2" onClick={() => setQty((q) => Math.min(Math.max(stock, 1), q + 1))}><Plus className="size-4" /></button>
          </div>
          <button
            disabled={soldOut || needsVariant}
            onClick={() => {
              add(payload, qty);
              trackAdd();
            }}
            className="btn btn-primary flex-1 !py-3.5"
          >
            <ShoppingBag className="size-5" />
            {soldOut ? "Agotado" : needsVariant ? "Elige una variante" : "Agregar al carrito"}
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            disabled={soldOut || needsVariant}
            onClick={() => {
              add(payload, qty);
              trackAdd();
              setOpen(false);
              router.push("/checkout");
            }}
            className="btn btn-ghost flex-1 !py-3 text-sm font-bold"
          >
            <Zap className="size-4 text-accent" /> Comprar ahora
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="btn btn-ghost !px-4 !py-3 text-sm"
            aria-label="Compartir producto"
          >
            {copied ? <Check className="size-4 text-ok" /> : <Share2 className="size-4" />}
            {copied ? "Copiado" : "Compartir"}
          </button>
        </div>

        {!soldOut && stock <= 5 && <p className="text-sm font-semibold text-accent">¡Solo quedan {stock} unidades disponibles!</p>}
      </div>

      {/* Barra pegajosa en móvil */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-line bg-white/95 px-4 py-3 shadow-lg backdrop-blur md:hidden">
        <div>
          <p className="text-xs text-muted">Precio online</p>
          <p className="text-lg font-black text-brand">{formatMoney(price, currency)}</p>
        </div>
        <button
          disabled={soldOut || needsVariant}
          onClick={() => {
            add(payload, qty);
            trackAdd();
          }}
          className="btn btn-primary !py-2.5 text-sm"
        >
          <ShoppingBag className="size-4" /> {soldOut ? "Agotado" : "Agregar"}
        </button>
      </div>
    </>
  );
}
