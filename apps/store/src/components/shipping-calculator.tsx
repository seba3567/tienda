"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Truck } from "lucide-react";
import { api, formatMoney } from "@/lib/api";
import { useMeta } from "./providers";

export function ShippingCalculator({ productId, price }: { productId: string; price: number }) {
  const { currency, freeShippingMin = 0 } = useMeta();
  const [cityId, setCityId] = useState("");
  const freeIncluded = freeShippingMin > 0 && price >= freeShippingMin;

  const cities = useQuery({ queryKey: ["cities"], queryFn: api.cities, staleTime: 10 * 60_000 });
  const quote = useQuery({
    queryKey: ["pdp-quote", productId, cityId],
    queryFn: () => api.quote(cityId, [{ id: productId, quantity: 1 }], "SIN_RECAUDO"),
    enabled: Boolean(cityId) && !freeIncluded,
  });

  return (
    <div className="mt-5 rounded-2xl border border-line bg-card p-4 text-sm">
      <div className="flex items-center gap-2 font-semibold">
        <Truck className="size-4 text-brand" />
        {freeIncluded ? (
          <span className="text-ok">¡Envío gratis a todo Chile incluido en este producto!</span>
        ) : (
          <span>Calcula el envío a tu comuna</span>
        )}
      </div>

      {!freeIncluded && (
        <>
          <div className="mt-2.5 flex items-center gap-2">
            <MapPin className="size-4 shrink-0 text-muted" />
            <select
              className="input !py-2 text-xs"
              value={cityId}
              onChange={(e) => setCityId(e.target.value)}
              aria-label="Selecciona tu comuna"
            >
              <option value="">Selecciona tu comuna…</option>
              {(cities.data?.objects ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.department})
                </option>
              ))}
            </select>
          </div>

          {quote.isLoading && <p className="mt-2 text-xs text-muted">Cotizando tarifas reales…</p>}
          {quote.data && quote.data.objects.length > 0 && (
            <div className="mt-3 space-y-1.5 border-t border-line pt-2.5 text-xs">
              {quote.data.objects.map((q) => (
                <div key={q.carrierId} className="flex items-center justify-between">
                  <span className="font-medium">
                    {q.carrierName} {q.eta && <span className="text-muted">· {q.eta}</span>}
                  </span>
                  <span className="font-bold text-ink">{formatMoney(q.price, currency)}</span>
                </div>
              ))}
            </div>
          )}
          {freeShippingMin > 0 && (
            <p className="mt-2 text-[11px] text-muted">
              Envío gratis en pedidos desde {formatMoney(freeShippingMin, currency)}.
            </p>
          )}
        </>
      )}
    </div>
  );
}
