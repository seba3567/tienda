"use client";

import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { cartSubtotal, useCart } from "@/lib/cart";
import { api, applyCampaign, formatMoney, imageUrl, salePrice } from "@/lib/api";
import { useMeta } from "./providers";
import { useDialog } from "./ui/use-dialog";
import { EmptyState } from "./ui/empty-state";

export function CartDrawer() {
  const { lines, open, setOpen, add, setQuantity, remove } = useCart();
  const panelRef = useDialog<HTMLElement>(open, () => setOpen(false));
  const { currency, defaultMarkup, campaign, freeShippingMin = 0 } = useMeta();
  const subtotal = cartSubtotal(lines);
  const missingForFree = freeShippingMin > 0 ? Math.max(0, freeShippingMin - subtotal) : 0;
  const freePct = freeShippingMin > 0 ? Math.min(100, Math.round((subtotal / freeShippingMin) * 100)) : 0;

  const suggestions = useQuery({
    queryKey: ["cart-cross-sell", missingForFree],
    queryFn: () => api.products({ inStock: true, maxPrice: Math.max(missingForFree + 8000, 20000), sort: "price_asc", limit: 8 }),
    enabled: open && lines.length > 0 && missingForFree > 0,
    staleTime: 60_000,
  });

  const inCartIds = new Set(lines.map((l) => l.productId));
  const crossSell = (suggestions.data?.objects ?? []).filter((p) => !inCartIds.has(p.id)).slice(0, 2);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <motion.aside
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-title"
            tabIndex={-1}
            className="pb-safe fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col bg-white shadow-2xl outline-none"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
          >
            <div className="flex items-center justify-between border-b border-line p-5">
              <h2 id="cart-title" className="text-lg font-bold">
                Tu carrito
              </h2>
              <button
                aria-label="Cerrar carrito"
                onClick={() => setOpen(false)}
                className="grid size-9 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink"
              >
                <X className="size-5" />
              </button>
            </div>
            {freeShippingMin > 0 && lines.length > 0 && (
              <div className="border-b border-line bg-bg px-5 py-3 text-xs">
                <p className="font-medium">
                  {missingForFree > 0 ? (
                    <>Te faltan <b className="text-brand">{formatMoney(missingForFree, currency)}</b> para envío gratis</>
                  ) : (
                    <span className="font-bold text-ok">¡Felicidades! Tienes envío gratis en este pedido</span>
                  )}
                </p>
                <div
                  role="progressbar"
                  aria-label="Progreso para envío gratis"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={freePct}
                  className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-line"
                >
                  <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${freePct}%` }} />
                </div>
              </div>
            )}
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {lines.length === 0 ? (
                <EmptyState
                  icon={ShoppingBag}
                  title="Tu carrito está vacío"
                  description="Explora el catálogo y agrega tus productos favoritos. El envío se calcula al finalizar."
                  action={
                    <Link href="/products" onClick={() => setOpen(false)} className="btn btn-primary">
                      Ver catálogo <ArrowRight className="size-4" />
                    </Link>
                  }
                  className="mt-6"
                />
              ) : (
                <>
                  {lines.map((l) => (
                    <div key={l.key} className="flex gap-3">
                      <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-bg">
                        {l.image && <Image src={l.image} alt={l.name} fill sizes="80px" className="object-cover" />}
                      </div>
                      <div className="flex-1">
                        <p className="line-clamp-2 text-sm font-medium">{l.name}</p>
                        <p className="text-sm font-bold text-brand">{formatMoney(l.price, currency)}</p>
                        <div className="mt-1 flex items-center gap-2">
                          <button
                            aria-label={`Quitar una unidad de ${l.name}`}
                            className="grid size-7 place-items-center rounded-full border border-line hover:border-ink"
                            onClick={() => setQuantity(l.key, l.quantity - 1)}
                          >
                            <Minus className="size-3.5" />
                          </button>
                          <span className="w-6 text-center text-sm" aria-live="polite">{l.quantity}</span>
                          <button
                            aria-label={`Agregar una unidad de ${l.name}`}
                            className="grid size-7 place-items-center rounded-full border border-line hover:border-ink"
                            onClick={() => setQuantity(l.key, l.quantity + 1)}
                          >
                            <Plus className="size-3.5" />
                          </button>
                          <button
                            className="ml-auto rounded-full p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
                            aria-label={`Quitar ${l.name} del carrito`}
                            onClick={() => remove(l.key)}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                  {crossSell.length > 0 && (
                    <div className="mt-4 rounded-2xl border border-line bg-bg p-3.5">
                      <p className="mb-2.5 text-xs font-bold text-ink">Completa tu envío gratis</p>
                      <div className="space-y-2.5">
                        {crossSell.map((p) => {
                          const { final } = applyCampaign(salePrice(p, defaultMarkup), campaign);
                          return (
                            <div key={p.id} className="flex items-center gap-2.5 rounded-xl bg-white p-2">
                              <div className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-bg">
                                {p.images?.[0] && <Image src={imageUrl(p.images[0])!} alt="" fill sizes="48px" className="object-cover" />}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-semibold">{p.name}</p>
                                <p className="text-xs font-bold text-brand">{formatMoney(final, currency)}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  add({
                                    productId: p.id,
                                    variantId: p.variants?.length === 1 ? p.variants[0].id : undefined,
                                    name: p.name,
                                    image: imageUrl(p.images?.[0]),
                                    price: final,
                                    maxStock: p.stock,
                                  })
                                }
                                className="btn btn-ghost !px-2.5 !py-1 text-xs"
                              >
                                + Agregar
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
            {lines.length > 0 && (
              <div className="space-y-3 border-t border-line p-5">
                <div className="flex justify-between font-semibold">
                  <span>Subtotal</span>
                  <span>{formatMoney(subtotal, currency)}</span>
                </div>
                <p className="text-xs text-muted">El envío se calcula en el checkout. Pago seguro con Mercado Pago.</p>
                <Link href="/checkout" onClick={() => setOpen(false)} className="btn btn-primary w-full">
                  Finalizar pedido <ArrowRight className="size-4" />
                </Link>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
