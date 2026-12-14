"use client";

import Link from "next/link";
import { cloneElement, isValidElement, useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowRight,
  BadgeCheck,
  Eye,
  EyeOff,
  Heart,
  LogOut,
  Package,
  PackageSearch,
  ShieldCheck,
  Truck,
  UserRound,
} from "lucide-react";
import { ApiError, type PublicOrder } from "@freemoney/api";
import { api, formatMoney } from "@/lib/api";
import { useFavorites } from "@/lib/favorites";
import { useAuthActions, useSession } from "@/lib/session";
import { orderStatusLabel, orderStatusTone } from "@/lib/status";
import { ProductCard } from "./product-card";
import { EmptyState } from "./ui/empty-state";
import { useMeta } from "./providers";

const loginSchema = z.object({
  email: z.string().email("Ingresa un correo válido"),
  password: z.string().min(1, "Ingresa tu contraseña"),
});

const registerSchema = z.object({
  name: z.string().min(2, "Ingresa tu nombre"),
  email: z.string().email("Ingresa un correo válido"),
  phone: z.string().optional(),
  password: z.string().min(8, "Usa al menos 8 caracteres"),
});

type LoginForm = z.infer<typeof loginSchema>;
type RegisterForm = z.infer<typeof registerSchema>;
type Mode = "login" | "register";
type Tab = "orders" | "favorites" | "profile";

function authError(error: unknown) {
  if (error instanceof ApiError) return error.message;
  return error ? "No pudimos completar la operación. Inténtalo nuevamente." : null;
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const control = isValidElement(children)
    ? cloneElement(
        children as React.ReactElement<{
          id?: string;
          "aria-invalid"?: boolean;
          "aria-describedby"?: string;
        }>,
        {
          id,
          "aria-invalid": Boolean(error),
          "aria-describedby": error ? errorId : undefined,
        },
      )
    : children;

  return (
    <div className="block space-y-1.5 text-sm font-medium">
      <label htmlFor={id}>{label}</label>
      {control}
      {error && (
        <span id={errorId} className="field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

function PasswordInput({ ...props }: React.ComponentPropsWithRef<"input">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={visible ? "text" : "password"} className="input pr-11" />
      <button
        type="button"
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        onClick={() => setVisible((v) => !v)}
        className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink"
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function GuestAccount() {
  const [mode, setMode] = useState<Mode>("login");
  const { login, register } = useAuthActions();

  const loginForm = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const registerForm = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", phone: "", password: "" },
  });

  const active = mode === "login" ? login : register;
  const error = authError(active.error);

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_420px] lg:items-start">
      <section className="max-w-xl">
        <span className="badge bg-brand-soft text-brand">
          <UserRound className="size-3.5" /> Mi cuenta
        </span>
        <h1 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight md:text-5xl">
          Tu compra, siempre a mano.
        </h1>
        <p className="mt-4 text-base text-muted">
          Inicia sesión para revisar el estado de tus pedidos, guardar tus favoritos y repetir una compra en segundos.
        </p>

        <ul className="mt-7 space-y-3 text-sm">
          {[
            { icon: Truck, title: "Seguimiento en vivo", text: "Estado, guía y transportadora de cada pedido." },
            { icon: Heart, title: "Favoritos sincronizados", text: "Guarda productos y encuéntralos en cualquier dispositivo." },
            { icon: BadgeCheck, title: "Compra más rápido", text: "Tus datos se completan automáticamente en el checkout." },
          ].map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3 rounded-2xl border border-line bg-card p-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                <Icon className="size-4" />
              </span>
              <div>
                <p className="font-semibold">{title}</p>
                <p className="text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-line p-4 text-sm text-muted">
          <PackageSearch className="size-4 text-brand" />
          ¿Compraste como invitado?{" "}
          <Link href="/tracking" className="font-semibold text-brand hover:underline">
            Sigue tu pedido con el código
          </Link>
        </div>
      </section>

      <section className="rounded-panel border border-line bg-card p-5 shadow-card sm:p-7">
        <div className="mb-5 grid grid-cols-2 rounded-field bg-soft p-1" role="tablist" aria-label="Acceso a mi cuenta">
          {(["login", "register"] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={mode === item}
              onClick={() => {
                setMode(item);
                loginForm.clearErrors();
                registerForm.clearErrors();
              }}
              className={`rounded-[0.55rem] px-3 py-2 text-sm font-semibold transition ${
                mode === item ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink"
              }`}
            >
              {item === "login" ? "Ingresar" : "Crear cuenta"}
            </button>
          ))}
        </div>

        {mode === "login" ? (
          <form
            onSubmit={loginForm.handleSubmit((values) => login.mutate(values))}
            className="space-y-4"
            noValidate
          >
            <Field label="Correo electrónico" error={loginForm.formState.errors.email?.message}>
              <input
                className="input"
                type="email"
                autoComplete="email"
                placeholder="tu@correo.cl"
                {...loginForm.register("email")}
              />
            </Field>
            <Field label="Contraseña" error={loginForm.formState.errors.password?.message}>
              <PasswordInput
                autoComplete="current-password"
                placeholder="Tu contraseña"
                {...loginForm.register("password")}
              />
            </Field>
            {error && <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{error}</p>}
            <button disabled={login.isPending} className="btn btn-primary w-full !py-3">
              {login.isPending ? "Ingresando…" : "Ingresar a mi cuenta"}
            </button>
            <p className="text-center text-xs text-muted">
              Al ingresar aceptas nuestras{" "}
              <Link href="/politicas/privacidad" className="text-brand hover:underline">políticas de privacidad</Link>.
            </p>
          </form>
        ) : (
          <form
            onSubmit={registerForm.handleSubmit((values) => register.mutate(values))}
            className="space-y-4"
            noValidate
          >
            <Field label="Nombre completo" error={registerForm.formState.errors.name?.message}>
              <input className="input" autoComplete="name" placeholder="Tu nombre" {...registerForm.register("name")} />
            </Field>
            <Field label="Correo electrónico" error={registerForm.formState.errors.email?.message}>
              <input
                className="input"
                type="email"
                autoComplete="email"
                placeholder="tu@correo.cl"
                {...registerForm.register("email")}
              />
            </Field>
            <Field label="Celular (opcional)" error={registerForm.formState.errors.phone?.message}>
              <input
                className="input"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+56 9 1234 5678"
                {...registerForm.register("phone")}
              />
            </Field>
            <Field label="Contraseña" error={registerForm.formState.errors.password?.message}>
              <PasswordInput
                autoComplete="new-password"
                placeholder="Mínimo 8 caracteres"
                {...registerForm.register("password")}
              />
            </Field>
            {error && <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{error}</p>}
            <button disabled={register.isPending} className="btn btn-primary w-full !py-3">
              {register.isPending ? "Creando cuenta…" : "Crear mi cuenta"}
            </button>
            <p className="text-center text-xs text-muted">
              No compartimos tus datos. Solo se usan para procesar y despachar tus pedidos.
            </p>
          </form>
        )}
      </section>
    </div>
  );
}

function OrderCard({ order, currency }: { order: PublicOrder; currency: string }) {
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <article className="rounded-card border border-line bg-card p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`badge ${orderStatusTone(order.status)}`}>{orderStatusLabel(order.status)}</span>
            <span className="text-xs text-muted">
              {new Date(order.createdAt).toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "numeric" })}
            </span>
          </div>
          <p className="mt-2 font-mono text-xs text-muted">#{order.id.slice(0, 8)}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-extrabold">{formatMoney(order.total, currency)}</p>
          <p className="text-xs text-muted">{itemCount} {itemCount === 1 ? "producto" : "productos"}</p>
        </div>
      </div>

      <ul className="mt-3 space-y-1 text-sm text-ink-2">
        {order.items.slice(0, 3).map((item, index) => (
          <li key={`${item.name}-${index}`} className="flex justify-between gap-3">
            <span className="truncate">{item.quantity} × {item.name}</span>
            <span className="shrink-0 text-muted">{formatMoney(item.unitPrice * item.quantity, currency)}</span>
          </li>
        ))}
        {order.items.length > 3 && <li className="text-xs text-muted">y {order.items.length - 3} más…</li>}
      </ul>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        {order.guide && (
          <span className="inline-flex items-center gap-1 rounded-full bg-soft px-2.5 py-1 text-xs text-ink-2">
            <Package className="size-3.5 text-brand" /> Guía <b className="font-mono">{order.guide}</b>
          </span>
        )}
        <Link href={`/tracking?order=${encodeURIComponent(order.id)}`} className="btn btn-primary btn-sm ml-auto">
          Ver seguimiento <ArrowRight className="size-3.5" />
        </Link>
        {order.trackingUrl && (
          <a href={order.trackingUrl} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
            Transportadora
          </a>
        )}
      </div>
    </article>
  );
}

function CustomerAccount() {
  const { customer } = useSession();
  const { logout } = useAuthActions();
  const { currency } = useMeta();
  const [tab, setTab] = useState<Tab>("orders");

  const orders = useQuery({
    queryKey: ["account-orders"],
    queryFn: api.account.orders,
    enabled: Boolean(customer),
    staleTime: 30_000,
  });
  const favIds = useFavorites((state) => state.ids);
  const favorites = useQuery({
    queryKey: ["account-favorites", favIds],
    queryFn: () => api.products({ ids: favIds, limit: 100 }),
    enabled: Boolean(customer) && favIds.length > 0,
  });

  if (!customer) return null;
  const orderList = orders.data?.objects ?? [];
  const activeOrders = orderList.filter((order) => !["ENTREGADO", "CANCELADO", "DEVUELTO"].includes(order.status)).length;

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-panel border border-line bg-card p-5 shadow-card">
        <div className="flex items-center gap-4">
          <span className="grid size-14 place-items-center rounded-2xl bg-brand text-lg font-black text-white">
            {initials(customer.name)}
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Mi cuenta</p>
            <h1 className="text-2xl font-extrabold tracking-tight">Hola, {customer.name.split(" ")[0]}</h1>
            <p className="text-sm text-muted">{customer.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => logout.mutate()}
          disabled={logout.isPending}
          className="btn btn-ghost"
        >
          <LogOut className="size-4" /> {logout.isPending ? "Saliendo…" : "Cerrar sesión"}
        </button>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          { label: "Pedidos", value: String(orderList.length), icon: Package },
          { label: "En curso", value: String(activeOrders), icon: Truck },
          { label: "Favoritos", value: String(favIds.length), icon: Heart },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-card border border-line bg-card p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted">{label}</span>
              <Icon className="size-4 text-brand" />
            </div>
            <p className="num mt-2 text-2xl font-extrabold">{value}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-field bg-soft p-1" role="tablist" aria-label="Secciones de mi cuenta">
        {[
          { id: "orders" as const, label: "Mis pedidos" },
          { id: "favorites" as const, label: `Favoritos (${favIds.length})` },
          { id: "profile" as const, label: "Mis datos" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-[0.55rem] px-4 py-2 text-sm font-semibold transition ${
              tab === item.id ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "orders" && (
        <div className="space-y-3">
          {orders.isLoading && (
            <div className="space-y-3">
              {Array.from({ length: 2 }).map((_, index) => (
                <div key={index} className="h-40 animate-pulse rounded-card bg-line" />
              ))}
            </div>
          )}
          {orders.isError && (
            <EmptyState
              icon={PackageSearch}
              title="No pudimos cargar tus pedidos"
              description="Revisa tu conexión e inténtalo nuevamente."
              action={<button className="btn btn-primary" onClick={() => orders.refetch()}>Reintentar</button>}
            />
          )}
          {!orders.isLoading && !orders.isError && orderList.length === 0 && (
            <EmptyState
              icon={Package}
              title="Aún no tienes pedidos"
              description="Cuando compres con tu cuenta, verás aquí el estado y la guía de cada envío."
              action={<Link href="/products" className="btn btn-primary">Explorar catálogo</Link>}
            />
          )}
          {orderList.map((order) => (
            <OrderCard key={order.id} order={order} currency={currency} />
          ))}
        </div>
      )}

      {tab === "favorites" && (
        <div>
          {favIds.length === 0 ? (
            <EmptyState
              icon={Heart}
              title="Aún no tienes favoritos"
              description="Toca el corazón en cualquier producto y lo guardaremos en tu cuenta."
              action={<Link href="/products" className="btn btn-primary">Ver catálogo</Link>}
            />
          ) : favorites.isLoading ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="aspect-[3/4] animate-pulse rounded-card bg-line" />
              ))}
            </div>
          ) : favorites.isError ? (
            <EmptyState
              icon={PackageSearch}
              title="No pudimos cargar tus favoritos"
              description="Revisa tu conexión e inténtalo nuevamente."
              action={<button className="btn btn-primary" onClick={() => favorites.refetch()}>Reintentar</button>}
            />
          ) : (favorites.data?.objects ?? []).length === 0 ? (
            <EmptyState
              icon={Heart}
              title="Tus favoritos ya no están disponibles"
              description="Algunos productos guardados salieron del catálogo. Explora nuevas opciones."
              action={<Link href="/products" className="btn btn-primary">Ver catálogo</Link>}
            />
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {(favorites.data?.objects ?? []).map((product, index) => (
                <ProductCard key={product.id} product={product} index={index} />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "profile" && (
        <section className="rounded-panel border border-line bg-card p-6">
          <h2 className="text-lg font-bold">Mis datos</h2>
          <p className="mt-1 text-sm text-muted">Esta información se usa para completar tu checkout más rápido.</p>
          <dl className="mt-5 divide-y divide-line text-sm">
            {[
              { label: "Nombre", value: customer.name },
              { label: "Correo", value: customer.email },
              { label: "Celular", value: customer.phone || "No registrado" },
              {
                label: "Cliente desde",
                value: new Date(customer.createdAt).toLocaleDateString("es-CL", { month: "long", year: "numeric" }),
              },
            ].map((row) => (
              <div key={row.label} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <dt className="text-muted">{row.label}</dt>
                <dd className="font-medium text-ink">{row.value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex flex-wrap items-center gap-2 rounded-2xl bg-soft p-4 text-xs text-muted">
            <ShieldCheck className="size-4 text-ok" />
            Tu sesión está protegida con una cookie segura. Puedes cerrarla cuando quieras.
          </div>
        </section>
      )}
    </div>
  );
}

export function Account() {
  const { customer, isLoading } = useSession();

  if (isLoading) {
    return (
      <div className="grid gap-10 lg:grid-cols-[1fr_420px]">
        <div className="space-y-4">
          <div className="h-6 w-32 animate-pulse rounded bg-line" />
          <div className="h-12 w-3/4 animate-pulse rounded bg-line" />
          <div className="h-24 animate-pulse rounded-panel bg-line" />
        </div>
        <div className="h-96 animate-pulse rounded-panel bg-line" />
      </div>
    );
  }

  if (!customer) return <GuestAccount />;
  return <CustomerAccount />;
}
