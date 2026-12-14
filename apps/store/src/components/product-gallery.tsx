"use client";

import Image from "next/image";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Expand, Play, X } from "lucide-react";
import { useDialog } from "./ui/use-dialog";

type MediaItem = { kind: "image"; src: string } | { kind: "video"; src: string; embed?: string };

function videoEmbedUrl(src: string): string | undefined {
  try {
    const u = new URL(src);
    if (u.hostname.includes("youtu.be")) {
      const id = u.pathname.replace("/", "");
      return id ? `https://www.youtube.com/embed/${id}` : undefined;
    }
    if (u.hostname.includes("youtube.com")) {
      const id = u.searchParams.get("v") || u.pathname.split("/").filter(Boolean).pop();
      return id ? `https://www.youtube.com/embed/${id}` : undefined;
    }
    if (u.hostname.includes("vimeo.com")) {
      const id = u.pathname.split("/").filter(Boolean).pop();
      return id ? `https://player.vimeo.com/video/${id}` : undefined;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function ProductGallery({
  images,
  videos = [],
  name,
  discountPct = 0,
  soldOut = false,
}: {
  images: string[];
  videos?: string[];
  name: string;
  discountPct?: number;
  soldOut?: boolean;
}) {
  const items: MediaItem[] = [
    ...images.filter(Boolean).map((src): MediaItem => ({ kind: "image", src })),
    ...videos.filter(Boolean).map((src): MediaItem => ({ kind: "video", src, embed: videoEmbedUrl(src) })),
  ];
  const [active, setActive] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const lightboxRef = useDialog<HTMLDivElement>(lightbox, () => setLightbox(false));
  const current = items[active] ?? items[0];

  const prev = () => setActive((i) => (i - 1 + items.length) % items.length);
  const next = () => setActive((i) => (i + 1) % items.length);

  return (
    <div className="space-y-3">
      <div className="group relative aspect-square overflow-hidden rounded-3xl border border-line bg-card">
        {!current && <div className="grid h-full place-items-center text-muted">Sin imagen</div>}

        {current?.kind === "image" && (
          <Image
            src={current.src}
            alt={name}
            fill
            priority
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        )}

        {current?.kind === "video" &&
          (current.embed ? (
            <iframe
              src={current.embed}
              title={`Video de ${name}`}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <video
              key={current.src}
              src={current.src}
              controls
              playsInline
              preload="metadata"
              className="h-full w-full bg-black object-contain"
            />
          ))}

        <div className="pointer-events-none absolute left-4 top-4 flex gap-2">
          {soldOut && <span className="rounded-full bg-ink px-3 py-1 text-xs font-semibold text-white">Agotado</span>}
          {!soldOut && discountPct > 0 && (
            <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-white">-{discountPct}% OFF</span>
          )}
        </div>

        {current?.kind === "image" && (
          <button
            type="button"
            aria-label="Ampliar imagen"
            onClick={() => setLightbox(true)}
            className="absolute right-4 top-4 rounded-full bg-white/85 p-2.5 text-ink shadow backdrop-blur transition hover:bg-white"
          >
            <Expand className="size-4" />
          </button>
        )}

        {items.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Anterior"
              onClick={prev}
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-2 shadow backdrop-blur hover:bg-white"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Siguiente"
              onClick={next}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-2 shadow backdrop-blur hover:bg-white"
            >
              <ChevronRight className="size-5" />
            </button>
          </>
        )}
      </div>

      {items.length > 1 && (
        <div className="grid grid-cols-5 gap-2">
          {items.slice(0, 5).map((item, i) => (
            <button
              type="button"
              key={`${item.kind}-${item.src}-${i}`}
              onClick={() => setActive(i)}
              className={`relative aspect-square overflow-hidden rounded-xl border-2 bg-card transition ${
                i === active ? "border-brand" : "border-transparent opacity-70 hover:opacity-100"
              }`}
            >
              {item.kind === "image" ? (
                <Image src={item.src} alt={`${name} vista ${i + 1}`} fill sizes="120px" className="object-cover" />
              ) : (
                <div className="grid h-full w-full place-items-center bg-ink text-white">
                  <Play className="size-6 fill-white" />
                </div>
              )}
            </button>
          ))}
        </div>
      )}

      {lightbox && current?.kind === "image" && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setLightbox(false)}
        >
          <div
            ref={lightboxRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Vista ampliada de ${name}`}
            tabIndex={-1}
            className="relative aspect-square w-full max-w-2xl overflow-hidden rounded-panel bg-white outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <Image src={current.src} alt={name} fill sizes="700px" className="object-contain" />
            <button
              type="button"
              aria-label="Cerrar vista ampliada"
              onClick={() => setLightbox(false)}
              className="absolute right-3 top-3 grid size-10 place-items-center rounded-full bg-black/40 text-white hover:bg-black/60"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
