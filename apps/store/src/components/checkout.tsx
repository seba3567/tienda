"use client";

import Link from "next/link";
import { cloneElement, isValidElement, useEffect, useId, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm, useWatch, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, ArrowRight, CheckCircle2, CreditCard, ShieldCheck, Truck, Wallet } from "lucide-react";
import { ApiError } from "@freemoney/api";
import { api, formatMoney } from "@/lib/api";
import { track } from "@/lib/analytics";
import { cartSubtotal, useCart } from "@/lib/cart";
import { useSession } from "@/lib/session";
import { useMeta } from "./providers";
import { SearchableSelect } from "./ui/searchable-select";

const schema = z.object({
  name: z.string().min(2, "Ingresa tu nombre"),
  phone: z.string().regex(/^(\+?56)?\s?9\s?\d{4}\s?\d{4}$/, "Usa un celular chileno, ej: +56 9 1234 5678"),
  email: z.string().email("Correo inválido").or(z.literal("")),
  cityId: z.string().min(1, "Elige tu comuna"),
  address: z.string().min(5, "Ingresa tu dirección completa"),
  notes: z.string().max(200).optional(),
  rut: z.string().regex(/^(\d{1,2}\.?\d{3}\.?\d{3}-[\dkK])?$/, "RUT inválido, ej: 12.345.678-5").optional(),
});
type Form = z.infer<typeof schema>;

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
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

export function Checkout() {
  const { currency, payments, freeShippingMin = 0 } = useMeta();
  const { customer } = useSession();
  const codEnabled = payments?.cod ?? true;
  const lines = useCart((s) => s.lines);
  const clear = useCart((s) => s.clear);
  const [done, setDone] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [paymentMethod, setPaymentMethod] = useState<"MERCADOPAGO" | "COD">("MERCADOPAGO");
  const [carrierId, setCarrierId] = useState<string>("");
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; discountPct: number } | null>(null);
  const [couponErr, setCouponErr] = useState<string | null>(null);
  const idempotencyKey = useRef(crypto.randomUUID());

  // Regenera la llave de idempotencia si el cliente cambia carrito, cupón, método o transportadora.
  useEffect(() => {
    idempotencyKey.current = crypto.randomUUID();
  }, [lines, coupon, paymentMethod, carrierId]);

  const applyCoupon = async () => {
    setCouponErr(null);
    if (!couponInput.trim()) return;
    try {
      const c = await api.validateCoupon(couponInput.trim());
      setCoupon({ code: c.code, discountPct: c.discountPct });
    } catch (e) {
      setCoupon(null);
      setCouponErr(e instanceof ApiError ? e.message : "Cupón no válido");
    }
  };

  const effectiveMethod = codEnabled ? paymentMethod : "MERCADOPAGO";

  const { register, handleSubmit, control, getValues, reset, trigger, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", phone: "", email: "", cityId: "", address: "", notes: "" },
  });
  const cityId = useWatch({ control, name: "cityId" });
  const rateType = effectiveMethod === "MERCADOPAGO" ? "SIN_RECAUDO" : "CON_RECAUDO";

  useEffect(() => {
    if (!customer) return;
    const current = getValues();
    reset({
      ...current,
      name: current.name || customer.name,
      phone: current.phone || customer.phone || "",
      email: current.email || customer.email,
    });
  }, [customer, getValues, reset]);

  const cities = useQuery({ queryKey: ["cities"], queryFn: api.cities, staleTime: 3600_000 });
  const cityOptions = useMemo(
    () =>
      (cities.data?.objects ?? []).map((city) => ({
        value: city.id,
        label: city.name,
        hint: city.department,
      })),
    [cities.data],
  );

  const goToPayment = async () => {
    const valid = await trigger(["name", "phone", "email", "cityId", "address", "rut"]);
    if (!valid) return;
    track("begin_checkout", { currency, items: lines.length });
    setStep(2);
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };

  const items = useMemo(
    () => lines.map((l) => ({ id: l.productId, quantity: l.quantity })),
    [lines],
  );
  const quote = useQuery({
    queryKey: ["quote", cityId, rateType, items],
    queryFn: () => api.quote(cityId, items, rateType),
    enabled: Boolean(cityId) && items.length > 0,
  });
  const quotes = quote.data?.objects ?? [];
  const cheapest = quotes.length
    ? quotes.reduce((a, b) => (b.price > 0 && b.price < a.price ? b : a))
    : null;
  const selectedCarrier = quotes.find((q) => q.carrierId === carrierId) ?? cheapest;

  const submit = useMutation({
    mutationFn: (f: Form) => {
      const city = cities.data?.objects.find((c) => c.id === f.cityId);
      return api.createOrder({
        idempotencyKey: idempotencyKey.current,
        cityId: f.cityId,
        carrierId: selectedCarrier?.carrierId,
        carrierName: selectedCarrier?.carrierName,
        couponCode: coupon?.code,
        collectionType: rateType,
        paymentMethod: effectiveMethod,
        customer: {
          name: f.name, phone: f.phone, email: f.email || undefined, address: f.address,
          cityId: f.cityId, city: city?.name, department: city?.department, notes: f.notes || undefined,
          dni: f.rut || undefined, dniType: f.rut ? "RUT" : undefined,
        },
        items: lines.filter((l) => !l.bundleId).map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity })),
        bundles: lines.filter((l) => l.bundleId).map((l) => ({ bundleId: l.bundleId!, quantity: l.quantity })),
      });
    },
    onSuccess: ({ order }) => {
      track("purchase", {
        transaction_id: order.id,
        value: order.total,
        currency,
        items: lines.length,
      });
      clear();
      if (order.paymentUrl) {
        window.location.assign(order.paymentUrl);
        return;
      }
      setDone(order.id);
    },
  });

  if (done) {
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-panel border border-line bg-card p-10 text-center">
        <CheckCircle2 className="mx-auto size-14 text-ok" />
        <h2 className="text-2xl font-extrabold">¡Pedido recibido!</h2>
        <p className="text-muted">Guarda este código para seguir tu envío:</p>
        <code className="block break-all rounded-xl bg-bg p-3 text-sm">{done}</code>
        <Link href={`/tracking?order=${done}`} className="btn btn-primary w-full">Seguir mi pedido</Link>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <p className="py-16 text-center text-muted">
        Tu carrito está vacío. <Link href="/products" className="font-semibold text-brand">Ver catálogo</Link>
      </p>
    );
  }

  const subtotal = cartSubtotal(lines);
  const couponDiscount = coupon ? Math.round(subtotal * (coupon.discountPct / 100)) : 0;
  const afterCoupon = Math.max(0, subtotal - couponDiscount);
  const isFreeShipping = freeShippingMin > 0 && afterCoupon >= freeShippingMin;
  const freight = isFreeShipping ? 0 : (selectedCarrier?.price ?? 0);
  const apiError = submit.error instanceof ApiError ? submit.error.message : submit.error ? "No pudimos crear el pedido." : null;

  return (
    <form onSubmit={handleSubmit((f) => submit.mutate(f))} className="grid gap-8 md:grid-cols-[1fr_380px]">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-card px-4 py-3 text-sm md:col-span-2">
        {customer ? (
          <p className="text-muted">
            Comprando como <b className="text-ink">{customer.name}</b> · el pedido quedará en{" "}
            <Link href="/cuenta" className="font-semibold text-brand hover:underline">Mi cuenta</Link>.
          </p>
        ) : (
          <>
            <p className="text-muted">¿Ya tienes cuenta? Inicia sesión para guardar este pedido y su seguimiento.</p>
            <Link href="/cuenta" className="btn btn-ghost btn-sm">Ingresar</Link>
          </>
        )}
      </div>

      <div className="space-y-5 rounded-panel border border-line bg-card p-6">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${
              step === 1 ? "bg-brand text-white" : "bg-soft text-muted"
            }`}
          >
            <span className="grid size-4 place-items-center rounded-full bg-white/20 text-[10px]">1</span>
            Datos
          </span>
          <span className="h-px flex-1 bg-line" />
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${
              step === 2 ? "bg-brand text-white" : "bg-soft text-muted"
            }`}
          >
            <span className="grid size-4 place-items-center rounded-full bg-white/20 text-[10px]">2</span>
            Pago
          </span>
        </div>

        {step === 1 ? (
          <>
            <div>
              <h2 className="text-lg font-bold">Datos de entrega</h2>
              <p className="text-sm text-muted">Usaremos estos datos para coordinar el despacho.</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre completo" error={errors.name?.message}><input className="input" autoComplete="name" {...register("name")} /></Field>
              <Field label="Celular / WhatsApp" error={errors.phone?.message}><input className="input" inputMode="tel" autoComplete="tel" {...register("phone")} /></Field>
              <Field label="RUT (opcional)" error={errors.rut?.message}><input className="input" placeholder="12.345.678-5" {...register("rut")} /></Field>
              <Field label="Correo (opcional)" error={errors.email?.message}><input className="input" type="email" autoComplete="email" {...register("email")} /></Field>
            </div>

            <div className="block space-y-1.5 text-sm font-medium">
              <label htmlFor="checkout-city">Comuna</label>
              <Controller
                control={control}
                name="cityId"
                render={({ field }) => (
                  <SearchableSelect
                    id="checkout-city"
                    options={cityOptions}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    placeholder="Busca tu comuna…"
                    emptyText="No encontramos esa comuna"
                    ariaLabel="Comuna de entrega"
                    invalid={Boolean(errors.cityId)}
                    describedBy={errors.cityId ? "checkout-city-error" : undefined}
                  />
                )}
              />
              {errors.cityId && (
                <span id="checkout-city-error" className="field-error" role="alert">
                  {errors.cityId.message}
                </span>
              )}
            </div>

            <Field label="Calle, número y depto." error={errors.address?.message}>
              <input className="input" autoComplete="street-address" {...register("address")} />
            </Field>
            <Field label="Indicaciones (opcional)">
              <textarea className="input" rows={2} {...register("notes")} />
            </Field>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
            >
              <ArrowLeft className="size-4" /> Volver a los datos
            </button>

            <div className="rounded-xl bg-soft p-3 text-sm">
              <p className="font-semibold text-ink">{getValues("name") || "Entrega"}</p>
              <p className="text-muted">
                {getValues("address")}
                {cityId ? `, ${cities.data?.objects.find((city) => city.id === cityId)?.name ?? ""}` : ""}
              </p>
              {selectedCarrier && (
                <p className="mt-1 text-xs text-muted">
                  {selectedCarrier.carrierName}
                  {selectedCarrier.eta ? ` · entrega estimada ${selectedCarrier.eta}` : ""}
                </p>
              )}
            </div>

            <div>
              <h2 className="mb-3 text-lg font-bold">Método de pago</h2>
              <div className={`grid gap-3 ${codEnabled ? "sm:grid-cols-2" : ""}`}>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("MERCADOPAGO")}
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    effectiveMethod === "MERCADOPAGO" ? "border-brand bg-brand/5 ring-2 ring-brand/20" : "border-line hover:border-ink"
                  }`}
                >
                  <CreditCard className="mt-0.5 size-5 shrink-0 text-brand" />
                  <div>
                    <p className="font-semibold">
                      Mercado Pago <span className="ml-1 rounded-full bg-ok/15 px-2 py-0.5 text-[10px] font-bold text-ok">Recomendado</span>
                    </p>
                    <p className="text-xs text-muted">Débito, crédito, cuotas, Mach o Tenpo. Despacho automático.</p>
                  </div>
                </button>
                {codEnabled && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("COD")}
                    className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                      effectiveMethod === "COD" ? "border-brand bg-brand/5 ring-2 ring-brand/20" : "border-line hover:border-ink"
                    }`}
                  >
                    <Wallet className="mt-0.5 size-5 shrink-0 text-brand" />
                    <div>
                      <p className="font-semibold">Pago al recibir</p>
                      <p className="text-xs text-muted">Pagas en efectivo a la transportadora al llegar.</p>
                    </div>
                  </button>
                )}
              </div>
            </div>

            <div>
              <h2 className="mb-3 text-lg font-bold">Transportadora</h2>
              {quotes.length > 0 ? (
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {quotes.map((q) => {
                    const active = selectedCarrier?.carrierId === q.carrierId;
                    return (
                      <button
                        key={q.carrierId}
                        type="button"
                        onClick={() => setCarrierId(q.carrierId)}
                        className={`rounded-2xl border p-3.5 text-left transition ${
                          active ? "border-brand bg-brand/5 ring-2 ring-brand/20" : "border-line hover:border-ink"
                        }`}
                      >
                        <p className="flex items-center gap-1.5 text-sm font-bold">
                          <Truck className="size-4 text-brand" /> {q.carrierName}
                        </p>
                        <p className="mt-1 text-base font-extrabold text-brand">{formatMoney(q.price, currency)}</p>
                        {q.eta && <p className="text-xs text-muted">Entrega est. {q.eta}</p>}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl bg-soft p-3 text-sm text-muted">
                  {quote.isLoading ? "Calculando opciones de envío…" : "El costo se confirmará al despachar."}
                </p>
              )}
            </div>
          </>
        )}
      </div>

      <aside className="h-fit space-y-4 rounded-panel border border-line bg-card p-6 md:sticky md:top-28">
        <h2 className="text-lg font-bold">Resumen</h2>
        {lines.map((l) => (
          <div key={l.key} className="flex justify-between gap-3 text-sm">
            <span>{l.quantity} × {l.name}</span>
            <span className="font-medium">{formatMoney(l.price * l.quantity, currency)}</span>
          </div>
        ))}
        <hr className="border-line" />
        {coupon ? (
          <div className="flex items-center justify-between rounded-xl border border-ok/30 bg-ok-soft px-3 py-2 text-xs">
            <span className="font-semibold text-ok">
              Cupón {coupon.code} aplicado · −{coupon.discountPct}%
            </span>
            <button
              type="button"
              onClick={() => {
                setCoupon(null);
                setCouponInput("");
                setCouponErr(null);
              }}
              className="font-semibold text-ok underline underline-offset-2 hover:text-ink"
            >
              Quitar
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <input
              className="input !py-2 text-xs uppercase"
              placeholder="Código de cupón"
              aria-label="Código de cupón"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
            />
            <button type="button" className="btn btn-ghost !px-3 !py-2 text-xs" onClick={applyCoupon}>
              Aplicar
            </button>
          </div>
        )}
        {couponErr && <p className="text-xs text-danger" role="alert">{couponErr}</p>}
        <div className="flex justify-between text-sm"><span>Subtotal</span><span>{formatMoney(subtotal, currency)}</span></div>
        {coupon && (
          <div className="flex justify-between text-sm text-ok">
            <span>Cupón {coupon.code} (−{coupon.discountPct}%)</span>
            <span>−{formatMoney(couponDiscount, currency)}</span>
          </div>
        )}
        <div className="flex justify-between text-sm">
          <span>Envío{selectedCarrier ? ` (${selectedCarrier.carrierName})` : ""}</span>
          <span>
            {isFreeShipping ? (
              <b className="text-ok">Gratis</b>
            ) : !cityId ? (
              "Elige comuna"
            ) : quote.isLoading ? (
              "Calculando…"
            ) : selectedCarrier ? (
              formatMoney(freight, currency)
            ) : (
              "Se confirma al despachar"
            )}
          </span>
        </div>
        <div className="flex justify-between text-lg font-extrabold">
          <span>{effectiveMethod === "MERCADOPAGO" ? "Total a pagar online" : "Total a pagar al recibir"}</span>
          <span>{formatMoney(afterCoupon + freight, currency)}</span>
        </div>
        {apiError && <p className="rounded-xl bg-danger-soft p-3 text-sm text-danger" role="alert">{apiError}</p>}
        {step === 1 ? (
          <button type="button" onClick={goToPayment} className="btn btn-primary w-full !py-4">
            Continuar al pago <ArrowRight className="size-4" />
          </button>
        ) : (
          <>
            <button disabled={submit.isPending} className="btn btn-primary w-full !py-4">
              {submit.isPending
                ? "Procesando…"
                : effectiveMethod === "MERCADOPAGO"
                  ? "Pagar con Mercado Pago"
                  : "Confirmar pedido (pago al recibir)"}
            </button>
          </>
        )}
        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted">
          <ShieldCheck className="size-3.5 text-ok" />
          {effectiveMethod === "MERCADOPAGO"
            ? "Despacho automático apenas se confirme tu pago."
            : "Pagas en efectivo a la transportadora al recibir tu pedido."}
        </p>
        <p className="text-center text-[11px] leading-relaxed text-muted">
          Mercado Pago · Débito · Crédito · Cuotas · Mach · Tenpo
        </p>
      </aside>
    </form>
  );
}
