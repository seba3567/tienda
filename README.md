# FreeMoney / Velkio

Monorepo del ecommerce conectado a Dropi.

| Carpeta | Qué es | Stack | Puerto |
|---|---|---|---|
| `backend/` | API (Go + Fiber + MariaDB) que habla con Dropi | Go | 38410 |
| `apps/store/` | Tienda pública | Next.js 16, Tailwind 4, Zustand, TanStack Query, Framer Motion | 38420 |
| `apps/admin/` | Panel de administración | Vite, React 19, Tailwind 4, Recharts | 38430 |
| `packages/api/` | Cliente TypeScript tipado compartido | TypeScript | — |

## Arrancar

```powershell
# 1) Backend (necesita MariaDB iniciada: servicio "MariaDB", requiere admin)
cd backend; go run ./cmd/dbinit; go run ./cmd/api

# 2) Frontends (desde la raíz)
bun install
bun run dev:store    # http://localhost:38420
bun run dev:admin    # http://localhost:38430
```

Variables: `apps/store/.env.example` (`NEXT_PUBLIC_API_URL`, `INTERNAL_API_URL`) y `VITE_API_URL` en el admin.

## Frontend

- **Tienda** (`apps/store`): App Router con componentes de servidor para catálogo/ficha y componentes cliente para carrito, búsqueda y checkout. Los tokens visuales viven en `src/app/globals.css`; las primitivas de UI en `src/components/ui/`.
- **Admin** (`apps/admin`): SPA con React Router. Tokens en `src/index.css`; primitivas y feedback (toasts, confirmaciones, drawers accesibles) en `src/components/`.
- Ambos usan la misma escala semántica: superficies, tinta, marca, acento y estados (`ok`, `warn`, `danger`). Evita hex sueltos y valores arbitrarios de Tailwind en componentes nuevos.
- Estados obligatorios en pantallas nuevas: carga (skeleton), vacío con acción, error con reintento y foco visible.

## Cuenta de clientes

- La tienda permite **registro e inicio de sesión** en `/cuenta` con sesión opaca en cookie `HttpOnly` (`SameSite=Lax`); el token se guarda hasheado en MariaDB.
- Los pedidos creados con sesión activa quedan vinculados a la cuenta y aparecen en **Mis pedidos** con estado, guía y acceso al seguimiento.
- Los **favoritos** se sincronizan con la cuenta; como invitado siguen guardándose en el dispositivo.
- El checkout sigue aceptando **compra como invitado** y completa nombre, correo y teléfono si hay sesión.
- Endpoints: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`, `GET /api/v1/account/orders`, `GET /api/v1/account/favorites` y `PUT /api/v1/account/favorites`.

## Seguridad (backend)

- El precio y el costo de cada línea salen siempre del catálogo; el cliente solo manda `productId`, `variantId` y `quantity`.
- Públicos: catálogo, cotización, crear pedido y `GET /orders/:id` (vista reducida, sin teléfono ni dirección).
- Solo admin (`X-API-Key`): listado de pedidos, detalle completo, guía PDF, refrescar estado y todo `/admin/*`.
- En producción define `ADMIN_API_KEYS` y `ALLOWED_ORIGINS` con tus dominios reales.
