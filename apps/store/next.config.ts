import type { NextConfig } from "next";

const apiTarget = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:38410";

const nextConfig: NextConfig = {
  transpilePackages: ["@freemoney/api"],
  async rewrites() {
    // Allowlist explícita: la tienda pública JAMÁS expone /api/v1/admin/* ni endpoints internos.
    return [
      { source: "/api/v1/meta", destination: `${apiTarget}/api/v1/meta` },
      { source: "/api/v1/products", destination: `${apiTarget}/api/v1/products` },
      { source: "/api/v1/products/:path*", destination: `${apiTarget}/api/v1/products/:path*` },
      { source: "/api/v1/categories", destination: `${apiTarget}/api/v1/categories` },
      { source: "/api/v1/bundles", destination: `${apiTarget}/api/v1/bundles` },
      { source: "/api/v1/coupons/validate", destination: `${apiTarget}/api/v1/coupons/validate` },
      { source: "/api/v1/cities", destination: `${apiTarget}/api/v1/cities` },
      { source: "/api/v1/departments", destination: `${apiTarget}/api/v1/departments` },
      { source: "/api/v1/carriers", destination: `${apiTarget}/api/v1/carriers` },
      { source: "/api/v1/freight/quote", destination: `${apiTarget}/api/v1/freight/quote` },
      { source: "/api/v1/orders", destination: `${apiTarget}/api/v1/orders` },
      { source: "/api/v1/orders/:path*", destination: `${apiTarget}/api/v1/orders/:path*` },
      { source: "/api/v1/auth/:path*", destination: `${apiTarget}/api/v1/auth/:path*` },
      { source: "/api/v1/account/:path*", destination: `${apiTarget}/api/v1/account/:path*` },
      { source: "/api/v1/payments/:path*", destination: `${apiTarget}/api/v1/payments/:path*` },
      { source: "/api/v1/webhooks/:path*", destination: `${apiTarget}/api/v1/webhooks/:path*` },
      { source: "/assets/products/:path*", destination: `${apiTarget}/assets/products/:path*` },
    ];
  },
  images: {
    formats: ["image/avif", "image/webp"],
    dangerouslyAllowLocalIP: true,
    remotePatterns: [
      { protocol: "http", hostname: "localhost", port: "38410" },
      { protocol: "http", hostname: "127.0.0.1", port: "38410" },
      { protocol: "https", hostname: "velkio.seba3567.cl" },
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "**.dropi.co" },
      { protocol: "https", hostname: "**.dropi.cl" },
      { protocol: "https", hostname: "**.amazonaws.com" },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
