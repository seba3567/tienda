"use client";

import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { useMeta } from "./providers";
import { BrandLogo } from "./brand-logo";

export function Footer() {
  const meta = useMeta();
  return (
    <footer className="mt-24 bg-ink text-white/70">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-4">
        <div className="md:col-span-2">
          <BrandLogo name={meta.store.name} light size="lg" />
          <p className="mt-3 max-w-sm text-sm">Deporte, autos, menaje y tecnología con pago seguro y despacho a todo Chile.</p>
          <div className="mt-4 flex flex-wrap gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-white/60">
            {["Mercado Pago", "Débito", "Crédito", "Mach", "Tenpo"].map((method) => (
              <span key={method} className="rounded-md border border-white/10 px-2 py-1">
                {method}
              </span>
            ))}
          </div>
          {meta.store.whatsapp && (
            <a
              href={`https://wa.me/${meta.store.whatsapp}`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary mt-5 !bg-[#25d366] !text-ink"
            >
              <MessageCircle className="size-5" /> Escríbenos por WhatsApp
            </a>
          )}
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold text-white">Categorías</p>
          {["deporte", "autos", "menaje", "tecnologia"].map((c) => (
            <Link key={c} href={`/products?category=${c}`} className="block capitalize hover:text-white">
              {c === "tecnologia" ? "Tecnología" : c}
            </Link>
          ))}
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold text-white">Ayuda y Políticas</p>
          <Link href="/cuenta" className="block hover:text-white">Mi cuenta</Link>
          <Link href="/tracking" className="block hover:text-white">Seguimiento de pedido</Link>
          <Link href="/politicas/envios" className="block hover:text-white">Política de envíos</Link>
          <Link href="/politicas/garantia" className="block hover:text-white">Garantía y devoluciones</Link>
          <Link href="/politicas/privacidad" className="block hover:text-white">Privacidad</Link>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs">
        © {new Date().getFullYear()} {meta.store.name} · Pago online seguro · Envíos a todo Chile
      </div>
    </footer>
  );
}
