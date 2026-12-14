import type * as T from './types'

export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export interface ClientOptions { baseUrl: string; adminKey?: () => string | null }

export function createClient({ baseUrl, adminKey }: ClientOptions) {
  async function request<R>(path: string, init: RequestInit = {}, admin = false): Promise<R> {
    const headers = new Headers(init.headers)
    if (init.body) headers.set('Content-Type', 'application/json')
    if (admin) {
      const key = adminKey?.()
      if (key) headers.set('X-API-Key', key)
    }
    const res = await fetch(baseUrl + path, { ...init, headers, credentials: 'include' })
    if (!res.ok) {
      let code = 'http_error', message = res.statusText
      try { const b = await res.json(); code = b.error?.code ?? code; message = b.error?.message ?? message } catch {}
      throw new ApiError(res.status, code, message)
    }
    return (res.headers.get('content-type')?.includes('json') ? res.json() : res.blob()) as Promise<R>
  }
  const qs = (o: Record<string, string | number | boolean | undefined>) => {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '' && v !== false) p.set(k, String(v))
    const s = p.toString()
    return s ? `?${s}` : ''
  }
  const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

  return {
    meta: () => request<T.StoreMeta>('/api/v1/meta'),
    products: (f: { q?: string; category?: string; minPrice?: number; maxPrice?: number; favorite?: boolean; inStock?: boolean; sort?: string; limit?: number; offset?: number; ids?: string[] } = {}) => {
      const { ids, ...rest } = f
      return request<{ objects: T.Product[]; count: number; total?: number }>(
        '/api/v1/products' + qs({ ...rest, ids: ids?.length ? ids.join(',') : undefined }),
      )
    },
    product: (id: string) => request<T.Product>(`/api/v1/products/${encodeURIComponent(id)}`),
    reviews: (productId: string) => request<{ objects: T.Review[] }>(`/api/v1/products/${encodeURIComponent(productId)}/reviews`),
    createReview: (productId: string, body: { orderId: string; rating: number; comment: string }) =>
      request<T.Review>(`/api/v1/products/${encodeURIComponent(productId)}/reviews`, post(body)),
    categories: () => request<{ objects: T.Category[] }>('/api/v1/categories'),
    bundles: () => request<{ objects: T.Bundle[] }>('/api/v1/bundles'),
    validateCoupon: (code: string) => request<T.Coupon>('/api/v1/coupons/validate', post({ code })),
    cities: () => request<{ objects: T.City[] }>('/api/v1/cities'),
    quote: (cityId: string, items: { id: string; quantity: number }[], rateType?: string) =>
      request<{ objects: T.FreightQuote[] }>('/api/v1/freight/quote', post({ cityId, rateType, rate_type: rateType, products: items })),
    createOrder: (input: T.CreateOrderInput) =>
      request<{ order: T.Order; reused: boolean }>('/api/v1/orders', post(input)),
    confirmDemoPayment: (orderId: string, approved: boolean) =>
      request<T.PublicOrder>('/api/v1/payments/demo/confirm', post({ orderId, approved })),
    trackOrder: (id: string) => request<T.PublicOrder>(`/api/v1/orders/${encodeURIComponent(id)}`),
    auth: {
      register: (body: { name: string; email: string; phone?: string; password: string }) =>
        request<{ customer: T.CustomerAccount }>('/api/v1/auth/register', post(body)),
      login: (body: { email: string; password: string }) =>
        request<{ customer: T.CustomerAccount }>('/api/v1/auth/login', post(body)),
      logout: () => request<{ ok: boolean }>('/api/v1/auth/logout', { method: 'POST' }),
      me: () => request<{ customer: T.CustomerAccount | null }>('/api/v1/auth/me'),
    },
    account: {
      orders: () => request<{ objects: T.PublicOrder[]; count: number }>('/api/v1/account/orders'),
      order: (id: string) => request<T.PublicOrder>(`/api/v1/account/orders/${encodeURIComponent(id)}`),
      favorites: () => request<{ objects: string[] }>('/api/v1/account/favorites'),
      saveFavorites: (productIds: string[]) =>
        request<{ objects: string[] }>('/api/v1/account/favorites', { method: 'PUT', body: JSON.stringify({ productIds }) }),
    },
    admin: {
      session: () => request<{ ok: boolean; mode: string }>('/api/v1/admin/session', {}, true),
      settings: () => request<T.StoreSettings>('/api/v1/admin/settings', {}, true),
      saveSettings: (input: T.StoreSettings) =>
        request<T.StoreSettings>('/api/v1/admin/settings', { method: 'PUT', body: JSON.stringify(input) }, true),
      overview: (days?: number) => request<T.Dashboard>('/api/v1/admin/overview' + qs({ days }), {}, true),
      resetTestData: () =>
        request<{ ok: boolean; ordersDeleted: number; eventsDeleted: number }>('/api/v1/admin/reset-test-data', { method: 'POST' }, true),
      deleteOrder: (id: string) => request<{ ok: boolean }>(`/api/v1/admin/orders/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),
      orders: (f: { status?: string; q?: string; limit?: number; offset?: number } = {}) =>
        request<{ objects: T.Order[]; count: number }>('/api/v1/admin/orders' + qs(f), {}, true),
      order: (id: string) => request<T.Order>(`/api/v1/admin/orders/${id}`, {}, true),
      refreshOrder: (id: string) => request<T.Order>(`/api/v1/admin/orders/${id}/refresh`, { method: 'POST' }, true),
      dispatchOrder: (id: string) => request<T.Order>(`/api/v1/admin/orders/${id}/dispatch`, { method: 'POST' }, true),
      wallet: () => request<{ objects?: { id: string; date: string; status: string; amount: number }[] }>('/api/v1/admin/dropi/wallet', { method: 'POST', body: '{}' }, true),
      walletReconciliation: () => request<T.WalletReconciliation>('/api/v1/admin/wallet/reconciliation', {}, true),
      markWalletReconciled: () => request<T.WalletReconciliation>('/api/v1/admin/wallet/reconcile', { method: 'POST' }, true),
      coupons: () => request<{ objects: T.Coupon[] }>('/api/v1/admin/coupons', {}, true),
      saveCoupon: (c: Partial<T.Coupon>) => request<T.Coupon>('/api/v1/admin/coupons', post(c), true),
      deleteCoupon: (code: string) => request<{ ok: boolean }>(`/api/v1/admin/coupons/${encodeURIComponent(code)}`, { method: 'DELETE' }, true),
      label: (id: string) => request<Blob>(`/api/v1/admin/orders/${id}/label`, {}, true),
      recommendations: () => request<T.Recommendations>('/api/v1/admin/recommendations', {}, true),
      products: (f: { q?: string; category?: string; status?: string } = {}) =>
        request<T.AdminProductsResponse>('/api/v1/admin/products' + qs(f), {}, true),
      updateProduct: (id: string, patch: T.ProductPatch) =>
        request<T.Product>(`/api/v1/admin/products/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }, true),
      bulkProducts: (ids: string[], action: 'publish' | 'hide' | 'round990') =>
        request<{ updated: number }>('/api/v1/admin/products/bulk', post({ ids, action }), true),
      feedCsv: () => request<Blob>('/api/v1/admin/feed/products.csv', {}, true),
      importProduct: (id: string) =>
        request<T.Product>('/api/v1/admin/products/import', post({ id }), true),
      bundles: () => request<{ objects: T.Bundle[] }>('/api/v1/admin/bundles', {}, true),
      saveBundle: (bundle: Partial<T.Bundle>) => request<T.Bundle>('/api/v1/admin/bundles', post(bundle), true),
      deleteBundle: (id: string) => request<{ ok: boolean }>(`/api/v1/admin/bundles/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),
      events: (limit = 50) => request<{ objects: T.WebhookEvent[] }>(`/api/v1/admin/events?limit=${limit}`, {}, true),
      syncCatalog: () => request<{ synced: number }>('/api/v1/admin/sync/catalog', { method: 'POST' }, true),
      syncReference: () => request<{ ok: boolean }>('/api/v1/admin/sync/reference?force=true', { method: 'POST' }, true),
      testAlert: () => request<{ ok: boolean }>('/api/v1/admin/alerts/test', { method: 'POST' }, true),
      runAutomation: () => request<T.AutomationReport>('/api/v1/admin/automation/run', { method: 'POST' }, true),
    },
  }
}
export type Api = ReturnType<typeof createClient>
