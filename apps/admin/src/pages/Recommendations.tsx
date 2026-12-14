import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Download, Sparkles } from 'lucide-react'
import { api, imageUrl, money } from '../lib'
import { PageHeader } from '../components/page-header'
import { EmptyState } from '../components/empty-state'
import { toast } from '../components/toast-store'

export default function Recommendations() {
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({ queryKey: ['recommendations'], queryFn: api.admin.recommendations })
  const importProduct = useMutation({
    mutationFn: api.admin.importProduct,
    onSuccess: (product) => {
      toast.success(`Importado "${product.name}".`)
      qc.invalidateQueries({ queryKey: ['admin-products'] })
      qc.invalidateQueries({ queryKey: ['recommendations'] })
    },
  })
  if (isLoading) return <p className="text-muted">Cargando…</p>
  if (!data) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="No pudimos cargar las recomendaciones"
        description="Revisa la conexión con Dropi y vuelve a intentarlo."
        action={<button className="btn btn-ghost" onClick={() => window.location.reload()}>Reintentar</button>}
      />
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Recomendados"
        description="Ranking por margen real y sugerencias del catálogo Dropi."
      />

      <div className="panel overflow-hidden">
        <div className="border-b border-line px-5 py-3.5">
          <h2 className="text-[14px] font-medium text-ink">Ranking por margen real</h2>
        </div>
        <table>
          <thead>
            <tr>
              <th>Producto</th>
              <th className="text-right">Unidades</th>
              <th className="text-right">Ventas</th>
              <th className="text-right">Margen</th>
            </tr>
          </thead>
          <tbody>
            {data.basedOnSales.map((p) => (
              <tr key={p.productId}>
                <td className="font-medium text-ink">{p.name}</td>
                <td className="num text-right text-ink-2">{p.units}</td>
                <td className="num text-right text-ink">{money(p.revenue)}</td>
                <td className="num text-right font-medium text-money">{money(p.margin)}</td>
              </tr>
            ))}
            {data.basedOnSales.length === 0 && (
              <tr>
                <td colSpan={4} className="p-4">
                  <EmptyState
                    icon={Sparkles}
                    title="El ranking aparecerá tras las primeras ventas"
                    description="Cuando tengas pedidos, verás aquí los productos con mejor margen real."
                    compact
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="panel p-5">
        <h2 className="mb-3 text-[14px] font-medium text-ink">Recomendados por Dropi</h2>
        {data.dropiError && <p className="mb-3 text-xs text-warn">Dropi no respondió: {data.dropiError}</p>}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {data.fromDropi.map((p) => (
            <div key={p.id} className="rounded-lg border border-line bg-page p-3 text-[13px]">
              {p.images?.[0] && <img src={imageUrl(p.images[0])} alt="" className="mb-2 aspect-square w-full rounded-md bg-soft object-cover" />}
              <p className="line-clamp-2 font-medium text-ink">{p.name}</p>
              <p className="num mt-1 text-xs text-muted">Costo {money(p.price)}</p>
              <button
                type="button"
                className="btn btn-ghost btn-sm mt-2 w-full"
                disabled={importProduct.isPending}
                onClick={() => importProduct.mutate(p.id)}
              >
                <Download className="size-3" /> Importar
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
