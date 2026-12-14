type EventName = "view_item" | "add_to_cart" | "begin_checkout" | "purchase" | "search" | "login";

type Payload = Record<string, unknown>;

declare global {
  interface Window {
    dataLayer?: Payload[];
  }
}

/**
 * Analytics sin dependencias: deja los eventos en `window.dataLayer` para
 * conectarlos luego a GTM, GA4, Meta Pixel o el proveedor que se elija.
 */
export function track(event: EventName, payload: Payload = {}) {
  if (typeof window === "undefined") return;
  const data = { event, ...payload, timestamp: Date.now() };
  window.dataLayer = window.dataLayer ?? [];
  window.dataLayer.push(data);
  if (process.env.NODE_ENV !== "production") {
    console.debug("[analytics]", data);
  }
}
