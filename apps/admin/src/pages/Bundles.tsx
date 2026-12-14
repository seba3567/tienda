import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PackagePlus, Plus, Trash2 } from 'lucide-react'
import type { BundleItem } from '@freemoney/api'
import { api, imageUrl, money } from '../lib'
import { PageHeader } from '../components/page-header'
import { EmptyState } from '../components/empty-state'
import { toast } from '../components/toast-store'
import { confirmDialog } from '../components/confirm-store'

export default function Bundles() {
  const qc = useQueryClient()
  const bundles = useQuery({ queryKey: ['admin-bundles'], queryFn: api.admin.bundles })
  const products = useQuery({ queryKey: ['admin-products-lite'], queryFn: () => api.admin.products() })

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [items, setItems] = useState<BundleItem[]>([])
  const [pickId, setPickId] = useState('')
  const [pickQty, setPickQty] = useState(1)

  const save = useMutation({
    mutationFn: () => api.admin.saveBundle({ name, description, price: Number(price) || 0, items, active: true }),
    onSuccess: () => {
      setName('')
      setDescription('')
      setPrice('')
      setItems([])
      toast.success('Paquete publicado en la tienda.')
      qc.invalidateQueries({ queryKey: ['admin-bundles'] })
    },
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.admin.deleteBundle(id),
    onSuccess: () => {
      toast.success('Paquete eliminado.')
      qc.invalidateQueries({ queryKey: ['admin-bundles'] })
    },
  })

  const allProducts = products.data?.objects ?? []
  const byId = new Map(allProducts.map((p) => [p.id, p]))

  const addItem = () => {
    const p = byId.get(pickId)
    if (!p) return
    setItems((prev) => {
      const existing = prev.find((x) => x.productId === p.id)
      if (existing) return prev.map((x) => (x.productId === p.id ? { ...x, quantity: x.quantity + pickQty } : x))
      return [...prev, { productId: p.id, quantity: pickQty, name: p.name, cost: p.price }]
    })
    setPickId('')
    setPickQty(1)
  }

  const totalCost = items.reduce((s, it) => s + (byId.get(it.productId)?.price ?? 0) * it.quantity, 0)
  const regularTotal = items.reduce((s, it) => s + (byId.get(it.productId)?.salePrice ?? 0) * it.quantity, 0)
  const priceNum = Number(price) || 0
  const estProfit = priceNum - totalCost - Math.round(priceNum * 0.035)
  const estPct = priceNum > 0 ? ((estProfit / priceNum) * 100).toFixed(1) : '0.0'

  return (
    <div className="space-y-5">
      <PageHeader
        title="Paquetes y combos"
        description="Agrupa productos y publica ofertas con envío conjunto."
      />

      <div className="grid gap-5 lg:grid-cols-[1.05fr_1fr]">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (items.length > 0 && priceNum > 0) save.mutate()
          }}
          className="panel space-y-4 p-5 text-[13px]"
        >
          <p className="flex items-center gap-2 font-medium text-ink">
            <PackagePlus className="size-4 text-accent" strokeWidth={1.4} /> Nuevo paquete
          </p>
          <label className="block space-y-1">
            <span className="text-xs text-muted">Nombre</span>
            <input className="input w-full" placeholder="Ej: Kit Deporte Completo" value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-muted">Descripción</span>
            <input className="input w-full" placeholder="Bandas + Botella + Mat en un solo envío" value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>

          <div className="space-y-2">
            <span className="text-xs text-muted">Productos Dropi incluidos</span>
            <div className="flex gap-1.5">
              <select className="input flex-1" value={pickId} onChange={(e) => setPickId(e.target.value)}>
                <option value="">Seleccionar producto…</option>
                {allProducts.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({money(p.price)})</option>
                ))}
              </select>
              <input className="input num w-16" type="number" min={1} max={20} value={pickQty} onChange={(e) => setPickQty(Number(e.target.value) || 1)} />
              <button type="button" className="btn btn-ghost" onClick={addItem} disabled={!pickId}><Plus className="size-4" /></button>
            </div>
            {items.length > 0 && (
              <div className="divide-y divide-line rounded-lg bg-soft px-3">
                {items.map((it) => (
                  <div key={it.productId} className="flex items-center justify-between py-2 text-xs">
                    <span><b className="num">{it.quantity}×</b> {byId.get(it.productId)?.name ?? it.productId}</span>
                    <button type="button" className="text-down" onClick={() => setItems((p) => p.filter((x) => x.productId !== it.productId))}>
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-muted">Precio normal sumado</span>
              <input className="input num w-full bg-soft text-muted" value={money(regularTotal)} disabled />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">Precio paquete (CLP)</span>
              <input className="input num w-full" type="number" min={1000} step={100} value={price} onChange={(e) => setPrice(e.target.value)} required />
            </label>
          </div>

          {items.length > 0 && (
            <div className="space-y-1 rounded-lg bg-soft p-3 text-xs">
              <div className="flex justify-between"><span className="text-muted">Costo Dropi</span><span className="num">{money(totalCost)}</span></div>
              <div className="flex justify-between">
                <span className="text-muted">Ganancia estimada</span>
                <span className={`num font-semibold ${estProfit <= 0 ? 'text-down' : 'text-money'}`}>{money(estProfit)} ({estPct}%)</span>
              </div>
            </div>
          )}

          <button type="submit" disabled={save.isPending || items.length === 0} className="btn w-full">
            {save.isPending ? 'Guardando…' : 'Publicar paquete'}
          </button>
        </form>

        <div className="space-y-3">
          <p className="text-xs font-medium text-muted">Activos ({bundles.data?.objects.length ?? 0})</p>
          {bundles.data?.objects.length === 0 && (
            <EmptyState
              icon={PackagePlus}
              title="Aún no hay paquetes"
              description="Crea tu primer combo con el formulario y aparecerá en la portada de la tienda."
            />
          )}
          {bundles.data?.objects.map((b) => (
            <div key={b.id} className="panel flex gap-3.5 p-4">
              {b.image && <img src={imageUrl(b.image)} alt="" className="size-16 shrink-0 rounded-lg bg-soft object-cover ring-1 ring-line" />}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium text-ink">{b.name}</p>
                  <button
                    className="text-muted hover:text-down"
                    onClick={async () => {
                      const confirmed = await confirmDialog({
                        title: 'Eliminar paquete',
                        description: `Se eliminará "${b.name}" de la tienda. Esta acción no se puede deshacer.`,
                        confirmLabel: 'Eliminar',
                        tone: 'danger',
                      })
                      if (confirmed) remove.mutate(b.id)
                    }}
                    title="Eliminar paquete"
                    aria-label={`Eliminar paquete ${b.name}`}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <p className="text-xs text-muted">{b.items.map((it) => `${it.quantity}× ${it.name ?? it.productId}`).join(' + ')}</p>
                <div className="num flex flex-wrap gap-3 pt-1 text-xs">
                  <span>Venta <b className="text-ink">{money(b.price)}</b></span>
                  <span className="text-muted">Costo {money(b.totalCost ?? 0)}</span>
                  <span className={(b.estProfit ?? 0) > 0 ? 'font-medium text-money' : 'font-medium text-down'}>
                    +{money(b.estProfit ?? 0)} ({b.estMarginPct ?? 0}%)
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
