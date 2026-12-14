# Velkio Store

Tienda pública de Velkio, construida con Next.js 16 (App Router), Tailwind 4, Zustand y TanStack Query.

## Desarrollo

```powershell
# Desde la raíz del monorepo
bun run dev:store
# http://localhost:38420
```

La tienda consume la API en `INTERNAL_API_URL` (servidor) y `NEXT_PUBLIC_API_URL` (navegador). En desarrollo, `next.config.ts` expone un allowlist de rutas bajo `/api/v1/*` y `/assets/products/*`.

## Estructura

- `src/app/`: rutas, metadata, `loading`, `error`, `not-found`, `robots`, `sitemap` y OG image.
- `src/app/cuenta/`: cuenta de cliente (login, registro, pedidos y favoritos).
- `src/components/`: secciones de tienda y flujos cliente (carrito, búsqueda, checkout, tracking).
- `src/components/ui/`: primitivas compartidas — `EmptyState` y `useDialog` para drawers/modales accesibles.
- `src/lib/`: cliente API, formateo de precios, carrito y favoritos persistentes.
- `src/app/globals.css`: tokens visuales, botones, inputs y utilidades. Es la fuente de verdad del sistema visual.

## Convenciones

- No uses hex sueltos ni valores arbitrarios de Tailwind en componentes nuevos; usa los tokens (`bg-card`, `text-ink`, `text-muted`, `border-line`, `text-brand`, `text-accent`, `rounded-card`, `rounded-panel`, `shadow-float`).
- Todo overlay (drawer, modal, lightbox) usa `useDialog` para bloquear scroll, atrapar foco y cerrar con Escape.
- Toda pantalla necesita estados de carga, vacío con acción y error con reintento.
- Las acciones táctiles deben ser visibles sin hover. El hover es un refuerzo, no el único acceso.
- Respeta `prefers-reduced-motion` con `useReducedMotion` en animaciones de Framer Motion.

## Build

```powershell
bun run build
```
