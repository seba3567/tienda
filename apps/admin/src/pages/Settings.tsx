import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, Bot, Play, Plus, Save, Tag, Trash2 } from 'lucide-react'
import type { AutomationReport, StoreSettings } from '@freemoney/api'
import { api } from '../lib'
import { PageHeader } from '../components/page-header'
import { confirmDialog } from '../components/confirm-store'
import { toast } from '../components/toast-store'

export default function Settings() {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['settings'], queryFn: api.admin.settings })

  if (isLoading) {
    return (
      <div className="max-w-3xl space-y-4">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-soft" />
        <div className="panel h-64 animate-pulse bg-soft" />
        <div className="panel h-40 animate-pulse bg-soft" />
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div className="panel flex flex-wrap items-center justify-between gap-3 p-5">
        <p className="text-sm text-down">No pudimos cargar la configuración.</p>
        <button className="btn btn-ghost" onClick={() => refetch()}>Reintentar</button>
      </div>
    )
  }

  return <SettingsEditor initial={data} />
}

function SettingsEditor({ initial }: { initial: StoreSettings }) {
  const qc = useQueryClient()
  const coupons = useQuery({ queryKey: ['coupons'], queryFn: api.admin.coupons })
  const [form, setForm] = useState<StoreSettings>(initial)
  const [alertStatus, setAlertStatus] = useState<string | null>(null)
  const [autoReport, setAutoReport] = useState<AutomationReport | null>(null)
  const [resetMsg, setResetMsg] = useState<string | null>(null)
  const [cCode, setCCode] = useState('')
  const [cPct, setCPct] = useState('10')
  const [cMax, setCMax] = useState('100')
  const [cExp, setCExp] = useState('')

  const save = useMutation({
    mutationFn: () => api.admin.saveSettings(form),
    onSuccess: (res) => {
      setForm(res)
      toast.success('Configuración guardada.')
      qc.invalidateQueries({ queryKey: ['settings'] })
    },
  })

  const createCoupon = useMutation({
    mutationFn: () =>
      api.admin.saveCoupon({
        code: cCode.trim().toUpperCase(),
        discountPct: Number(cPct) || 10,
        maxUses: Number(cMax) || 0,
        expiresAt: cExp || undefined,
        active: true,
      }),
    onSuccess: () => {
      setCCode('')
      setCExp('')
      toast.success('Cupón creado.')
      qc.invalidateQueries({ queryKey: ['coupons'] })
    },
  })

  const deleteCoupon = useMutation({
    mutationFn: (code: string) => api.admin.deleteCoupon(code),
    onSuccess: () => {
      toast.success('Cupón eliminado.')
      qc.invalidateQueries({ queryKey: ['coupons'] })
    },
  })

  const testAlert = useMutation({
    mutationFn: api.admin.testAlert,
    onSuccess: () => {
      setAlertStatus('Alerta de prueba enviada correctamente.')
      toast.success('Alerta de prueba enviada.')
    },
    onError: (err: Error) => setAlertStatus(err.message),
  })

  const runAutomation = useMutation({
    mutationFn: api.admin.runAutomation,
    onSuccess: (rep) => {
      setAutoReport(rep)
      toast.info('Ciclo del piloto automático ejecutado.')
      qc.invalidateQueries()
    },
  })

  const reset = useMutation({
    mutationFn: api.admin.resetTestData,
    onSuccess: (r) => {
      const message = `Eliminados ${r.ordersDeleted} pedidos y ${r.eventsDeleted} webhooks de prueba.`
      setResetMsg(message)
      toast.success(message)
      qc.invalidateQueries()
    },
  })

  const set = <K extends keyof StoreSettings>(k: K, v: StoreSettings[K]) => setForm((f) => ({ ...f, [k]: v }))

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader
        title="Configuración"
        description="Tienda, campañas, automatizaciones, alertas y cupones."
      />

      <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="space-y-5">
        <div className="panel space-y-4 p-5 text-[13px]">
          <h2 className="font-medium text-ink">Tienda y envíos</h2>
          <label className="block space-y-1">
            <span className="text-xs text-muted">Nombre</span>
            <input className="input w-full" value={form.storeName} onChange={(e) => set('storeName', e.target.value)} required />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-muted">Slogan</span>
            <input className="input w-full" value={form.tagline} onChange={(e) => set('tagline', e.target.value)} />
          </label>
          <div className="grid grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-muted">WhatsApp</span>
              <input className="input num w-full" placeholder="56912345678" value={form.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">Markup por defecto</span>
              <input className="input num w-full" type="number" step="0.05" min="1.05" max="10" value={form.defaultMarkup} onChange={(e) => set('defaultMarkup', Number(e.target.value))} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">Envío gratis desde (CLP)</span>
              <input className="input num w-full" type="number" min="0" step="1000" value={form.freeShippingMin} onChange={(e) => set('freeShippingMin', Number(e.target.value))} />
            </label>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg bg-soft px-3 py-2.5 text-xs">
            <input type="checkbox" checked={form.enableCod} onChange={(e) => set('enableCod', e.target.checked)} />
            <span>
              <b className="text-ink">Habilitar pago al recibir (CON_RECAUDO)</b>
              <span className="ml-1 text-muted">· opcional junto a Mercado Pago</span>
            </span>
          </label>
        </div>

        <div className="panel space-y-4 p-5 text-[13px]">
          <h2 className="font-medium text-ink">Campaña activa</h2>
          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs text-muted">Nombre</span>
              <input className="input w-full" placeholder="Vacío para desactivar" value={form.campaignName} onChange={(e) => set('campaignName', e.target.value)} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">Descuento (%)</span>
              <input className="input num w-full" type="number" min="0" max="89" value={form.campaignDiscountPct} onChange={(e) => set('campaignDiscountPct', Number(e.target.value))} />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs text-muted">Texto del banner</span>
              <input className="input w-full" value={form.campaignText} onChange={(e) => set('campaignText', e.target.value)} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">Fecha de término</span>
              <input className="input num w-full" type="date" value={form.campaignEndsAt} onChange={(e) => set('campaignEndsAt', e.target.value)} />
            </label>
          </div>
        </div>

        {/* Piloto Automático y Alertas */}
        <div className="panel space-y-4 p-5 text-[13px]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-medium text-ink">
              <Bot className="size-4 text-accent" strokeWidth={1.4} /> Piloto Automático
            </h2>
            <button
              type="button"
              onClick={() => runAutomation.mutate()}
              disabled={runAutomation.isPending}
              className="btn-ghost text-xs"
            >
              <Play className="size-3.5" /> {runAutomation.isPending ? 'Ejecutando…' : 'Ejecutar ciclo ahora'}
            </button>
          </div>

          <div className="space-y-2">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg bg-soft px-3 py-2 text-xs">
              <input type="checkbox" checked={form.autoHideOutOfStock} onChange={(e) => set('autoHideOutOfStock', e.target.checked)} />
              <span><b className="text-ink">Auto-ocultar sin stock</b> <span className="text-muted">· oculta productos en 0 y los reactiva cuando vuelve stock en Dropi</span></span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg bg-soft px-3 py-2 text-xs">
              <input type="checkbox" checked={form.autoProtectMargin} onChange={(e) => set('autoProtectMargin', e.target.checked)} />
              <span><b className="text-ink">Protección automática de margen ($X.990)</b> <span className="text-muted">· sube el precio automáticamente si el proveedor encarece el costo</span></span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg bg-soft px-3 py-2 text-xs">
              <input type="checkbox" checked={form.autoRecoverCarts} onChange={(e) => set('autoRecoverCarts', e.target.checked)} />
              <span><b className="text-ink">Recuperación de pagos abandonados</b> <span className="text-muted">· envía recordatorio con link de Mercado Pago a los 30 min (requiere SMTP)</span></span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs text-muted">Margen mínimo protegido (%)</span>
              <input className="input num w-full" type="number" min="10" max="80" value={form.minMarginPct} onChange={(e) => set('minMarginPct', Number(e.target.value))} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">Alerta reposición Dropi desde (CLP)</span>
              <input className="input num w-full" type="number" min="0" step="5000" value={form.walletAlertThreshold} onChange={(e) => set('walletAlertThreshold', Number(e.target.value))} />
            </label>
          </div>

          <div className="border-t border-line pt-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink">
                <Bell className="size-3.5 text-accent" /> Alertas en tiempo real (ventas, novedades Dropi, resumen diario 21:00)
              </span>
              <button
                type="button"
                onClick={() => { setAlertStatus(null); testAlert.mutate() }}
                disabled={testAlert.isPending}
                className="btn-ghost text-xs"
              >
                {testAlert.isPending ? 'Enviando…' : 'Probar alerta'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-muted">Telegram Bot Token</span>
                <input className="input font-mono text-xs w-full" type="password" autoComplete="off" placeholder="123456:ABC-DEF..." value={form.telegramBotToken ?? ''} onChange={(e) => set('telegramBotToken', e.target.value)} />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-muted">Telegram Chat ID</span>
                <input className="input font-mono text-xs w-full" placeholder="Ej: 987654321" value={form.telegramChatId ?? ''} onChange={(e) => set('telegramChatId', e.target.value)} />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs text-muted">Webhook Discord / Slack / n8n / Make (opcional)</span>
              <input className="input font-mono text-xs w-full" type="password" autoComplete="off" placeholder="https://discord.com/api/webhooks/..." value={form.alertWebhookUrl ?? ''} onChange={(e) => set('alertWebhookUrl', e.target.value)} />
            </label>
            {alertStatus && <p className="text-xs text-muted">{alertStatus}</p>}
            {autoReport && (
              <div className="rounded-lg bg-soft px-3 py-2 text-xs text-muted num">
                Ciclo ejecutado: catálogo {autoReport.catalogSynced ?? 0} · despachados {autoReport.dispatchedPaid ?? 0} · recordatorios {autoReport.abandonedReminders ?? 0} · expirados {autoReport.expiredUnpaid ?? 0} · estados actualizados {autoReport.ordersRefreshed ?? 0}
              </div>
            )}
          </div>
        </div>

        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-card/95 px-4 py-3 shadow-float backdrop-blur">
          <p className="text-xs text-muted">Los cambios se guardan en MariaDB.</p>
          <button type="submit" disabled={save.isPending} className="btn">
            <Save className="size-3.5" /> {save.isPending ? 'Guardando…' : 'Guardar configuración'}
          </button>
        </div>
      </form>

      {/* Cupones de descuento */}
      <div className="panel space-y-4 p-5 text-[13px]">
        <h2 className="flex items-center gap-2 font-medium text-ink">
          <Tag className="size-4 text-accent" strokeWidth={1.4} /> Cupones de descuento
        </h2>
        <form
          onSubmit={(e) => { e.preventDefault(); if (cCode.trim()) createCoupon.mutate() }}
          className="grid grid-cols-2 gap-2 sm:grid-cols-5"
        >
          <input className="input uppercase sm:col-span-2" placeholder="Código (ej: VELKIO10)" value={cCode} onChange={(e) => setCCode(e.target.value)} required />
          <input className="input num" type="number" min={1} max={89} placeholder="% OFF" value={cPct} onChange={(e) => setCPct(e.target.value)} />
          <input className="input num" type="number" min={0} placeholder="Usos máx" value={cMax} onChange={(e) => setCMax(e.target.value)} />
          <button type="submit" disabled={createCoupon.isPending} className="btn">
            <Plus className="size-3.5" /> Crear
          </button>
        </form>
        {(coupons.data?.objects.length ?? 0) > 0 && (
          <div className="divide-y divide-line rounded-lg bg-soft px-3">
            {coupons.data!.objects.map((c) => (
              <div key={c.code} className="flex items-center justify-between py-2 text-xs">
                <div>
                  <b className="font-mono text-ink">{c.code}</b>
                  <span className="ml-2 text-money font-medium">−{c.discountPct}%</span>
                  <span className="num ml-2 text-muted">
                    Usos: {c.usedCount}{c.maxUses > 0 ? `/${c.maxUses}` : ''}
                  </span>
                </div>
                <button className="text-muted hover:text-down" onClick={() => deleteCoupon.mutate(c.code)} title="Eliminar cupón">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="panel space-y-3 border-down/25 p-5 text-[13px]">
        <h2 className="font-medium text-down">Zona de pruebas</h2>
        {resetMsg && <p className="text-xs text-money">{resetMsg}</p>}
        <button
          type="button"
          disabled={reset.isPending}
          onClick={async () => {
            const confirmed = await confirmDialog({
              title: 'Borrar pedidos y webhooks de prueba',
              description:
                'Se eliminarán todos los pedidos y eventos de webhook almacenados. Esta acción es irreversible y solo debe usarse en un entorno de pruebas.',
              confirmLabel: 'Borrar datos',
              tone: 'danger',
            })
            if (confirmed) reset.mutate()
          }}
          className="btn btn-danger"
        >
          <Trash2 className="size-3.5" /> Limpiar pedidos y webhooks de prueba
        </button>
      </div>
    </div>
  )
}
