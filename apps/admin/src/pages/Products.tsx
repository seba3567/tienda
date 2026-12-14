import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Download, Eye, EyeOff, PackageSearch, Pencil, RefreshCw, Star, Video, X } from 'lucide-react'
import type { AdminProduct, ProductPatch } from '@freemoney/api'
import { api, imageUrl, money } from '../lib'
import { PageHeader } from '../components/page-header'
import { EmptyState } from '../components/empty-state'
import { useDialog } from '../components/use-dialog'
import { toast } from '../components/toast-store'

type SortKey = 'units_desc' | 'units_asc' | 'profit_desc' | 'stock_asc'

export default function Products() {
  const qc = useQueryClient()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState<SortKey>('units_desc')
  const [importId, setImportId] = useState('')
  const [editing, setEditing] = useState<AdminProduct | null>(null)
  const [selected, setSelected] = useState<string[]>([])

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-products', q, category, status],
    queryFn: () => api.admin.products({ q, category, status }),
    placeholderData: (prev) => prev,
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin-products'] })
    qc.invalidateQueries({ queryKey: ['overview'] })
  }

  const syncAll = useMutation({
    mutationFn: api.admin.syncCatalog,
    onSuccess: (r) => {
      toast.success(`Sincronizados ${r.synced} productos desde Dropi.`)
      invalidate()
    },
  })

  const importOne = useMutation({
    mutationFn: (id: string) => api.admin.importProduct(id),
    onSuccess: (p) => {
      setImportId('')
      toast.success(`Importado "${p.name}".`)
      invalidate()
    },
  })

  const patchProduct = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ProductPatch }) => api.admin.updateProduct(id, patch),
    onSuccess: () => {
      toast.success('Producto actualizado.')
      invalidate()
    },
  })

  const bulkAction = useMutation({
    mutationFn: (action: 'publish' | 'hide' | 'round990') => api.admin.bulkProducts(selected, action),
    onSuccess: (r, action) => {
      const label = action === 'publish' ? 'publicados' : action === 'hide' ? 'ocultados' : 'redondeados a $X.990'
      toast.success(`${r.updated} productos ${label}.`)
      setSelected([])
      invalidate()
    },
  })

  const toggleSelect = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const p of data?.objects ?? []) if (p.categoryName) set.add(p.categoryName)
    return Array.from(set).sort()
  }, [data?.objects])

  const sorted = useMemo(() => {
    const list = [...(data?.objects ?? [])]
    list.sort((a, b) => {
      switch (sort) {
        case 'units_desc': return b.units - a.units || b.revenue - a.revenue
        case 'units_asc': return a.units - b.units || a.unitProfit - b.unitProfit
        case 'profit_desc': return b.unitProfit - a.unitProfit
        case 'stock_asc': return a.stock - b.stock
      }
    })
    return list
  }, [data?.objects, sort])

  const s = data?.summary
  const maxUnits = Math.max(...(data?.topSelling ?? []).map((p) => p.units), 1)

  return (
    <div className="space-y-5">
      <PageHeader
        title="Productos"
        description="Catálogo, márgenes y visibilidad en la tienda."
        actions={
          <>
            <form
              className="flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault()
                if (importId.trim()) importOne.mutate(importId.trim())
              }}
            >
              <input
                className="input w-40 sm:w-44"
                placeholder="ID producto Dropi"
                aria-label="ID de producto en Dropi"
                value={importId}
                onChange={(e) => setImportId(e.target.value)}
              />
              <button className="btn btn-ghost" disabled={importOne.isPending || !importId.trim()}>
                <Download className="size-3.5" strokeWidth={1.4} /> Importar
              </button>
            </form>
            <button
              type="button"
              onClick={async () => {
                const blob = await api.admin.feedCsv()
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = 'velkio-catalog.csv'
                a.click()
                URL.revokeObjectURL(url)
              }}
              className="btn btn-ghost text-xs"
              title="Descargar Feed CSV protegido para Meta Ads y Google Merchant"
            >
              <Download className="size-3.5" strokeWidth={1.4} /> Feed Meta/Google
            </button>
            <button className="btn" disabled={syncAll.isPending} onClick={() => syncAll.mutate()}>
              <RefreshCw className={`size-3.5 ${syncAll.isPending ? 'animate-spin' : ''}`} strokeWidth={1.4} /> Sincronizar Dropi
            </button>
          </>
        }
      />

      {importOne.isError && (
        <div className="panel border-down/30 bg-down/5 px-4 py-2 text-xs text-down" role="alert">
          No se encontró ese ID en Dropi.
        </div>
      )}

      {/* Tira resumen unificada */}
      {s && (
        <div className="panel grid grid-cols-2 divide-y divide-line lg:grid-cols-5 lg:divide-x lg:divide-y-0">
          {[
            { label: 'Publicados', val: s.published, cls: 'text-ink' },
            { label: 'Ocultos', val: s.hidden, cls: 'text-muted' },
            { label: 'Sin ventas', val: s.zeroSales, cls: s.zeroSales > 0 ? 'text-warn' : 'text-ink' },
            { label: 'Margen < 25%', val: s.lowMargin, cls: s.lowMargin > 0 ? 'text-down' : 'text-ink' },
            { label: 'Stock bajo', val: s.lowStock, cls: s.lowStock > 0 ? 'text-warn' : 'text-ink' },
          ].map((k) => (
            <div key={k.label} className="px-4 py-3">
              <p className="text-xs text-muted">{k.label}</p>
              <p className={`num mt-1 text-xl font-semibold ${k.cls}`}>{k.val}</p>
            </div>
          ))}
        </div>
      )}

      {/* Más vendidos vs Menos vendidos */}
      {data && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="panel p-4">
            <h2 className="mb-3 text-[13px] font-medium text-ink">Más vendidos</h2>
            {data.topSelling.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted">Sin ventas aún. Aparecerán aquí tras el primer pedido.</p>
            ) : (
              <div className="space-y-3">
                {data.topSelling.map((p, idx) => (
                  <div key={p.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="truncate font-medium text-ink">
                        <span className="num mr-2 text-xs text-muted">{idx + 1}</span>
                        {p.name}
                      </span>
                      <span className="num shrink-0 text-xs text-ink-2">
                        <b>{p.units}</b> uds · <span className="text-money">{money(p.margin)}</span>
                      </span>
                    </div>
                    <div className="h-[3px] w-full overflow-hidden rounded-full bg-line">
                      <div className="h-full rounded-full bg-money" style={{ width: `${(p.units / maxUnits) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="panel p-4">
            <h2 className="mb-3 text-[13px] font-medium text-ink">Menor rotación</h2>
            <div className="divide-y divide-line">
              {data.leastSelling.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 py-2 text-[13px] first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{p.name}</p>
                    <p className="truncate text-xs text-muted">
                      {p.units} uds · ganancia {money(p.unitProfit)}/ud
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button className="btn btn-ghost !px-2.5 !py-1 text-xs" onClick={() => setEditing(p)}>
                      Mejorar
                    </button>
                    <button
                      className="btn btn-ghost !p-1.5"
                      title={p.active ? 'Ocultar de la tienda' : 'Publicar'}
                      onClick={() => patchProduct.mutate({ id: p.id, patch: { active: !p.active } })}
                    >
                      {p.active ? <EyeOff className="size-3.5 text-down" strokeWidth={1.4} /> : <Eye className="size-3.5 text-money" strokeWidth={1.4} />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="input w-full sm:w-64"
          placeholder="Buscar producto o SKU…"
          aria-label="Buscar producto o SKU"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filtrar por categoría">
          <option value="">Todas las categorías</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c === 'tecnologia' ? 'Tecnología' : c[0].toUpperCase() + c.slice(1)}</option>
          ))}
        </select>
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filtrar por visibilidad">
          <option value="">Todos</option>
          <option value="active">Publicados</option>
          <option value="hidden">Ocultos</option>
        </select>
        <select className="input" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Ordenar productos">
          <option value="units_desc">Más vendidos</option>
          <option value="units_asc">Menos vendidos</option>
          <option value="profit_desc">Mayor ganancia / ud</option>
          <option value="stock_asc">Menor stock</option>
        </select>
      </div>

      {selected.length > 0 && (
        <div className="panel flex flex-wrap items-center justify-between gap-3 border-accent/30 bg-accent/5 px-4 py-2.5 text-xs">
          <span className="font-medium text-ink">{selected.length} seleccionados</span>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-ghost !py-1 text-xs" disabled={bulkAction.isPending} onClick={() => bulkAction.mutate('publish')}>
              <Eye className="size-3.5 text-money" /> Publicar
            </button>
            <button className="btn btn-ghost !py-1 text-xs" disabled={bulkAction.isPending} onClick={() => bulkAction.mutate('hide')}>
              <EyeOff className="size-3.5 text-down" /> Ocultar
            </button>
            <button className="btn btn-ghost !py-1 text-xs" disabled={bulkAction.isPending} onClick={() => bulkAction.mutate('round990')}>
              Redondear a $X.990
            </button>
            <button className="btn btn-ghost !py-1 text-xs" onClick={() => setSelected([])}>
              Limpiar
            </button>
          </div>
        </div>
      )}

      {/* Tabla */}
      <div className="panel overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th className="w-8">
                <input
                  type="checkbox"
                  checked={sorted.length > 0 && selected.length === sorted.length}
                  onChange={(e) => setSelected(e.target.checked ? sorted.map((p) => p.id) : [])}
                />
              </th>
              <th>Producto</th>
              <th className="text-right">Costo</th>
              <th className="text-right">Venta</th>
              <th className="text-right">Ganancia / ud</th>
              <th className="text-right">Ventas</th>
              <th className="text-right">Stock</th>
              <th>Estado</th>
              <th className="text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && <tr><td colSpan={9} className="py-8 text-center text-muted">Cargando catálogo…</td></tr>}
            {isError && <tr><td colSpan={9} className="py-8 text-center text-down">Error al cargar productos.</td></tr>}
            {!isLoading && !isError && sorted.length === 0 && (
              <tr>
                <td colSpan={9} className="p-4">
                  <EmptyState
                    icon={PackageSearch}
                    title="No hay productos para estos filtros"
                    description="Ajusta la búsqueda, importa desde Dropi o sincroniza el catálogo."
                    compact
                  />
                </td>
              </tr>
            )}
            {sorted.map((p) => (
              <tr key={p.id} className={`hover:bg-soft/50 ${!p.active ? 'opacity-50' : ''}`}>
                <td>
                  <input type="checkbox" checked={selected.includes(p.id)} onChange={() => toggleSelect(p.id)} />
                </td>
                <td>
                  <div className="flex items-center gap-3">
                    {p.images?.[0] && (
                      <img src={imageUrl(p.images[0])} alt="" className="size-10 shrink-0 rounded-lg bg-soft object-cover ring-1 ring-line" />
                    )}
                    <div className="min-w-0">
                      <p className="max-w-xs truncate font-medium text-ink">{p.name}</p>
                      <div className="flex items-center gap-1.5 text-xs text-muted">
                        <span>{p.sku}</span>
                        <span>· {p.categoryName}</span>
                        {(p.videos?.length ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-accent"><Video className="size-3" /> {p.videos!.length}</span>
                        )}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="num text-right text-muted">{money(p.price)}</td>
                <td className="num text-right">
                  <p className="font-medium text-ink">{money(p.effectiveSalePrice ?? p.salePrice)}</p>
                  {p.campaignDiscountPct > 0 && <p className="text-[11px] text-warn">−{p.campaignDiscountPct}%</p>}
                </td>
                <td className="num text-right">
                  <p className={`font-medium ${p.unitProfit <= 0 ? 'text-down' : p.estMarginPct < 25 ? 'text-warn' : 'text-money'}`}>
                    {money(p.unitProfit)} <span className="text-xs text-muted">{p.estMarginPct}%</span>
                  </p>
                  <p className="text-[11px] text-muted">Env. gratis: {money(p.unitProfitWithFreeShip)}</p>
                </td>
                <td className="num text-right">
                  <p className="font-medium text-ink">{p.units}</p>
                  {p.revenue > 0 && <p className="text-[11px] text-money">+{money(p.margin)}</p>}
                </td>
                <td className={`num text-right ${p.stock <= 5 ? 'font-medium text-warn' : 'text-ink-2'}`}>{p.stock}</td>
                <td>
                  <button
                    onClick={() => patchProduct.mutate({ id: p.id, patch: { active: !p.active } })}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                      p.active ? 'bg-money/10 text-money' : 'bg-soft text-muted'
                    }`}
                  >
                    {p.active ? 'Publicado' : 'Oculto'}
                  </button>
                </td>
                <td>
                  <div className="flex justify-end gap-1">
                    <button
                      title={p.favorite ? 'Quitar destacado' : 'Destacar'}
                      onClick={() => patchProduct.mutate({ id: p.id, patch: { favorite: !p.favorite } })}
                      className="btn btn-ghost !p-1.5"
                    >
                      <Star className={`size-3.5 ${p.favorite ? 'fill-warn text-warn' : 'text-muted'}`} strokeWidth={1.4} />
                    </button>
                    <button className="btn btn-ghost !px-2.5 !py-1 text-xs" onClick={() => setEditing(p)}>
                      <Pencil className="size-3.5" strokeWidth={1.4} /> Editar
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <ProductEditor
          product={editing}
          saving={patchProduct.isPending}
          onClose={() => setEditing(null)}
          onSave={(patch) => {
            patchProduct.mutate(
              { id: editing.id, patch },
              {
                onSuccess: () => {
                  setEditing(null)
                },
              },
            )
          }}
        />
      )}
    </div>
  )
}

function ProductEditor({
  product,
  saving,
  onClose,
  onSave,
}: {
  product: AdminProduct
  saving: boolean
  onClose: () => void
  onSave: (patch: ProductPatch) => void
}) {
  const [name, setName] = useState(product.name)
  const [description, setDescription] = useState(product.description)
  const [salePrice, setSalePrice] = useState(String(product.salePrice))
  const [active, setActive] = useState(product.active)
  const [favorite, setFavorite] = useState(product.favorite)
  const [imagesText, setImagesText] = useState((product.images ?? []).join('\n'))
  const [videosText, setVideosText] = useState((product.videos ?? []).join('\n'))
  const panelRef = useDialog<HTMLElement>(true, onClose)
  const imageList = imagesText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  const priceNum = Number(salePrice) || 0
  const estCommission = Math.round(priceNum * 0.035)
  const estMargin = priceNum - product.price - estCommission
  const estMarginPct = priceNum > 0 ? ((estMargin / priceNum) * 100).toFixed(1) : '0.0'

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const parseLines = (t: string) => t.split('\n').map((s) => s.trim()).filter(Boolean)
    onSave({
      name,
      description,
      compareAtPrice: priceNum,
      active,
      favorite,
      images: parseLines(imagesText),
      videos: parseLines(videosText),
    })
  }

  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-black/30 backdrop-blur-[1px]" onClick={onClose}>
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-editor-title"
        tabIndex={-1}
        className="pb-safe flex h-full w-full max-w-lg flex-col border-l border-line bg-card shadow-2xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 id="product-editor-title" className="text-[15px] font-semibold text-ink">Editar producto</h2>
            <p className="text-xs text-muted">Dropi #{product.id} · {product.sku}</p>
          </div>
          <button className="btn btn-ghost !p-1.5" onClick={onClose} aria-label="Cerrar editor de producto">
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={submit} className="flex-1 space-y-4 overflow-y-auto p-5 text-[13px]">
          {product.suggestions.length > 0 && (
            <div className="space-y-1 rounded-lg bg-warn/10 p-3 text-xs text-warn">
              <p className="flex items-center gap-1.5 font-semibold"><AlertTriangle className="size-3.5" /> Sugerencias</p>
              {product.suggestions.map((s) => <p key={s}>· {s}</p>)}
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-xs text-muted">Título</span>
            <input className="input w-full" value={name} onChange={(e) => setName(e.target.value)} required />
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-muted">Descripción</span>
            <textarea className="input w-full" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-muted">Costo Dropi</span>
              <input className="input num w-full bg-soft text-muted" value={money(product.price)} disabled />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">Precio de venta (CLP)</span>
              <input className="input num w-full" type="number" min={0} step={100} value={salePrice} onChange={(e) => setSalePrice(e.target.value)} />
            </label>
          </div>

          <div className="space-y-1.5 rounded-lg bg-soft p-3 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">Ganancia / ud (cliente paga envío)</span>
              <span className={`num font-semibold ${estMargin <= 0 ? 'text-down' : 'text-money'}`}>
                {money(estMargin)} ({estMarginPct}%)
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Con envío gratis (−$3.990 est.)</span>
              <span className={`num font-semibold ${estMargin - 3990 <= 0 ? 'text-down' : 'text-money'}`}>
                {money(estMargin - 3990)}
              </span>
            </div>
          </div>

          <div className="flex gap-5">
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
              <span>Publicado</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={favorite} onChange={(e) => setFavorite(e.target.checked)} />
              <span>Destacado</span>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs text-muted">Imágenes (una URL por línea)</span>
            <textarea className="input w-full font-mono text-xs" rows={2} value={imagesText} onChange={(e) => setImagesText(e.target.value)} />
          </label>

          {imageList.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-xs text-muted">Vista previa · {imageList.length} imagen(es)</span>
              <div className="grid grid-cols-4 gap-2">
                {imageList.slice(0, 8).map((src, index) => (
                  <div key={`${src}-${index}`} className="group relative aspect-square overflow-hidden rounded-lg border border-line bg-soft">
                    <img src={imageUrl(src)} alt={`Vista previa ${index + 1}`} className="size-full object-cover" />
                    <button
                      type="button"
                      aria-label={`Quitar imagen ${index + 1}`}
                      onClick={() => {
                        const next = imageList.filter((_, i) => i !== index)
                        setImagesText(next.join('\n'))
                      }}
                      className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-black/60 text-white opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-xs text-muted">Videos (MP4, YouTube o Vimeo)</span>
            <textarea className="input w-full font-mono text-xs" rows={2} placeholder="https://youtu.be/…" value={videosText} onChange={(e) => setVideosText(e.target.value)} />
          </label>

          <div className="flex gap-2 pt-2">
            <button type="button" className="btn btn-ghost flex-1" onClick={onClose}>Cancelar</button>
            <button type="submit" disabled={saving} className="btn flex-1">
              {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </aside>
    </div>
  )
}
