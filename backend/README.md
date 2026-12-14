# FreeMoney · Backend Dropi + landing

Backend REST en Go/Fiber v3 que centraliza **todas** las operaciones de Dropi (productos, pedidos, costos, guías, cartera, recomendados y webhooks) y sirve una landing de tienda lista para vender contraentrega.

Corre directo en Windows con MariaDB local. **No necesita contenedores.**

## Estado actual

- `.env` ya creado desde `.env.example` con `root:2001` y base `dropi`.
- Esquema creado y auto-migrado por GORM al arrancar.
- Modo demo activo: 8 productos, checkout, cotización de flete, guías PDF y cartera simuladas. Se mantiene con `DROPI_DEMO_MODE=true` hasta que Dropi autorice la IP/dominio de la integration key.
- La integration key ya está generada y guardada en `.env`, pero la Integration API responde `401 Access denied` con la IP `186.67.210.128`: Dropi exige autorización previa de su equipo TI.
- API verificada: catálogo, pedidos, webhooks y panel admin responden correctamente.

## Arrancar

```powershell
# 1) Crear la BD si no existe (solo la primera vez)
go run ./cmd/dbinit

# 2) Servir API + landing
go run ./cmd/api
```

Con recarga automática mientras desarrollas:

```powershell
air
# o equivalente: .\dev.ps1
```

URLs:

- Landing: http://localhost:8080
- Salud: http://localhost:8080/healthz
- Metadata de tienda: http://localhost:8080/api/v1/meta
- Panel (demo, sin key mientras `ADMIN_API_KEYS` esté vacío): http://localhost:8080/api/v1/admin/overview
- Seguimiento: http://localhost:8080/tracking?order=<id>

## ¿Necesito algo de tu página?

**Todavía no.** Con el modo demo ya puedo seguir ajustando catálogo, checkout, costos y diseño sin credenciales.

Cuando quieras pasar a datos reales / ajustar la landing a tu marca, sí me ayudaría que me dieras:

1. Del panel de Dropi → **Integraciones**: la `integration key`, la lista exacta de endpoints/payloads de tu cuenta y el dominio/IP autorizado.
2. (Opcional) URL o capturas de la página actual, logo y colores, y los textos comerciales que quieras usar.
3. (Opcional) Un producto real para validar campos, imágenes y variantes.

Mientras tanto, todo se configura por `.env`: las rutas `DROPI_PATH_*` se pueden cambiar sin recompilar.

## Pasar a modo real

La Integration API de Dropi exige que su equipo TI autorice previamente el **dominio y la IP** desde los que se consumen los servicios. Si no, responde `401 Access denied` con la IP del llamador. Solicita esa autorización antes de desactivar el modo demo.

Edita `.env`:

```env
DROPI_BASE_URL=https://api.dropi.cl/integrations
DROPI_INTEGRATION_KEY=tu-key
DROPI_DEMO_MODE=false
DROPI_ORIGIN=https://tu-dominio-autorizado
PUBLIC_BASE_URL=https://tu-dominio-autorizado
DROPI_WEBHOOK_SECRET=un-secreto-largo
ADMIN_API_KEYS=clave-admin-1,clave-admin-2
ALLOWED_ORIGINS=https://tu-dominio-autorizado
```

Luego registra en Dropi este webhook:

```
POST {PUBLIC_BASE_URL}/api/v1/webhooks/dropi?token={DROPI_WEBHOOK_SECRET}
```

Si tu cuenta usa otras rutas, ajusta `DROPI_PATH_PRODUCTS`, `DROPI_PATH_ORDERS`, etc. El panel expone la lista viva en `/api/v1/admin/operations` y permite llamar cualquier ruta con `/api/v1/admin/dropi/raw`.

## Endpoints principales

Públicos (usados por la landing):

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/v1/meta` | Nombre, slogan, WhatsApp, modo |
| GET | `/api/v1/products?q=&category=&favorite=` | Catálogo cacheado |
| GET | `/api/v1/products/:id` | Detalle de producto |
| GET | `/api/v1/categories` · `/departments` · `/cities` · `/carriers` | Datos de referencia |
| POST | `/api/v1/freight/quote` | Cotizar envío por ciudad/productos |
| POST | `/api/v1/orders` | Crear pedido en Dropi (idempotente) |
| GET | `/api/v1/orders/:id` · `/by-guide/:guide` | Estado y guía |
| GET | `/api/v1/orders/:id/label` | PDF de la guía |
| POST | `/api/v1/orders/:id/refresh` | Refrescar estado desde Dropi |
| POST | `/api/v1/webhooks/dropi?token=` | Notificaciones de Dropi |

Admin (cabecera `X-API-Key` cuando `ADMIN_API_KEYS` no está vacío):

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/v1/admin/overview` | Métricas, pedidos y últimos webhooks |
| GET | `/api/v1/admin/recommendations` | Recomendados Dropi + ranking por margen |
| GET | `/api/v1/admin/operations` | Operaciones disponibles de Dropi |
| GET | `/api/v1/admin/events` | Historial de webhooks |
| POST | `/api/v1/admin/sync/catalog` · `/sync/reference` | Sincronización manual |
| POST | `/api/v1/admin/dropi/:operation` | Llamar cualquier función de Dropi |

## Tablas auto-migradas

`products`, `categories`, `cities`, `carriers`, `orders`, `webhook_events`, `sync_state`.

El worker sincroniza catálogo, datos de referencia y estados pendientes según los intervalos del `.env`.

## Pruebas

```powershell
go test ./...
go mod tidy
go build ./...
```
