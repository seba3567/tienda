import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { CartDrawer } from "@/components/cart-drawer";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Velkio — Compra online con envío a todo Chile", template: "%s · Velkio" },
  description: "Deporte, autos, menaje y tecnología con pago online seguro y despacho automático a todo Chile.",
  applicationName: "Velkio",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:38420"),
  formatDetection: { telephone: false },
  openGraph: {
    type: "website",
    locale: "es_CL",
    siteName: "Velkio",
    title: "Velkio — Compra online con envío a todo Chile",
    description: "Deporte, autos, menaje y tecnología con pago online seguro y despacho automático a todo Chile.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Velkio — Compra online con envío a todo Chile",
    description: "Deporte, autos, menaje y tecnología con pago online seguro y despacho automático a todo Chile.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#4f46e5",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CL" className={geist.variable}>
      <body>
        <a
          href="#main"
          className="sr-only z-[60] rounded-field bg-ink px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Saltar al contenido
        </a>
        <Providers>
          <Header />
          <main id="main" className="min-h-[70vh]">{children}</main>
          <Footer />
          <CartDrawer />
        </Providers>
      </body>
    </html>
  );
}
