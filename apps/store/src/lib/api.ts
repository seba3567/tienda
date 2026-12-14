import { createClient } from "@freemoney/api";
import type { Campaign, Product } from "@freemoney/api";

const serverApiUrl = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:38410";
export const API_URL =
  typeof window === "undefined"
    ? serverApiUrl
    : (process.env.NEXT_PUBLIC_API_URL ?? "");
export const api = createClient({ baseUrl: API_URL });

/** Las imágenes demo del backend vienen como ruta relativa (/assets/...).
 *  Se mantienen relativas para que SSR y cliente rendericen el mismo `src`
 *  y Next las resuelva a través del rewrite de la tienda. */
export function imageUrl(src?: string): string | undefined {
  if (!src) return undefined;
  return src;
}

const CATEGORY_LABELS: Record<string, string> = {
  deporte: "Deporte",
  autos: "Autos",
  menaje: "Menaje",
  tecnologia: "Tecnología",
  hogar: "Hogar",
  belleza: "Belleza",
  mascotas: "Mascotas",
  herramientas: "Herramientas",
};
export const categoryLabel = (name?: string) =>
  name ? (CATEGORY_LABELS[name.toLowerCase()] ?? name) : "";

/** Precio público de venta ya calculado por el backend (nunca se expone costo proveedor al frontend). */
export function salePrice(p: Pick<Product, "price" | "compareAtPrice">, _markup?: number): number {
  // El backend ya entrega el precio público calculado; el parámetro se mantiene por compatibilidad.
  void _markup;
  if (p.compareAtPrice && p.compareAtPrice > 0) return p.compareAtPrice;
  return Math.round(p.price);
}

/** Aplica el descuento de campaña vigente (idéntico al cálculo del servidor). */
export function applyCampaign(
  price: number,
  campaign?: Campaign | null,
): { final: number; original: number; discountPct: number } {
  if (
    !campaign ||
    !campaign.discountPct ||
    campaign.discountPct <= 0 ||
    campaign.discountPct >= 100 ||
    new Date(campaign.endsAt).getTime() <= Date.now()
  ) {
    return { final: price, original: price, discountPct: 0 };
  }
  return {
    final: Math.round(price * (1 - campaign.discountPct / 100)),
    original: price,
    discountPct: campaign.discountPct,
  };
}

export function formatMoney(value: number, currency = "CLP"): string {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}
