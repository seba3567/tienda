import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, FileText, MessageCircle, PackageSearch, RefreshCw, Send, Trash2, X } from 'lucide-react'
import type { Order } from '@freemoney/api'
import { api, dateTime, initials, money, paymentLabel } from '../lib'
import { PageHeader } from '../components/page-header'
import { StatusBadge } from '../components/status-badge'
import { EmptyState } from '../components/empty-state'
import { useDialog } from '../components/use-dialog'
import { confirmDialog } from '../components/confirm-store'
import { toast } from '../components/toast-store'

export default function Orders() {
  const qc = useQueryClient()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState<Order | null>(null)
  const drawerRef = useDialog<HTMLElement>(Boolean(selected), () => setSelected(null))
  const { data, isLoading } = useQuery({
    queryKey: ['orders', q, status],
    queryFn: () => api.admin.orders({ q, status, limit: 200 }),
    placeholderData: (prev) => prev,
  })
  const refresh = useMutation({
    mutationFn: (id: string) => api.admin.refreshOrder(id),
    onSuccess: (o) => {
      setSelected(o)
      qc.invalidateQueries({ queryKey: ['orders'] })
      toast.success('Estado actualizado.')
    },
  })
  const dispatch = useMutation({
    mutationFn: (id: string) => api.admin.dispatchOrder(id),
    onSuccess: (o) => {
      setSelected(o)
      qc.invalidateQueries({ queryKey: ['orders'] })
      qc.invalidateQueries({ queryKey: ['overview'] })
      toast.success('Pedido enviado a Dropi.')
    },
  })
  const removeOrder = useMutation({
    mutationFn: (id: string) => api.admin.deleteOrder(id),
    onSuccess: () => {
      setSelected(null)
      qc.invalidateQueries({ queryKey: ['orders'] })
      qc.invalidateQueries({ queryKey: ['overview'] })
      toast.success('Pedido eliminado.')
    },
  })
  const openLabel = async (id: string) => {
    const blob = await api.admin.label(id)
    window.open(URL.createObjectURL(blob), '_blank')
  }
  const exportCsv = () => {
    const rows = data?.objects ?? []
    if (!rows.length) return
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const header = ['Fecha', 'ID', 'DropiID', 'Cliente', 'Telefono', 'Comuna', 'Pago', 'Estado', 'Total', 'Costo', 'Flete', 'Comision', 'Margen', 'Guia']
    const lines = [
      header.join(','),
      ...rows.map((o) =>
        [
          o.createdAt, o.id, o.dropiOrderId, o.customer.name, o.customer.phone, o.customer.city,
          o.paymentMethod, o.status, o.total, o.costs.productCost, o.costs.freightCost, o.costs.commission, o.costs.margin, o.guide,
        ].map(esc).join(','),
      ),
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `pedidos-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pedidos"
        description="Gestiona pagos, despachos y guías de todos tus canales."
        actions={
          <button className="btn btn-ghost" disabled={!data?.objects.length} onClick={exportCsv}>
            <Download className="size-3.5" strokeWidth={1.4} /> Exportar CSV
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg bg-soft p-0.5 ring-1 ring-line" role="group" aria-label="Filtros rápidos de pedidos">
          {[
            { label: 'Todos', val: '' },
            { label: 'Pagados sin despachar', val: 'PAGADO_PENDIENTE_DESPACHO' },
            { label: 'Pagos abandonados', val: 'ESPERANDO_PAGO' },
            { label: 'Entregados', val: 'ENTREGADO' },
          ].map((tab) => (
            <button
              key={tab.label}
              onClick={() => setStatus(tab.val)}
              aria-pressed={status === tab.val}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                status === tab.val ? 'bg-card text-ink shadow-xs ring-1 ring-line' : 'text-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <input
          className="input w-full sm:w-64"
          placeholder="Buscar por ID, cliente o teléfono…"
          aria-label="Buscar pedidos"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filtrar por estado">
          <option value="">Todos los estados</option>
          {['ESPERANDO_PAGO', 'PAGADO_PENDIENTE_DESPACHO', 'PENDIENTE', 'GUIA_GENERADA', 'EN TRANSITO', 'ENTREGADO', 'CANCELADO', 'DEVUELTO', 'PAGO_RECHAZADO'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>

      <div className="panel overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Fecha</th>
              <th>Pago</th>
              <th>Guía</th>
              <th>Estado</th>
              <th className="text-right">Total</th>
              <th className="text-right">Margen</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && <tr><td colSpan={7} className="py-8 text-center text-muted">Cargando…</td></tr>}
            {data?.objects.map((o) => (
              <tr key={o.id} className="cursor-pointer hover:bg-soft/50" onClick={() => setSelected(o)}>
                <td>
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent/10 text-[11px] font-semibold text-accent">
                      {initials(o.customer.name)}
                    </span>
                    <div>
                      <p className="font-medium text-ink">{o.customer.name}</p>
                      <p className="text-xs text-muted">{o.customer.city || '—'}</p>
                    </div>
                  </div>
                </td>
                <td className="num text-muted">{dateTime(o.createdAt)}</td>
                <td className="text-xs text-ink-2">{paymentLabel(o.paymentMethod, o.paymentStatus)}</td>
                <td className="num text-muted">{o.guide || '—'}</td>
                <td>
                  <StatusBadge status={o.status} />
                </td>
                <td className="num text-right font-medium text-ink">{money(o.total)}</td>
                <td className={`num text-right font-medium ${o.costs.margin < 0 ? 'text-down' : 'text-money'}`}>{money(o.costs.margin)}</td>
              </tr>
            ))}
            {data?.objects.length === 0 && (
              <tr>
                <td colSpan={7} className="p-4">
                  <EmptyState
                    icon={PackageSearch}
                    title={q || status ? 'No hay pedidos con esos filtros' : 'Aún no hay pedidos'}
                    description={
                      q || status
                        ? 'Prueba con otro estado o limpia la búsqueda.'
                        : 'Los pedidos aparecerán aquí tras la primera compra.'
                    }
                    compact
                    action={
                      q || status ? (
                        <button className="btn btn-ghost btn-sm" onClick={() => { setQ(''); setStatus('') }}>
                          Limpiar filtros
                        </button>
                      ) : undefined
                    }
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="fixed inset-0 z-30 flex justify-end bg-black/30 backdrop-blur-[1px]" onClick={() => setSelected(null)}>
          <aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-detail-title"
            tabIndex={-1}
            className="pb-safe flex h-full w-full max-w-md flex-col border-l border-line bg-card shadow-2xl outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 id="order-detail-title" className="text-[15px] font-semibold text-ink">Pedido</h2>
                <code className="text-[11px] text-muted">{selected.id}</code>
              </div>
              <button className="btn btn-ghost !p-1.5" onClick={() => setSelected(null)} aria-label="Cerrar detalle del pedido">
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto p-5 text-[13px]">
              <div className="flex flex-wrap gap-1.5">
                <StatusBadge status={selected.status} className="!px-2.5 !py-1 !text-xs" />
                {selected.carrierName && (
                  <span className="rounded-md bg-soft px-2.5 py-1 text-xs text-ink-2">{selected.carrierName}</span>
                )}
              </div>

              <div className="space-y-1">
                <p className="font-medium text-ink">{selected.customer.name} · {selected.customer.phone}</p>
                <p className="text-ink-2">{selected.customer.address}, {selected.customer.city}</p>
                {selected.customer.notes && <p className="text-xs text-muted">{selected.customer.notes}</p>}
              </div>

              <div className="divide-y divide-line rounded-lg bg-soft px-3">
                {selected.items.map((it, i) => (
                  <div key={i} className="flex justify-between py-2 text-xs">
                    <span><b className="num">{it.quantity}×</b> {it.name}</span>
                    <span className="num font-medium">{money(it.unitPrice * it.quantity)}</span>
                  </div>
                ))}
              </div>

              <div className="num space-y-1.5 border-t border-line pt-3 text-xs">
                <div className="flex justify-between"><span>Venta</span><span>{money(selected.costs.saleTotal)}</span></div>
                <div className="flex justify-between text-muted"><span>Costo Dropi</span><span>−{money(selected.costs.productCost)}</span></div>
                <div className="flex justify-between text-muted"><span>Flete</span><span>−{money(selected.costs.freightCost)}</span></div>
                <div className="flex justify-between text-muted"><span>Comisión</span><span>−{money(selected.costs.commission)}</span></div>
                <div className="flex justify-between border-t border-line pt-2 text-sm font-semibold">
                  <span>Margen ({selected.costs.marginPct}%)</span>
                  <span className={selected.costs.margin < 0 ? 'text-down' : 'text-money'}>{money(selected.costs.margin)}</span>
                </div>
              </div>

              <p className="text-xs text-muted">Dropi: {selected.dropiOrderId || '—'} · {dateTime(selected.updatedAt)}</p>

              <div className="flex flex-wrap gap-2">
                {selected.paymentStatus === 'PAID' && !selected.dropiOrderId && (
                  <button className="btn" disabled={dispatch.isPending} onClick={() => dispatch.mutate(selected.id)}>
                    <Send className="size-3.5" /> {dispatch.isPending ? 'Enviando…' : 'Reintentar envío a Dropi'}
                  </button>
                )}
                <button className="btn btn-ghost" disabled={refresh.isPending} onClick={() => refresh.mutate(selected.id)}>
                  <RefreshCw className="size-3.5" /> Actualizar
                </button>
                {selected.dropiOrderId && (
                  <button className="btn" onClick={() => openLabel(selected.id)}>
                    <FileText className="size-3.5" /> Guía PDF
                  </button>
                )}
                {selected.customer.phone && (
                  <a
                    className="btn btn-ghost text-money"
                    href={`https://wa.me/${selected.customer.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                      selected.status === 'ESPERANDO_PAGO' && selected.paymentUrl
                        ? `Hola ${selected.customer.name}, tu pedido en Velkio está listo. Puedes completar el pago aquí: ${selected.paymentUrl}`
                        : `Hola ${selected.customer.name}, te escribimos por tu pedido ${selected.id.slice(0, 8)} (estado: ${selected.status}).`,
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MessageCircle className="size-3.5" /> {selected.status === 'ESPERANDO_PAGO' ? 'Enviar link de pago' : 'WhatsApp'}
                  </a>
                )}
                <button
                  className="btn btn-danger"
                  disabled={removeOrder.isPending}
                  onClick={async () => {
                    const confirmed = await confirmDialog({
                      title: 'Eliminar pedido',
                      description: `Se eliminará el pedido de ${selected.customer.name} y su historial local. Esta acción no se puede deshacer.`,
                      confirmLabel: 'Eliminar pedido',
                      tone: 'danger',
                    })
                    if (confirmed) removeOrder.mutate(selected.id)
                  }}
                >
                  <Trash2 className="size-3.5" /> Eliminar
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
