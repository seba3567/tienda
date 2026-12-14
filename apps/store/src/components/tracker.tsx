"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Check, CheckCircle2, Copy, MessageCircle, Package, PackageSearch, Truck, Wallet } from "lucide-react";
import { api, formatMoney } from "@/lib/api";
import { orderStatusLabel, orderStatusTone } from "@/lib/status";
import { useMeta } from "./providers";
import { EmptyState } from "./ui/empty-state";

function progressStep(status: string, paymentStatus?: string, guide?: string): number {
  const s = status.toUpperCase();
  if (s === "ENTREGADO" || s === "ENTREGADA") return 4;
  if (guide || s.includes("TRANSITO") || s.includes("REPARTO") || s.includes("DESPACH")) return 3;
  if (paymentStatus === "PAID" || s === "PENDIENTE" || s === "PAGADO_PENDIENTE_DESPACHO" || s === "CONFIRMADO") return 2;
  return 1;
}

const STEPS = [
  { label: "Recibido", icon: Wallet },
  { label: "Preparando", icon: Package },
  { label: "En camino", icon: Truck },
  { label: "Entregado", icon: CheckCircle2 },
];

export function Tracker() {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get("order") ?? "";
  const paymentHint = params.get("payment") ?? "";
  const [text, setText] = useState(id);
  const [copiedGuide, setCopiedGuide] = useState(false);
  const { currency, store } = useMeta();
  const order = useQuery({
    queryKey: ["track", id],
    queryFn: () => api.trackOrder(id),
    enabled: Boolean(id),
    refetchInterval: (q) => (q.state.data?.status === "ESPERANDO_PAGO" ? 5_000 : 60_000),
    retry: false,
  });

  const step = order.data ? progressStep(order.data.status, order.data.paymentStatus, order.data.guide) : 0;

  return (
    <>
      {paymentHint === "approved" && (
        <div className="mb-4 rounded-2xl border border-ok/30 bg-ok/10 p-4 text-sm font-medium text-ok">
          ¡Pago aprobado! Estamos confirmando tu despacho automático.
        </div>
      )}
      {paymentHint === "rejected" && (
        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
          El pago fue rechazado. Puedes intentarlo nuevamente desde el botón abajo.
        </div>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => { e.preventDefault(); router.replace(`/tracking?order=${encodeURIComponent(text.trim())}`); }}
      >
        <input
          className="input"
          placeholder="Código de tu pedido"
          aria-label="Código de tu pedido"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="btn btn-primary">Buscar</button>
      </form>
      {!id && (
        <EmptyState
          className="mt-6"
          icon={PackageSearch}
          title="Consulta el estado de tu pedido"
          description="Ingresa el código que recibiste al comprar. Lo encontrarás en la confirmación del pedido y en el correo de compra."
          action={
            store.whatsapp ? (
              <a
                className="btn btn-ghost"
                href={`https://wa.me/${store.whatsapp}`}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle className="size-4" /> Pedir ayuda por WhatsApp
              </a>
            ) : undefined
          }
        />
      )}
      {order.isLoading && <p className="mt-6 text-muted">Consultando…</p>}
      {order.isError && (
        <EmptyState
          className="mt-6"
          icon={PackageSearch}
          title="No encontramos ese pedido"
          description="Revisa que el código esté completo y vuelve a intentarlo."
          compact
        />
      )}
      {order.data && (
        <div className="mt-6 space-y-5 rounded-3xl border border-line bg-card p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`badge ${orderStatusTone(order.data.status)}`}>{orderStatusLabel(order.data.status)}</span>
            {order.data.paymentMethod === "MERCADOPAGO" ? (
              <span className="inline-block rounded-full bg-[#009ee3]/15 px-3 py-1 text-xs font-semibold text-[#007eb5]">
                Mercado Pago · {order.data.paymentStatus === "PAID" ? "Pagado" : order.data.paymentStatus === "FAILED" ? "Rechazado" : "Pendiente"}
              </span>
            ) : (
              <span className="inline-block rounded-full bg-ok/15 px-3 py-1 text-xs font-semibold text-ok">
                Pago contra entrega
              </span>
            )}
          </div>

          {/* Línea de tiempo visual real */}
          <div className="grid grid-cols-4 gap-2 pt-1">
            {STEPS.map(({ label, icon: Icon }, i) => {
              const done = step >= i + 1;
              return (
                <div key={label} className="flex flex-col items-center text-center">
                  <div className={`grid size-9 place-items-center rounded-full border ${done ? "border-brand bg-brand text-white" : "border-line bg-bg text-muted"}`}>
                    <Icon className="size-4" />
                  </div>
                  <span className={`mt-1.5 text-[11px] font-medium ${done ? "text-ink" : "text-muted"}`}>{label}</span>
                </div>
              );
            })}
          </div>

          <div className="space-y-1.5 border-t border-line pt-4">
            {order.data.items.map((it, i) => (
              <div key={i} className="flex justify-between text-sm"><span>{it.quantity} × {it.name}</span><span>{formatMoney(it.unitPrice * it.quantity, currency)}</span></div>
            ))}
            <div className="flex justify-between pt-1 font-bold"><span>Total</span><span>{formatMoney(order.data.total, currency)}</span></div>
          </div>

          {order.data.paymentStatus === "PENDING" && order.data.paymentUrl && (
            <a className="btn btn-primary w-full" href={order.data.paymentUrl}>Completar pago con Mercado Pago</a>
          )}
          {order.data.guide && (
            <div className="flex items-center justify-between rounded-2xl bg-bg px-4 py-3 text-sm">
              <span>Guía: <b className="font-mono">{order.data.guide}</b></span>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(order.data!.guide!);
                  setCopiedGuide(true);
                  setTimeout(() => setCopiedGuide(false), 2000);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand"
              >
                {copiedGuide ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copiedGuide ? "Copiada" : "Copiar"}
              </button>
            </div>
          )}
          {order.data.trackingUrl && (
            <a className="btn btn-ghost w-full" href={order.data.trackingUrl} target="_blank" rel="noreferrer">
              Rastrear con la transportadora →
            </a>
          )}
        </div>
      )}
    </>
  );
}
