"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

const faqs = [
  { q: "¿Cómo pago mi pedido?", a: "Pagas 100% online de forma segura con Mercado Pago (débito, crédito, cuotas, Mach o Tenpo). Apenas se confirma el pago, tu pedido se despacha automáticamente." },
  { q: "¿Llegan a mi comuna?", a: "Despachamos a todo Chile. En el checkout eliges tu comuna y transportadora para ver el costo y plazo de entrega." },
  { q: "¿Cómo sigo mi pedido?", a: "Al confirmar recibes un código. Con él puedes ver el estado y la guía de la transportadora en la sección Seguimiento." },
  { q: "¿Qué pasa si tengo un problema con mi pedido?", a: "Escríbenos por WhatsApp con tu código de pedido y lo resolvemos contigo." },
];

export function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="divide-y divide-line rounded-3xl border border-line bg-card">
      {faqs.map((f, i) => (
        <div key={f.q}>
          <button
            className="flex w-full items-center justify-between gap-4 p-5 text-left font-semibold"
            onClick={() => setOpen(open === i ? null : i)}
            aria-expanded={open === i}
          >
            {f.q}
            <Plus className={`size-5 shrink-0 text-brand transition-transform ${open === i ? "rotate-45" : ""}`} />
          </button>
          {open === i && <p className="px-5 pb-5 text-muted">{f.a}</p>}
        </div>
      ))}
    </div>
  );
}
