import Image from "next/image";
import Link from "next/link";
import { Car, CookingPot, Dumbbell, Home as HomeIcon, MousePointerClick, PackageCheck, PackageSearch, PawPrint, Smartphone, Sparkles, Truck, Wallet, ShieldCheck, MessageCircle, Wrench } from "lucide-react";
import type { Bundle, Category, Product } from "@freemoney/api";
import { api, categoryLabel, imageUrl } from "@/lib/api";
import { ProductCard } from "@/components/product-card";
import { BundleCard } from "@/components/bundle-card";
import { CategoryShowcase } from "@/components/category-showcase";
import { Hero } from "@/components/hero";
import { Marquee } from "@/components/marquee";
import { Faq } from "@/components/faq";
import { EmptyState } from "@/components/ui/empty-state";

export const dynamic = "force-dynamic";

const categoryIcons: Record<string, typeof Car> = {
  deporte: Dumbbell, autos: Car, menaje: CookingPot, tecnologia: Smartphone,
  hogar: HomeIcon, belleza: Sparkles, mascotas: PawPrint, herramientas: Wrench,
};
const categoryBlurb: Record<string, string> = {
  deporte: "Entrena donde quieras",
  autos: "Cuida y equipa tu auto",
  menaje: "Orden y cocina práctica",
  tecnologia: "Gadgets que sí usarás",
  hogar: "Iluminación y orden diario",
  belleza: "Cuidado personal práctico",
  mascotas: "Bienestar para tus mascotas",
  herramientas: "Soluciones para tu casa",
};

async function load() {
  try {
    const [all, cats, bundles] = await Promise.all([
      api.products({ limit: 100 }),
      api.categories(),
      api.bundles().catch(() => ({ objects: [] as Bundle[] })),
    ]);
    return { products: all.objects, cats: cats.objects, bundles: bundles.objects };
  } catch {
    return { products: [] as Product[], cats: [] as Category[], bundles: [] as Bundle[] };
  }
}

const perks = [
  { icon: Wallet, title: "Pago seguro", text: "Débito, crédito, cuotas y Mach." },
  { icon: Truck, title: "Envío a todo Chile", text: "Chilexpress, Starken y más." },
  { icon: ShieldCheck, title: "Despacho automático", text: "Seguimiento en tiempo real." },
  { icon: MessageCircle, title: "Soporte directo", text: "Te ayudamos por WhatsApp." },
];

const steps = [
  { icon: MousePointerClick, title: "Elige", text: "Explora el catálogo y agrega al carrito." },
  { icon: PackageCheck, title: "Paga online", text: "Elige comuna, transportadora y paga con Mercado Pago." },
  { icon: Wallet, title: "Recibe en casa", text: "Tu pedido se despacha automáticamente con seguimiento." },
];

export default async function Home() {
  const { products, cats, bundles } = await load();
  const popular = products.filter((p) => p.favorite);
  const featured = (popular.length >= 4 ? popular : products).slice(0, 8);
  const heroProducts = [products[0], products[3], products[9]].filter(Boolean) as Product[];
  const byCat = (name: string) => products.find((p) => p.categoryName === name);

  return (
    <>
      <Hero products={heroProducts} />
      <Marquee />

      <section className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-12 md:grid-cols-4">
        {perks.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex items-start gap-3 rounded-2xl border border-line bg-card p-4">
            <Icon className="mt-0.5 size-6 shrink-0 text-brand" />
            <div>
              <p className="font-semibold">{title}</p>
              <p className="text-sm text-muted">{text}</p>
            </div>
          </div>
        ))}
      </section>

      {cats.length > 0 && (
        <section className="mx-auto max-w-7xl px-4">
          <h2 className="mb-6 text-3xl font-extrabold tracking-tight">Compra por categoría</h2>
          <div className="grid auto-rows-[14rem] grid-cols-2 gap-4 md:grid-cols-4 md:auto-rows-[15rem]">
            {cats.map((c, i) => {
              const Icon = categoryIcons[c.name.toLowerCase()] ?? Sparkles;
              const sample = byCat(c.name);
              const big = i === 0 || i === 3;
              return (
                <Link
                  key={c.id}
                  href={`/products?category=${encodeURIComponent(c.name)}`}
                  className={`group relative overflow-hidden rounded-3xl bg-ink ${big ? "md:col-span-2" : ""}`}
                >
                  {sample?.images?.[0] && (
                    <Image
                      src={imageUrl(sample.images[0])!}
                      alt=""
                      fill
                      sizes="(max-width: 768px) 50vw, 40vw"
                      className="object-cover opacity-80 transition duration-700 group-hover:scale-110 group-hover:opacity-100"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  <div className="absolute bottom-0 p-5 text-white">
                    <Icon className="mb-2 size-6 text-accent" />
                    <p className="text-xl font-extrabold">{categoryLabel(c.name)}</p>
                    <p className="text-sm text-white/75">{categoryBlurb[c.name.toLowerCase()]}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {bundles.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-20">
          <div className="mb-6 flex items-end justify-between">
            <div>
              <h2 className="text-3xl font-extrabold tracking-tight">Packs y combos con ahorro</h2>
              <p className="text-sm text-muted">Lleva más y paga menos en un solo despacho.</p>
            </div>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {bundles.map((b) => <BundleCard key={b.id} bundle={b} />)}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-4 pt-20">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="text-3xl font-extrabold tracking-tight">Selección destacada</h2>
            <p className="text-sm text-muted">Productos elegidos por nuestro equipo por relación precio-calidad.</p>
          </div>
          <Link href="/products" className="text-sm font-semibold text-brand">Ver todo →</Link>
        </div>
        {featured.length === 0 ? (
          <EmptyState
            icon={PackageSearch}
            title="El catálogo no está disponible por ahora"
            description="Estamos sincronizando los productos. Vuelve en unos minutos o explora el catálogo completo."
            action={
              <Link href="/products" className="btn btn-primary">
                Ir al catálogo
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {featured.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
          </div>
        )}
      </section>

      <CategoryShowcase products={products} />

      <section className="mx-auto mt-24 max-w-7xl px-4">
        <div className="rounded-[2rem] bg-ink px-6 py-14 text-white md:px-14">
          <h2 className="text-center text-3xl font-extrabold tracking-tight md:text-4xl">Comprar es fácil</h2>
          <div className="mt-10 grid gap-8 md:grid-cols-3">
            {steps.map(({ icon: Icon, title, text }, i) => (
              <div key={title} className="relative text-center">
                <div className="mx-auto mb-4 grid size-16 place-items-center rounded-2xl bg-brand/20 text-brand">
                  <Icon className="size-7" />
                </div>
                <p className="text-sm font-bold text-accent">Paso {i + 1}</p>
                <p className="text-xl font-bold">{title}</p>
                <p className="mt-1 text-white/65">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto mt-24 grid max-w-5xl gap-10 px-4 md:grid-cols-[1fr_1.4fr]">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight">Preguntas frecuentes</h2>
          <p className="mt-3 text-muted">Todo lo que necesitas saber antes de pedir.</p>
          <Link href="/products" className="btn btn-primary mt-6">Empezar a comprar</Link>
        </div>
        <Faq />
      </section>
    </>
  );
}
