import type { MetadataRoute } from "next";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:38420";
  const products = await api.products({ limit: 500 }).then((r) => r.objects).catch(() => []);
  return [
    { url: base },
    { url: `${base}/products` },
    ...products.map((p) => ({ url: `${base}/products/${p.id}`, lastModified: p.updatedAt })),
  ];
}
