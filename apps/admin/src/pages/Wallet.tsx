import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, RefreshCw, Wallet as WalletIcon } from 'lucide-react'
import { api, dateTime, money } from '../lib'
import { PageHeader } from '../components/page-header'
import { EmptyState } from '../components/empty-state'
import { StatusBadge } from '../components/status-badge'
import { confirmDialog } from '../components/confirm-store'
import { toast } from '../components/toast-store'

export default function Wallet() {
  const qc = useQueryClient()
  const [copied, setCopied] = useState(false)
  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ['wallet'],
    queryFn: api.admin.wallet,
  })
  const recon = useQuery({
    queryKey: ['wallet-reconciliation'],
    queryFn: api.admin.walletReconciliation,
  })
  const markDone = useMutation({
    mutationFn: api.admin.markWalletReconciled,
    onSuccess: () => {
      toast.success('Reposición marcada como recargada.')
      qc.invalidateQueries({ queryKey: ['wallet-reconciliation'] })
    },
  })

  const rows = data?.objects ?? []
  const paid = rows.filter((r) => r.status.toUpperCase() === 'PAGADO').reduce((s, r) => s + r.amount, 0)
  const pending = rows.filter((r) => r.status.toUpperCase() !== 'PAGADO').reduce((s, r) => s + r.amount, 0)
  const rec = recon.data

  const copyAmount = () => {
    if (!rec) return
    navigator.clipboard.writeText(String(Math.round(rec.toReplenishDropi)))
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className={`space-y-5 transition-opacity ${isFetching && !isLoading ? 'opacity-50' : ''}`}>
      <PageHeader
        title="Cartera Dropi"
        description="Saldo, movimientos y conciliación de reposiciones."
        actions={
          <button className="btn btn-ghost" disabled={isFetching} onClick={() => { refetch(); recon.refetch() }}>
            <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} strokeWidth={1.4} /> Actualizar
          </button>
        }
      />

      {/* Bloque de conciliación Mercado Pago → Billetera Dropi */}
      {rec && (
        <div className="panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
            <div>
              <h2 className="text-[14px] font-medium text-ink">Reposición Mercado Pago → Dropi</h2>
              <p className="text-xs text-muted">
                {rec.ordersCount} pedidos MP pagados
                {rec.lastReconciledAt ? ` desde ${dateTime(rec.lastReconciledAt)}` : ' acumulados'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button className="btn btn-ghost" disabled={rec.toReplenishDropi <= 0} onClick={copyAmount}>
                {copied ? <Check className="size-3.5 text-money" /> : <Copy className="size-3.5" />}
                {copied ? 'Copiado' : 'Copiar monto'}
              </button>
              <button
                className="btn"
                disabled={markDone.isPending || rec.ordersCount === 0}
                onClick={async () => {
                  const confirmed = await confirmDialog({
                    title: 'Marcar reposición como recargada',
                    description:
                      'Confirma solo si ya cargaste el monto indicado en tu billetera Dropi. El contador se reiniciará para el próximo periodo.',
                    confirmLabel: 'Sí, ya recargué',
                    tone: 'default',
                  })
                  if (confirmed) markDone.mutate()
                }}
              >
                Marcar como recargado
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 divide-y divide-line lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            <div className="p-4">
              <p className="text-xs text-muted">A reponer en Dropi</p>
              <p className="num mt-1 text-2xl font-semibold text-accent">{money(rec.toReplenishDropi)}</p>
              <p className="text-[11px] text-muted">Costo + flete</p>
            </div>
            <div className="p-4">
              <p className="text-xs text-muted">Tu ganancia limpia en MP</p>
              <p className="num mt-1 text-2xl font-semibold text-money">{money(rec.netProfit)}</p>
              <p className="text-[11px] text-muted">Libre para retirar</p>
            </div>
            <div className="p-4">
              <p className="text-xs text-muted">Cobrado en Mercado Pago</p>
              <p className="num mt-1 text-2xl font-semibold text-ink">{money(rec.grossReceived)}</p>
            </div>
            <div className="p-4">
              <p className="text-xs text-muted">Comisión MP est.</p>
              <p className="num mt-1 text-2xl font-semibold text-ink-2">{money(rec.mpCommission)}</p>
            </div>
          </div>
        </div>
      )}

      <div className="panel grid grid-cols-2 divide-x divide-line">
        <div className="p-4">
          <p className="text-xs text-muted">Movimientos pagados (Dropi)</p>
          <p className="num mt-1 text-xl font-semibold text-money">{money(paid)}</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted">Pendiente / en proceso (Dropi)</p>
          <p className="num mt-1 text-xl font-semibold text-ink">{money(pending)}</p>
        </div>
      </div>

      <div className="panel overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Fecha</th>
              <th>Estado</th>
              <th className="text-right">Monto</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && <tr><td colSpan={4} className="py-8 text-center text-muted">Consultando cartera en Dropi…</td></tr>}
            {isError && (
              <tr>
                <td colSpan={4} className="p-4">
                  <EmptyState
                    icon={WalletIcon}
                    title="Dropi no respondió"
                    description="No pudimos consultar la cartera. Revisa la conexión con Dropi e inténtalo de nuevo."
                    compact
                    action={<button className="btn btn-ghost btn-sm" onClick={() => refetch()}>Reintentar</button>}
                  />
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="num font-medium text-ink">{r.id}</td>
                <td className="num text-muted">{r.date}</td>
                <td>
                  <StatusBadge status={r.status} />
                </td>
                <td className="num text-right font-medium text-money">{money(r.amount)}</td>
              </tr>
            ))}
            {!isLoading && !isError && rows.length === 0 && (
              <tr>
                <td colSpan={4} className="p-4">
                  <EmptyState
                    icon={WalletIcon}
                    title="Sin movimientos en la cartera"
                    description="Cuando Dropi registre movimientos, aparecerán en esta tabla."
                    compact
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
