# Velkio Admin

Panel de administración de la tienda Velkio. Consume la API de `backend/` mediante `@freemoney/api`.

## Desarrollo

```powershell
# Desde la raíz del monorepo
bun run dev:admin
# http://localhost:38430
```

La API se proxifica a `http://127.0.0.1:38410` desde `vite.config.ts`. Puedes sobreescribirla con `VITE_API_URL`.

## Estructura

- `src/App.tsx`: shell, navegación, login y error boundary.
- `src/pages/`: una pantalla por dominio (resumen, pedidos, productos, cartera, configuración…).
- `src/components/`: primitivas del panel — `PageHeader`, `EmptyState`, `StatusBadge`, `Toaster`, `ConfirmHost` y `useDialog` para drawers/modales accesibles.
- `src/index.css`: tokens de color, tipografía, tablas y utilidades. No agregues hex sueltos en componentes.

## Convenciones

- Toda mutación debe dar feedback: éxito con `toast.success(...)`; los errores se muestran automáticamente desde `MutationCache` en `main.tsx`.
- Toda acción destructiva pasa por `confirmDialog(...)`, nunca por `window.confirm`.
- Drawers y modales usan `useDialog` para bloquear scroll, atrapar foco y cerrar con Escape.
- Estados de pedido y pago se muestran con `StatusBadge` / `paymentLabel`, nunca con el enum crudo del backend.
- En tablas: incluye skeleton de carga, estado vacío con acción y error con reintento.
