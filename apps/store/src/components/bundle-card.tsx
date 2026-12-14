"use client";

import Image from "next/image";
import { PackagePlus, ShoppingBag } from "lucide-react";
import type { Bundle } from "@freemoney/api";
import { applyCampaign, formatMoney, imageUrl } from "@/lib/api";
import { track } from "@/lib/analytics";
import { useCart } from "@/lib/cart";
import { useMeta } from "./providers";

export function BundleCard({ bundle }: { bundle: Bundle }) {
  const { currency, campaign } = useMeta();
  const add = useCart((s) => s.add);
  const { final: price } = applyCampaign(bundle.price, campaign);
  const compare = bundle.compareAtPrice && bundle.compareAtPrice > price ? bundle.compareAtPrice : 0;
  const savePct = compare > 0 ? Math.round(((compare - price) / compare) * 100) : 0;

  return (
    <article className="flex flex-col overflow-hidden rounded-3xl border border-line bg-card transition hover:shadow-xl">
      <div className="relative aspect-[16/10] overflow-hidden bg-bg">
        {bundle.image && (
          <Image src={imageUrl(bundle.image)!} alt={bundle.name} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover" />
        )}
        <div className="absolute left-3 top-3 flex gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-brand px-3 py-1 text-xs font-bold text-white">
            <PackagePlus className="size-3.5" /> Pack
          </span>
          {savePct > 0 && (
            <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-white">Ahorra {savePct}%</span>
          )}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <h3 className="text-lg font-extrabold">{bundle.name}</h3>
        {bundle.description && <p className="text-sm text-muted">{bundle.description}</p>}
        <ul className="space-y-0.5 text-xs text-muted">
          {bundle.items.map((it, i) => (
            <li key={i}>• {it.quantity} × {it.name ?? it.productId}</li>
          ))}
        </ul>
        <div className="mt-auto flex items-center justify-between pt-4">
          <div>
            <p className="text-xl font-black text-brand">{formatMoney(price, currency)}</p>
            {compare > 0 && <p className="text-xs text-muted line-through">{formatMoney(compare, currency)}</p>}
          </div>
          <button
            onClick={() => {
              add({
                productId: bundle.id,
                bundleId: bundle.id,
                name: `Pack: ${bundle.name}`,
                image: imageUrl(bundle.image),
                price,
                maxStock: 20,
              });
              track("add_to_cart", {
                item_id: bundle.id,
                item_name: bundle.name,
                price,
                currency,
                quantity: 1,
              });
            }}
            className="btn btn-primary !px-5 !py-2.5 text-sm"
          >
            <ShoppingBag className="size-4" /> Agregar pack
          </button>
        </div>
      </div>
    </article>
  );
}
