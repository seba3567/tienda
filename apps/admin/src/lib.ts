import { createClient } from '@freemoney/api'

const KEY = 'freemoney-admin-key'
export const getKey = () => localStorage.getItem(KEY)
export const setKey = (k: string | null) => (k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY))

export const API_URL = import.meta.env.VITE_API_URL ?? ''

export const api = createClient({
  baseUrl: API_URL,
  adminKey: getKey,
})

export const imageUrl = (src?: string) => (src ? (src.startsWith('/') ? API_URL + src : src) : undefined)

export const money = (v: number, currency = 'CLP') =>
  new Intl.NumberFormat('es-CL', { style: 'currency', currency, maximumFractionDigits: 0 }).format(v)

export const compactMoney = (v: number) => {
  const abs = Math.abs(v)
  const sign = v < 0 ? '−' : ''
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1).replace('.0', '')}M`
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}k`
  return `${sign}$${Math.round(abs)}`
}

export const dateTime = (iso: string) =>
  iso ? new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'

export const initials = (name?: string) =>
  (name ?? '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? '')
    .join('') || '?'

export function statusColor(status: string) {
  const s = status.toUpperCase()
  if (s.startsWith('ENTREGAD') || s === 'PAID') return 'text-up bg-up/10'
  if (s.includes('CANCEL') || s.includes('DEVUELT') || s.includes('ANULAD') || s.includes('RECHAZ') || s.includes('NO ENTREG')) {
    return 'text-down bg-down/10'
  }
  return 'text-warn bg-warn/12'
}

const STATUS_LABELS: Record<string, string> = {
  ESPERANDO_PAGO: 'Esperando pago',
  PAGADO_PENDIENTE_DESPACHO: 'Pagado · por despachar',
  PENDIENTE: 'Pendiente',
  GUIA_GENERADA: 'Guía generada',
  EN_TRANSITO: 'En tránsito',
  EN_REPARTO: 'En reparto',
  ENTREGADO: 'Entregado',
  ENTREGADA: 'Entregada',
  CANCELADO: 'Cancelado',
  DEVUELTO: 'Devuelto',
  PAGO_RECHAZADO: 'Pago rechazado',
  NO_ENTREGADO: 'No entregado',
  PAID: 'Pagado',
  FAILED: 'Rechazado',
  PENDING: 'Pendiente',
  APPROVED: 'Aprobado',
}

/** Convierte enums del backend en etiquetas legibles para el operador. */
export function humanizeStatus(status?: string | null): string {
  if (!status) return '—'
  const key = status.trim().toUpperCase().replace(/\s+/g, '_')
  if (STATUS_LABELS[key]) return STATUS_LABELS[key]
  const text = key.replaceAll('_', ' ').toLowerCase()
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function paymentLabel(method?: string, paymentStatus?: string): string {
  if (method === 'MERCADOPAGO') {
    if (paymentStatus === 'PAID') return 'MP · Pagado'
    if (paymentStatus === 'FAILED') return 'MP · Rechazado'
    return 'MP · Pendiente'
  }
  return 'Contra entrega'
}

