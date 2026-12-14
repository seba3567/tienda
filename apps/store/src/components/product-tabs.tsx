"use client";

import { useState } from "react";
import { ShieldCheck, Truck, FileText } from "lucide-react";

type TabId = "desc" | "shipping" | "warranty";

export function ProductTabs({ description, sku }: { description: string; sku: string }) {
  const [tab, setTab] = useState<TabId>("desc");
  const tabs: { id: TabId; label: string; icon: typeof FileText }[] = [
    { id: "desc", label: "Descripción", icon: FileText },
    { id: "shipping", label: "Envío y pago", icon: Truck },
    { id: "warranty", label: "Garantía", icon: ShieldCheck },
  ];

  return (
    <div className="mt-10 rounded-3xl border border-line bg-card p-6">
      <div className="flex flex-wrap gap-2 border-b border-line pb-4" role="tablist">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
              tab === id ? "bg-brand text-white" : "text-muted hover:bg-bg hover:text-ink"
            }`}
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </div>

      <div className="pt-5 text-sm leading-relaxed text-muted">
        {tab === "desc" && (
          <div className="space-y-3">
            <p className="whitespace-pre-line text-ink/85">{description || "Producto seleccionado con entrega garantizada."}</p>
            {sku && <p className="text-xs text-muted">SKU: {sku}</p>}
          </div>
        )}
        {tab === "shipping" && (
          <ul className="space-y-2">
            <li>• <b>Pago online seguro:</b> paga con débito, crédito, cuotas, Mach o Tenpo a través de Mercado Pago.</li>
            <li>• <b>Despacho automático:</b> apenas se confirma el pago, generamos tu orden con Chilexpress, Starken o Correos de Chile.</li>
            <li>• <b>Tiempo estimado:</b> 24 a 72 horas hábiles según tu comuna. El costo exacto se muestra en el checkout.</li>
          </ul>
        )}
        {tab === "warranty" && (
          <ul className="space-y-2">
            <li>• <b>Compra protegida:</b> revisa tu pedido al recibirlo.</li>
            <li>• <b>Cambios y soporte:</b> si el producto llega con alguna falla de fábrica, escríbenos por WhatsApp con tu código de pedido para gestionarlo rápido.</li>
          </ul>
        )}
      </div>
    </div>
  );
}
