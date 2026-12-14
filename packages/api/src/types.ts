export interface Variant { id: string; sku: string; name: string; price: number; stock: number }
export interface Product {
  id: string; sku: string; name: string; description: string
  price: number; compareAtPrice?: number; currency: string; stock: number
  images: string[]; videos?: string[]; categoryId?: string; categoryName?: string
  variants?: Variant[]; active: boolean; favorite: boolean; updatedAt: string
}
export interface Category { id: string; name: string; count?: number }
export interface City { id: string; name: string; department: string; departmentId?: string; code?: string }
export interface FreightQuote { carrierId: string; carrierName: string; price: number; currency: string; eta?: string }
export interface Customer {
  name: string; surname?: string; phone: string; email?: string; address: string
  cityId: string; department?: string; city?: string; notes?: string; dni?: string; dniType?: string
}
export interface OrderItem {
  productId: string; variantId?: string; sku?: string; name?: string
  quantity: number; unitPrice: number; cost?: number
}
export interface OrderCosts {
  productCost: number; freightCost: number; commission: number
  saleTotal: number; margin: number; marginPct: number
}
export interface Order {
  id: string; dropiOrderId?: string; shopOrderId?: string; status: string
  customer: Customer; items: OrderItem[]; total: number; costs: OrderCosts
  guide?: string; trackingUrl?: string; carrierId?: string; carrierName?: string; collectionType: string
  paymentMethod?: 'COD' | 'MERCADOPAGO' | string
  paymentStatus?: 'PENDING' | 'PAID' | 'FAILED' | 'NOT_REQUIRED' | string
  paymentId?: string; paymentUrl?: string
  createdAt: string; updatedAt: string
}
export interface PublicOrder {
  id: string; status: string
  paymentMethod?: string; paymentStatus?: string; paymentUrl?: string
  items: { name: string; quantity: number; unitPrice: number }[]
  total: number; guide?: string; trackingUrl?: string; city?: string
  createdAt: string; updatedAt: string
}
export interface CustomerAccount {
  id: string; name: string; email: string; phone?: string; createdAt: string
}
export interface Campaign {
  name: string; text?: string; endsAt: string; discountPct: number
}
export interface StoreMeta {
  store: { name: string; tagline: string; whatsapp: string; cityId: string }
  mode?: 'demo' | 'live'; currency: string; commissionRate?: number; defaultMarkup?: number; freeShippingMin?: number
  campaign?: Campaign | null
  payments?: { cod: boolean; mercadopago: boolean; mercadopagoMode: 'demo' | 'live' }
}
export interface CreateOrderInput {
  idempotencyKey: string; customer: Customer; cityId: string
  carrierId?: string; carrierName?: string; couponCode?: string
  items: { productId: string; variantId?: string; quantity: number }[]
  bundles?: { bundleId: string; quantity: number }[]
  collectionType?: string
  paymentMethod?: 'COD' | 'MERCADOPAGO'
}
export interface Coupon {
  code: string; discountPct: number; maxUses: number; usedCount: number; expiresAt?: string; active: boolean; createdAt?: string
}
export interface BundleItem {
  productId: string; variantId?: string; quantity: number; name?: string; cost?: number
}
export interface Bundle {
  id: string; name: string; description?: string; price: number; compareAtPrice?: number
  totalCost?: number; estProfit?: number; estMarginPct?: number; image?: string
  items: BundleItem[]; active: boolean; createdAt?: string; updatedAt?: string
}
export interface DailyMetric {
  date: string; orders: number; revenue: number; margin: number
}
export interface Overview {
  orders: number; delivered: number; pending: number; cancelled: number; revenue: number
  productCost: number; freight: number; commission: number; margin: number; avgTicket: number
  byStatus?: Record<string, number>; daily?: DailyMetric[]
}
export interface StoreSettings {
  storeName: string; tagline: string; whatsapp: string; defaultMarkup: number; enableCod: boolean; freeShippingMin: number
  campaignName: string; campaignText: string; campaignDiscountPct: number; campaignEndsAt: string
  autoHideOutOfStock: boolean; autoProtectMargin: boolean; minMarginPct: number
  autoRecoverCarts: boolean; walletAlertThreshold: number
  telegramBotToken?: string; telegramChatId?: string; alertWebhookUrl?: string
}
export interface AutomationReport {
  ranAt: string; catalogSynced?: number; catalogError?: string
  dispatchedPaid?: number; abandonedReminders?: number; expiredUnpaid?: number
  ordersRefreshed?: number; walletAlertSent?: boolean
}
export interface WebhookEvent {
  id: string; dropiOrderId: string; shopOrderId: string; status: string
  guide?: string; trackingUrl?: string; receivedAt: string
}
export interface Review {
  id: string; productId: string; authorName: string; rating: number; comment: string; verified: boolean; createdAt: string
}
export interface Readiness {
  dropiLive: boolean; mercadoPagoLive: boolean; mpWebhookSecret?: boolean
  smtpEnabled?: boolean; alertsEnabled?: boolean; whatsappConfigured: boolean
  adminKeySet: boolean; corsRestricted: boolean; outOfStockCount?: number
}
export interface Dashboard {
  mode: string; overview: Overview; recentOrders: Order[]; recentWebhooks: WebhookEvent[]
  lastCatalogSync: string; lastReferenceSync: string; readiness?: Readiness
}
export interface TopProduct { productId: string; name: string; units: number; revenue: number; margin: number }
export interface Recommendations {
  basedOnSales: TopProduct[]; favorites: Product[]; fromDropi: Product[]; dropiError?: string
}
export interface AdminProduct extends Product {
  units: number; revenue: number; margin: number; salePrice: number
  effectiveSalePrice: number; unitProfit: number; unitProfitWithFreeShip: number
  estMarginPct: number; campaignDiscountPct: number; suggestions: string[]
}
export interface CatalogSummary {
  total: number; published: number; hidden: number; zeroSales: number; lowMargin: number; lowStock: number
}
export interface AdminProductsResponse {
  objects: AdminProduct[]; count: number; summary: CatalogSummary
  topSelling: AdminProduct[]; leastSelling: AdminProduct[]
}
export interface WalletReconciliation {
  ordersCount: number; grossReceived: number; mpCommission: number
  toReplenishDropi: number; netProfit: number; lastReconciledAt?: string
}
export interface ProductPatch {
  name?: string; description?: string; compareAtPrice?: number
  active?: boolean; favorite?: boolean; images?: string[]; videos?: string[]
}
