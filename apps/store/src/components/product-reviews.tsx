"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Star } from "lucide-react";
import { api } from "@/lib/api";

export function ProductReviews({ productId }: { productId: string }) {
  const qc = useQueryClient();
  const reviews = useQuery({ queryKey: ["reviews", productId], queryFn: () => api.reviews(productId) });
  const [openForm, setOpenForm] = useState(false);
  const [orderId, setOrderId] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const submit = useMutation({
    mutationFn: () => api.createReview(productId, { orderId: orderId.trim(), rating, comment: comment.trim() }),
    onSuccess: () => {
      setOrderId("");
      setComment("");
      setOpenForm(false);
      setMsg("¡Gracias! Tu reseña verificada fue publicada.");
      qc.invalidateQueries({ queryKey: ["reviews", productId] });
    },
    onError: (e: Error) => setMsg(e.message),
  });

  const list = reviews.data?.objects ?? [];
  const avg = list.length > 0 ? list.reduce((a, r) => a + r.rating, 0) / list.length : 0;

  return (
    <section className="mt-16 border-t border-line pt-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">Opiniones de compradores verificados</h2>
          {list.length > 0 ? (
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
              <Star className="size-4 fill-amber-400 text-amber-400" />
              <b className="text-ink">{avg.toFixed(1)}</b> ({list.length} {list.length === 1 ? "reseña verificada" : "reseñas verificadas"})
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted">Aún no hay reseñas para este producto. Solo clientes con pedido verificado pueden opinar.</p>
          )}
        </div>
        <button type="button" onClick={() => { setOpenForm((v) => !v); setMsg(null); }} className="btn btn-ghost text-sm">
          {openForm ? "Cancelar" : "Escribir reseña"}
        </button>
      </div>

      {msg && <p className="mt-3 text-sm font-medium text-brand">{msg}</p>}

      {openForm && (
        <form
          onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}
          className="mt-5 max-w-xl space-y-3 rounded-2xl border border-line bg-card p-5 text-sm"
        >
          <p className="text-xs text-muted">Para evitar reseñas falsas, validamos el código de tu pedido pagado o entregado.</p>
          <input
            className="input"
            placeholder="ID de tu pedido (ej: a1b2c3d4-...)"
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            required
          />
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} estrellas`}>
                <Star className={`size-6 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-line"}`} />
              </button>
            ))}
          </div>
          <textarea
            className="input min-h-24"
            placeholder="Cuéntanos qué te pareció el producto y el despacho…"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            required
          />
          <button type="submit" disabled={submit.isPending} className="btn btn-primary text-sm">
            {submit.isPending ? "Verificando…" : "Publicar reseña verificada"}
          </button>
        </form>
      )}

      {list.length > 0 && (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {list.map((r) => (
            <div key={r.id} className="rounded-2xl border border-line bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-sm">
                  <span>{r.authorName}</span>
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-ok/10 px-2 py-0.5 text-[11px] font-medium text-ok">
                    <BadgeCheck className="size-3" /> Compra verificada
                  </span>
                </div>
                <div className="flex">
                  {Array.from({ length: r.rating }).map((_, i) => (
                    <Star key={i} className="size-3.5 fill-amber-400 text-amber-400" />
                  ))}
                </div>
              </div>
              <p className="mt-2 text-sm text-muted">{r.comment}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
