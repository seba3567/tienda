import type { MetadataRoute } from "next";

const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:38420";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/checkout", "/checkout/", "/checkout/pay", "/cuenta", "/api/"],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
