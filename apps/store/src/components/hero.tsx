"use client";

import Image from "next/image";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, BadgeCheck, Star, Truck } from "lucide-react";
import type { Product } from "@freemoney/api";
import { imageUrl } from "@/lib/api";
import { useMeta } from "./providers";

const float = (delay: number, y = 10, still = false) =>
  still
    ? { animate: { y: 0 }, transition: { duration: 0 } }
    : {
        animate: { y: [0, -y, 0] },
        transition: { duration: 5 + delay, repeat: Infinity, ease: "easeInOut" as const, delay },
      };

const subscribeNoop = () => () => {};

export function Hero({ products }: { products: Product[] }) {
  const meta = useMeta();
  const reduceMotion = useReducedMotion();
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const shouldReduce = mounted && reduceMotion;
  const [a, b, c] = products;

  return (
    <section className="relative overflow-hidden bg-ink text-white">
      <div className="pointer-events-none absolute -right-24 -top-24 size-[32rem] rounded-full bg-brand/40 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-10 size-[26rem] rounded-full bg-accent/25 blur-3xl" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "28px 28px" }}
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 md:grid-cols-2 md:py-24">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: shouldReduce ? 0 : 0.6 }}
        >
          <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-sm backdrop-blur">
            <Truck className="size-4 text-accent" /> Envío a todo Chile · Despacho automático
          </span>
          <h1 className="text-5xl font-black leading-[1.02] tracking-tight md:text-7xl">
            Lo que quieres,
            <br />
            <span className="bg-gradient-to-r from-brand via-fuchsia-400 to-accent bg-clip-text text-transparent">
              directo a tu puerta.
            </span>
          </h1>
          <p className="mt-6 max-w-lg text-lg text-white/70">
            {meta.store.tagline || "Deporte, autos, menaje y tecnología seleccionados para ti, con pago seguro y despacho rápido."}
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link href="/products" className="btn btn-primary !px-8 !py-4 text-base shadow-lg shadow-brand/30">
              Ver catálogo <ArrowRight className="size-5" />
            </Link>
            <Link href="/tracking" className="btn !border !border-white/20 !px-8 !py-4 text-base text-white hover:bg-white/10">
              Seguir mi pedido
            </Link>
          </div>
          <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-sm text-white/70">
            <span className="flex items-center gap-2"><BadgeCheck className="size-4 text-ok" /> Pago seguro con Mercado Pago</span>
            <span className="flex items-center gap-2"><BadgeCheck className="size-4 text-ok" /> Seguimiento en línea</span>
            <span className="flex items-center gap-2"><Star className="size-4 text-amber-400" /> Productos seleccionados</span>
          </div>
        </motion.div>

        <div className="relative mx-auto h-[26rem] w-full max-w-lg md:h-[32rem]">
          {[
            { p: a, cls: "left-0 top-6 w-[55%] rotate-[-6deg]", d: 0 },
            { p: b, cls: "right-0 top-0 w-[48%] rotate-[5deg]", d: 0.8 },
            { p: c, cls: "bottom-0 left-[22%] w-[52%] rotate-[-2deg]", d: 1.6 },
          ].map(({ p, cls, d }, i) =>
            p ? (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: shouldReduce ? 0 : 0.2 + i * 0.15 }}
                className={`absolute ${cls}`}
              >
                <motion.div {...float(d, 10, Boolean(shouldReduce))}>
                  <Link
                    href={`/products/${p.id}`}
                    className="block overflow-hidden rounded-3xl border border-white/15 bg-white p-2 shadow-2xl shadow-black/40"
                  >
                    <div className="relative aspect-square overflow-hidden rounded-2xl">
                      {p.images?.[0] && (
                        <Image src={imageUrl(p.images[0])!} alt={p.name} fill priority sizes="260px" className="object-cover" />
                      )}
                    </div>
                  </Link>
                </motion.div>
              </motion.div>
            ) : null,
          )}
        </div>
      </div>
    </section>
  );
}
