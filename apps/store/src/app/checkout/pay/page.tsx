"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, CreditCard, ShieldCheck, XCircle } from "lucide-react";
import { api, formatMoney } from "@/lib/api";
import { useMeta } from "@/components/providers";

function DemoMercadoPago() {
  const router = useRouter();
  const orderId = useSearchParams().get("order") ?? "";
  const { currency } = useMeta();
  const order = useQuery({
    queryKey: ["pay-order", orderId],
    queryFn: () => api.trackOrder(orderId),
    enabled: Boolean(orderId),
    retry: false,
  });

  const confirm = useMutation({
    mutationFn: (approved: boolean) => api.confirmDemoPayment(orderId, approved),
    onSuccess: (updated) => {
      const flag = updated.paymentStatus === "PAID" ? "approved" : "rejected";
      router.replace(`/tracking?order=${encodeURIComponent(orderId)}&payment=${flag}`);
    },
  });

  if (!orderId) return <p className="text-center text-muted">Falta el código del pedido.</p>;
  if (order.isLoading) return <p className="text-center text-muted">Cargando orden…</p>;
  if (order.isError || !order.data) return <p className="text-center text-red-600">No encontramos ese pedido.</p>;

  return (
    <div className="mx-auto max-w-md space-y-6 rounded-3xl border border-line bg-card p-8 shadow-xl">
      <div className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-2xl bg-[#009ee3]/15 text-[#009ee3]">
          <CreditCard className="size-6" />
        </span>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#009ee3]">Mercado Pago · Modo prueba</p>
          <h1 className="text-xl font-extrabold">Confirmar pago</h1>
        </div>
      </div>

      <div className="space-y-2 rounded-2xl bg-bg p-4 text-sm">
        {order.data.items.map((it, i) => (
          <div key={i} className="flex justify-between">
            <span>{it.quantity} × {it.name}</span>
            <span className="font-medium">{formatMoney(it.unitPrice * it.quantity, currency)}</span>
          </div>
        ))}
        <hr className="border-line" />
        <div className="flex justify-between text-base font-extrabold">
          <span>Total</span>
          <span>{formatMoney(order.data.total, currency)}</span>
        </div>
      </div>

      <p className="flex items-center gap-2 text-xs text-muted">
        <ShieldCheck className="size-4 shrink-0 text-ok" />
        Al configurar <code>MP_ACCESS_TOKEN</code> en el backend, este paso redirige automáticamente a Checkout Pro oficial.
      </p>

      {confirm.isError && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">No se pudo procesar la confirmación.</p>}

      <div className="space-y-2.5">
        <button
          disabled={confirm.isPending}
          onClick={() => confirm.mutate(true)}
          className="btn btn-primary w-full !bg-[#009ee3] !py-3.5 hover:!bg-[#0086c3]"
        >
          <CheckCircle2 className="size-5" />
          {confirm.isPending ? "Procesando…" : "Simular pago aprobado (despachar a Dropi)"}
        </button>
        <button
          disabled={confirm.isPending}
          onClick={() => confirm.mutate(false)}
          className="btn btn-ghost w-full !py-3 text-red-600"
        >
          <XCircle className="size-5" /> Simular pago rechazado
        </button>
      </div>
    </div>
  );
}

export default function DemoPayPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <Suspense fallback={<p className="text-center text-muted">Cargando…</p>}>
        <DemoMercadoPago />
      </Suspense>
    </div>
  );
}
