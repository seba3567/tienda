import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Banknote, CheckCircle2, Circle, Package, Receipt, RefreshCw, TrendingUp } from 'lucide-react'
import { api, compactMoney, dateTime, initials, money } from '../lib'
import { PageHeader } from '../components/page-header'
import { StatusBadge } from '../components/status-badge'
import { EmptyState } from '../components/empty-state'

const ranges = [
  { label: 'Hoy', days: 1 },
  { label: '7d', days: 7 },
  { label: '30d', days: 30 },
  { label: 'Todo', days: 0 },
]

type MetricKey = 'ventas' | 'margen' | 'pedidos'

function DarkTooltip({
  active,
  payload,
  label,
  isMoney,
}: {
  active?: boolean
  payload?: { value?: number }[]
  label?: string
  isMoney: boolean
}) {
  if (!active || !payload?.length) return null
  const val = Number(payload[0]?.value ?? 0)
  return (
    <div className="rounded-lg bg-tip px-3 py-2 text-white shadow-lg">
      <p className="num text-[15px] font-semibold leading-tight">{isMoney ? money(val) : `${val} pedidos`}</p>
      <p className="mt-0.5 text-[11px] text-white/70">{label}</p>
    </div>
  )
}

export default function Dashboard() {
  const qc = useQueryClient()
  const [days, setDays] = useState(14)
  const [metric, setMetric] = useState<MetricKey>('ventas')

  const { data, isLoading, isFetching, isError } = useQuery({
    queryKey: ['overview', days],
    queryFn: () => api.admin.overview(days || undefined),
    placeholderData: (prev) => prev,
    refetchInterval: 30_000,
  })

  const sync = useMutation({
    mutationFn: api.admin.syncCatalog,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['overview'] }),
  })

  if (isLoading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-40 animate-pulse rounded-lg bg-soft" />
        <div className="panel grid h-28 grid-cols-4 divide-x divide-line">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="m-4 animate-pulse rounded bg-soft" />)}
        </div>
        <div className="panel h-72 animate-pulse bg-soft" />
      </div>
    )
  }

  if (isError && !data) {
    return (
      <div className="panel flex items-center justify-between p-5">
        <p className="text-sm text-down">No se pudo cargar el resumen desde MariaDB.</p>
        <button className="btn btn-ghost" onClick={() => qc.invalidateQueries({ queryKey: ['overview'] })}>
          Reintentar
        </button>
      </div>
    )
  }
  if (!data) return null

  const o = data.overview
  const stale = isFetching && !isLoading
  const marginPct = o.revenue > 0 ? `${((o.margin / o.revenue) * 100).toFixed(1)}%` : '—'

  const chart = (o.daily ?? []).map((d) => ({
    day: new Date(d.date + 'T12:00:00').toLocaleDateString('es-CL', { day: '2-digit', month: 'short' }),
    ventas: d.revenue,
    margen: d.margin,
    pedidos: d.orders,
  }))

  const activeColor = metric === 'pedidos' ? 'var(--color-accent)' : 'var(--color-money)'
  const activeIsMoney = metric !== 'pedidos'

  const breakdown = [
    { name: 'Costo Dropi', value: o.productCost, color: 'bg-ink-2/60' },
    { name: 'Flete', value: o.freight, color: 'bg-accent/70' },
    { name: 'Comisión', value: o.commission, color: 'bg-warn/80' },
    { name: 'Margen neto', value: o.margin, color: 'bg-money' },
  ]
  const totalBase = Math.max(o.revenue, 1)
  const r = data.readiness
  const statusEntries = Object.entries(o.byStatus ?? {})

  const kpis = [
    {
      key: 'ventas' as MetricKey,
      label: 'Ventas',
      value: o.orders > 0 ? money(o.revenue) : '$0',
      sub: o.orders > 0 ? `${o.orders} pedidos` : '—',
      icon: Banknote,
      selectable: true,
    },
    {
      key: 'margen' as MetricKey,
      label: 'Margen neto',
      value: o.orders > 0 ? money(o.margin) : '$0',
      sub: marginPct,
      icon: TrendingUp,
      selectable: true,
    },
    {
      key: 'pedidos' as MetricKey,
      label: 'Pedidos',
      value: String(o.orders),
      sub: `${o.delivered} entreg. · ${o.pending} pend.`,
      icon: Package,
      selectable: true,
    },
    {
      key: 'ticket' as const,
      label: 'Ticket promedio',
      value: o.orders > 0 ? money(o.avgTicket) : '—',
      sub: o.cancelled > 0 ? `${o.cancelled} cancel.` : 'CLP',
      icon: Receipt,
      selectable: false,
    },
  ]

  return (
    <div className={`space-y-5 transition-opacity ${stale ? 'opacity-50' : ''}`}>
      <PageHeader
        title="Resumen"
        description={`Ventas, margen y actividad reciente · sincronizado ${dateTime(data.lastCatalogSync)}`}
        actions={
          <>
            <div className="inline-flex rounded-lg bg-soft p-0.5 ring-1 ring-line" role="group" aria-label="Rango de fechas">
              {ranges.map((item) => (
                <button
                  key={item.label}
                  onClick={() => setDays(item.days)}
                  aria-pressed={days === item.days}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    days === item.days
                      ? 'bg-card text-ink shadow-xs ring-1 ring-line'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button className="btn btn-ghost" disabled={sync.isPending} onClick={() => sync.mutate()}>
              <RefreshCw className={`size-3.5 ${sync.isPending ? 'animate-spin' : ''}`} strokeWidth={1.4} />
              Sincronizar
            </button>
          </>
        }
      />

      {/* Monitor de salud del sistema en tiempo real */}
      {r && (
        <div className="panel flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <span className="text-xs font-medium text-ink">Salud del sistema</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <CheckChip ok={r.dropiLive} label="Dropi Live" />
            <CheckChip ok={r.mercadoPagoLive} label="Mercado Pago" />
            <CheckChip ok={Boolean(r.mpWebhookSecret)} label="Firma MP" />
            <CheckChip ok={Boolean(r.alertsEnabled)} label="Alertas" />
            <CheckChip ok={Boolean(r.smtpEnabled)} label="SMTP" />
            <CheckChip ok={r.whatsappConfigured} label="WhatsApp" />
            <CheckChip ok={r.adminKeySet} label="Admin Key" />
            <CheckChip ok={r.corsRestricted} label="CORS" />
            {(r.outOfStockCount ?? 0) > 0 && (
              <span className="text-warn font-medium">{r.outOfStockCount} sin stock</span>
            )}
          </div>
          <Link to="/settings" className="text-xs font-medium text-accent hover:underline">
            Configurar →
          </Link>
        </div>
      )}

      {/* Tira KPI unificada en una sola tarjeta con divisores hairline */}
      <div className="panel grid grid-cols-2 divide-y divide-line overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {kpis.map(({ key, label, value, sub, icon: Icon, selectable }) => {
          const selected = selectable && metric === key
          const Tag = selectable ? 'button' : 'div'
          return (
            <Tag
              key={key}
              {...(selectable ? { type: 'button' as const, onClick: () => setMetric(key as MetricKey) } : {})}
              className={`flex flex-col justify-between p-4 text-left transition ${
                selectable ? 'cursor-pointer hover:bg-soft/60' : ''
              } ${selected ? 'bg-accent/[0.06] ring-1 ring-inset ring-accent/20' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-ink-2">{label}</span>
                <span className="grid size-7 place-items-center rounded-md bg-soft text-muted">
                  <Icon className="size-3.5" strokeWidth={1.35} />
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <span className="num text-[26px] font-semibold tracking-tight text-ink">{value}</span>
                <span className="num text-xs text-muted">{sub}</span>
              </div>
            </Tag>
          )
        })}
      </div>

      {/* Gráfico principal + Desglose financiero con barras 3px */}
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="panel p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[14px] font-medium text-ink">
              {metric === 'ventas' ? 'Ventas diarias' : metric === 'margen' ? 'Margen diario' : 'Pedidos diarios'}
            </h2>
            <span className="text-xs text-muted">CLP · bruto antes de devoluciones</span>
          </div>
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart data={chart} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="velkioArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={activeColor} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={activeColor} stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--color-line)" vertical={false} />
                <XAxis dataKey="day" stroke="var(--color-muted)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis
                  stroke="var(--color-muted)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => (activeIsMoney ? compactMoney(Number(v)) : String(v))}
                />
                <Tooltip content={<DarkTooltip isMoney={activeIsMoney} />} />
                <Area
                  type="monotone"
                  dataKey={metric}
                  stroke={activeColor}
                  fill="url(#velkioArea)"
                  strokeWidth={2}
                  activeDot={{ r: 4, fill: activeColor, stroke: 'var(--color-card)', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel flex flex-col justify-between p-5">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[14px] font-medium text-ink">Desglose de ingresos</h2>
              <span className="num text-xs text-muted">{o.revenue > 0 ? money(o.revenue) : '—'}</span>
            </div>
            <div className="space-y-4">
              {breakdown.map((b) => {
                const pct = o.revenue > 0 ? Math.max(0, Math.min(100, (b.value / totalBase) * 100)) : 0
                return (
                  <div key={b.name} className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-[13px]">
                      <span className="text-ink-2">{b.name}</span>
                      <span className="num font-medium text-ink">
                        {o.revenue > 0 ? money(b.value) : '—'}
                        {o.revenue > 0 && <span className="ml-1.5 text-xs text-muted">{pct.toFixed(0)}%</span>}
                      </span>
                    </div>
                    <div className="h-[3px] w-full overflow-hidden rounded-full bg-line">
                      <div className={`h-full rounded-full ${b.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {statusEntries.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-1.5 border-t border-line pt-4">
              {statusEntries.map(([st, count]) => (
                <span key={st} className="inline-flex items-center gap-1.5">
                  <StatusBadge status={st} />
                  <span className="num text-[11px] text-muted">{count}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Actividad reciente */}
      <div className="panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-[14px] font-medium text-ink">Pedidos recientes</h2>
          <Link to="/orders" className="text-xs font-medium text-accent hover:underline">
            Ver todos →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Fecha</th>
                <th>Estado</th>
                <th className="text-right">Total</th>
                <th className="text-right">Margen</th>
              </tr>
            </thead>
            <tbody>
              {data.recentOrders.map((ord) => (
                <tr key={ord.id} className="hover:bg-soft/50">
                  <td>
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent/10 text-[11px] font-semibold text-accent">
                        {initials(ord.customer.name)}
                      </span>
                      <div>
                        <p className="font-medium text-ink">{ord.customer.name}</p>
                        <p className="text-xs text-muted">{ord.customer.city || '—'}</p>
                      </div>
                    </div>
                  </td>
                  <td className="num text-muted">{dateTime(ord.createdAt)}</td>
                  <td>
                    <StatusBadge status={ord.status} />
                  </td>
                  <td className="num text-right font-medium text-ink">{money(ord.total)}</td>
                  <td className={`num text-right font-medium ${ord.costs.margin < 0 ? 'text-down' : 'text-money'}`}>
                    {money(ord.costs.margin)}
                  </td>
                </tr>
              ))}
              {data.recentOrders.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-4">
                    <EmptyState
                      icon={Package}
                      title="Aún no hay pedidos"
                      description="Los pedidos aparecerán aquí tras la primera compra."
                      compact
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function CheckChip({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${ok ? 'text-money' : 'text-muted'}`}>
      {ok ? <CheckCircle2 className="size-3.5" strokeWidth={1.5} /> : <Circle className="size-3.5" strokeWidth={1.3} />}
      {label}
    </span>
  )
}
