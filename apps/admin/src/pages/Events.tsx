import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Radio } from 'lucide-react'
import { api, dateTime } from '../lib'
import { PageHeader } from '../components/page-header'
import { EmptyState } from '../components/empty-state'
import { StatusBadge } from '../components/status-badge'

export default function Events() {
  const [q, setQ] = useState('')
  const { data, isLoading } = useQuery({ queryKey: ['events'], queryFn: () => api.admin.events(100), refetchInterval: 20_000 })
  const rows = (data?.objects ?? []).filter((event) => {
    const term = q.trim().toLowerCase()
    if (!term) return true
    return `${event.dropiOrderId} ${event.shopOrderId} ${event.status ?? ''} ${event.guide ?? ''}`
      .toLowerCase()
      .includes(term)
  })
  return (
    <div className="space-y-5">
      <PageHeader
        title="Webhooks"
        description="Eventos recibidos desde Dropi y su impacto en los pedidos."
        actions={
          <input
            className="input w-full sm:w-72"
            placeholder="Filtrar por orden, estado o guía…"
            aria-label="Filtrar webhooks"
            value={q}
            onChange={(event) => setQ(event.target.value)}
          />
        }
      />
      <div className="panel overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>Recibido</th>
              <th>Orden Dropi</th>
              <th>Orden tienda</th>
              <th>Estado</th>
              <th>Guía</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && <tr><td colSpan={5} className="py-8 text-center text-muted">Cargando…</td></tr>}
            {rows.map((e) => (
              <tr key={e.id}>
                <td className="num text-muted">{dateTime(e.receivedAt)}</td>
                <td className="num font-medium text-ink">{e.dropiOrderId || '—'}</td>
                <td className="num text-ink-2">{e.shopOrderId || '—'}</td>
                <td>
                  <StatusBadge status={e.status} />
                </td>
                <td className="num text-muted">{e.guide || '—'}</td>
              </tr>
            ))}
            {rows.length === 0 && !isLoading && (
              <tr>
                <td colSpan={5} className="p-4">
                  <EmptyState
                    icon={Radio}
                    title={q ? 'No hay eventos con ese filtro' : 'Aún no hay eventos'}
                    description={
                      q
                        ? 'Prueba con otro identificador, estado o guía.'
                        : 'Los webhooks de Dropi aparecerán aquí al recibir notificaciones.'
                    }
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
