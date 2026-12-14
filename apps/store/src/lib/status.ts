const ORDER_STATUS: Record<string, string> = {
  ESPERANDO_PAGO: "Esperando pago",
  PAGADO_PENDIENTE_DESPACHO: "Pagado · por despachar",
  PENDIENTE: "Pendiente",
  GUIA_GENERADA: "Guía generada",
  EN_TRANSITO: "En tránsito",
  EN_REPARTO: "En reparto",
  ENTREGADO: "Entregado",
  ENTREGADA: "Entregada",
  CANCELADO: "Cancelado",
  DEVUELTO: "Devuelto",
  PAGO_RECHAZADO: "Pago rechazado",
  NO_ENTREGADO: "No entregado",
  PAID: "Pagado",
  FAILED: "Rechazado",
  PENDING: "Pendiente",
  NOT_REQUIRED: "Contra entrega",
};

export function orderStatusLabel(status?: string | null): string {
  if (!status) return "—";
  const key = status.trim().toUpperCase().replaceAll(" ", "_");
  if (ORDER_STATUS[key]) return ORDER_STATUS[key];
  const text = key.replaceAll("_", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function orderStatusTone(status?: string | null): string {
  const key = (status ?? "").toUpperCase();
  if (key.startsWith("ENTREGAD") || key === "PAID") return "bg-ok-soft text-ok";
  if (key.includes("CANCEL") || key.includes("DEVUELT") || key.includes("RECHAZ") || key.includes("NO ENTREG")) {
    return "bg-danger-soft text-danger";
  }
  if (key.includes("TRANSITO") || key.includes("REPARTO") || key.includes("DESPACH") || key.includes("GUIA")) {
    return "bg-brand-soft text-brand";
  }
  return "bg-warn-soft text-warn";
}
