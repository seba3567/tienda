// Package domain contiene los modelos de negocio compartidos por todas las capas.
package domain

import "time"

// Variant es una variante de un producto de Dropi (talla, color, etc.).
type Variant struct {
	ID    string  `json:"id"`
	SKU   string  `json:"sku"`
	Name  string  `json:"name"`
	Price float64 `json:"price"`
	Stock int     `json:"stock"`
}

// Product es un producto del catálogo cacheado en MariaDB.
type Product struct {
	ID             string    `json:"id"`
	SKU            string    `json:"sku"`
	Name           string    `json:"name"`
	Description    string    `json:"description"`
	Price          float64   `json:"price"` // costo Dropi / proveedor
	CompareAtPrice float64   `json:"compareAtPrice,omitempty"`
	Currency       string    `json:"currency"`
	Stock          int       `json:"stock"`
	Images         []string  `json:"images"`
	Videos         []string  `json:"videos,omitempty"`
	CategoryID     string    `json:"categoryId,omitempty"`
	CategoryName   string    `json:"categoryName,omitempty"`
	Variants       []Variant `json:"variants,omitempty"`
	Active         bool      `json:"active"`
	Favorite       bool      `json:"favorite"`
	UpdatedAt      time.Time `json:"updatedAt"`
}

// Category representa una categoría del catálogo Dropi.
type Category struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Count int    `json:"count,omitempty"`
}

// City es una ciudad destino válida en Dropi.
type City struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Department   string `json:"department"`
	DepartmentID string `json:"departmentId,omitempty"`
	Code         string `json:"code,omitempty"`
}

// Carrier es una transportadora disponible en Dropi.
type Carrier struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Code string `json:"code,omitempty"`
}

// FreightQuote es una cotización de envío.
type FreightQuote struct {
	CarrierID   string  `json:"carrierId"`
	CarrierName string  `json:"carrierName"`
	Price       float64 `json:"price"`
	Currency    string  `json:"currency"`
	ETA         string  `json:"eta,omitempty"`
}

// CustomerAccount es una cuenta de cliente de la tienda.
type CustomerAccount struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Email     string    `json:"email"`
	Phone     string    `json:"phone,omitempty"`
	CreatedAt time.Time `json:"createdAt"`
}

// CustomerSession es una sesión opaca persistida en MariaDB.
// El token en claro nunca se guarda: solo su hash SHA-256.
type CustomerSession struct {
	TokenHash  string
	CustomerID string
	ExpiresAt  time.Time
	CreatedAt  time.Time
}

// CustomerRegisterRequest es el contrato de creación de cuenta.
type CustomerRegisterRequest struct {
	Name     string `json:"name"`
	Email    string `json:"email"`
	Phone    string `json:"phone"`
	Password string `json:"password"`
}

// CustomerLoginRequest es el contrato de inicio de sesión.
type CustomerLoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// Customer son los datos del comprador que se envían a Dropi.
type Customer struct {
	Name       string `json:"name"`
	Surname    string `json:"surname,omitempty"`
	Phone      string `json:"phone"`
	Email      string `json:"email,omitempty"`
	Address    string `json:"address"`
	CityID     string `json:"cityId"`
	Department string `json:"department,omitempty"`
	City       string `json:"city,omitempty"`
	DNI        string `json:"dni,omitempty"`
	DNIType    string `json:"dniType,omitempty"`
	Notes      string `json:"notes,omitempty"`
}

// OrderItem es una línea de un pedido.
type OrderItem struct {
	ProductID string  `json:"productId"`
	VariantID string  `json:"variantId,omitempty"`
	SKU       string  `json:"sku,omitempty"`
	Name      string  `json:"name,omitempty"`
	Quantity  int     `json:"quantity"`
	UnitPrice float64 `json:"unitPrice"` // precio de venta al público
	Cost      float64 `json:"cost,omitempty"`
}

// OrderCosts desglosa costos y margen para el dashboard.
type OrderCosts struct {
	ProductCost    float64 `json:"productCost"`
	FreightCost    float64 `json:"freightCost"`
	ShippingCharge float64 `json:"shippingCharge"` // flete cobrado al cliente (0 si aplica envío gratis)
	Commission     float64 `json:"commission"`
	SaleTotal      float64 `json:"saleTotal"`
	Margin         float64 `json:"margin"`
	MarginPct      float64 `json:"marginPct"`
}

// Order es un pedido de la tienda, con su réplica en Dropi.
type Order struct {
	ID             string      `json:"id"`
	CustomerID     string      `json:"customerId,omitempty"`
	DropiOrderID   string      `json:"dropiOrderId,omitempty"`
	ShopOrderID    string      `json:"shopOrderId,omitempty"`
	Status         string      `json:"status"`
	Customer       Customer    `json:"customer"`
	Items          []OrderItem `json:"items"`
	Total          float64     `json:"total"`
	Costs          OrderCosts  `json:"costs"`
	Guide          string      `json:"guide,omitempty"`
	TrackingURL    string      `json:"trackingUrl,omitempty"`
	CarrierID      string      `json:"carrierId,omitempty"`
	CarrierName    string      `json:"carrierName,omitempty"`
	CollectionType string      `json:"collectionType"`
	PaymentMethod  string      `json:"paymentMethod"`
	PaymentStatus  string      `json:"paymentStatus"`
	PaymentID      string      `json:"paymentId,omitempty"`
	PaymentURL     string      `json:"paymentUrl,omitempty"`
	ReminderSent   bool        `json:"reminderSent,omitempty"`
	IdempotencyKey string      `json:"idempotencyKey,omitempty"`
	CreatedAt      time.Time   `json:"createdAt"`
	UpdatedAt      time.Time   `json:"updatedAt"`
}

// OrderBundleRequest permite incluir paquetes/combos al crear un pedido.
type OrderBundleRequest struct {
	BundleID string `json:"bundleId"`
	Quantity int    `json:"quantity"`
}

// CreateOrderRequest es el contrato público para crear un pedido desde la web.
type CreateOrderRequest struct {
	IdempotencyKey string               `json:"idempotencyKey"`
	ShopOrderID    string               `json:"shopOrderId"`
	CustomerID     string               `json:"-"`
	Customer       Customer             `json:"customer"`
	Items          []OrderItem          `json:"items"`
	Bundles        []OrderBundleRequest `json:"bundles,omitempty"`
	CityID         string               `json:"cityId"`
	CarrierID      string               `json:"carrierId,omitempty"`
	CarrierName    string               `json:"carrierName,omitempty"`
	CouponCode     string               `json:"couponCode,omitempty"`
	CollectionType string               `json:"collectionType"`
	PaymentMethod  string               `json:"paymentMethod"` // "COD" (default) o "MERCADOPAGO"
}

// Coupon es un código de descuento persistido en MariaDB.
type Coupon struct {
	Code        string    `json:"code"`
	DiscountPct float64   `json:"discountPct"`
	MaxUses     int       `json:"maxUses"`
	UsedCount   int       `json:"usedCount"`
	ExpiresAt   string    `json:"expiresAt,omitempty"` // YYYY-MM-DD
	Active      bool      `json:"active"`
	CreatedAt   time.Time `json:"createdAt"`
}

// BundleItem es un componente real de Dropi dentro de un paquete/combo.
type BundleItem struct {
	ProductID string  `json:"productId"`
	VariantID string  `json:"variantId,omitempty"`
	Quantity  int     `json:"quantity"`
	Name      string  `json:"name,omitempty"`
	Cost      float64 `json:"cost,omitempty"`
}

// Bundle representa un paquete o combo (ej. 2x, 3x o kit) que al venderse se desglosa hacia Dropi.
type Bundle struct {
	ID             string       `json:"id"`
	Name           string       `json:"name"`
	Description    string       `json:"description,omitempty"`
	Price          float64      `json:"price"`
	CompareAtPrice float64      `json:"compareAtPrice,omitempty"`
	TotalCost      float64      `json:"totalCost,omitempty"`
	EstProfit      float64      `json:"estProfit,omitempty"`
	EstMarginPct   float64      `json:"estMarginPct,omitempty"`
	Image          string       `json:"image,omitempty"`
	Items          []BundleItem `json:"items"`
	Active         bool         `json:"active"`
	CreatedAt      time.Time    `json:"createdAt"`
	UpdatedAt      time.Time    `json:"updatedAt"`
}

// WebhookEvent representa una notificación de cambio de estado de Dropi.
type WebhookEvent struct {
	ID           string    `json:"id"`
	DropiOrderID string    `json:"dropiOrderId"`
	ShopOrderID  string    `json:"shopOrderId"`
	Status       string    `json:"status"`
	Guide        string    `json:"guide,omitempty"`
	TrackingURL  string    `json:"trackingUrl,omitempty"`
	Raw          []byte    `json:"-"`
	ReceivedAt   time.Time `json:"receivedAt"`
}

// Review es una reseña verificada vinculada a una orden real pagada o entregada.
type Review struct {
	ID         string    `json:"id"`
	ProductID  string    `json:"productId"`
	OrderID    string    `json:"orderId,omitempty"`
	AuthorName string    `json:"authorName"`
	Rating     int       `json:"rating"` // 1..5
	Comment    string    `json:"comment"`
	Verified   bool      `json:"verified"`
	CreatedAt  time.Time `json:"createdAt"`
}

// ProductFilter filtra el catálogo público y del panel admin.
type ProductFilter struct {
	Query           string
	IDs             []string
	Category        string
	MinPrice        float64
	MaxPrice        float64
	Markup          float64
	Favorite        bool
	InStock         bool
	IncludeInactive bool
	Status          string // "active", "hidden" o vacío
	Sort            string // "featured", "price_asc", "price_desc", "newest", "name"
	Limit           int
	Offset          int
}

// ProductPatch representa los campos editables de un producto desde el dashboard.
type ProductPatch struct {
	Name           *string   `json:"name,omitempty"`
	Description    *string   `json:"description,omitempty"`
	CompareAtPrice *float64  `json:"compareAtPrice,omitempty"`
	Active         *bool     `json:"active,omitempty"`
	Favorite       *bool     `json:"favorite,omitempty"`
	Images         *[]string `json:"images,omitempty"`
	Videos         *[]string `json:"videos,omitempty"`
}

// DailyMetric agrupa ventas y margen reales por día desde la base de datos.
type DailyMetric struct {
	Date    string  `json:"date"`
	Orders  int     `json:"orders"`
	Revenue float64 `json:"revenue"`
	Margin  float64 `json:"margin"`
}

// StoreSettings es la configuración editable de tienda y campaña persistida en MariaDB.
type StoreSettings struct {
	StoreName            string  `json:"storeName"`
	Tagline              string  `json:"tagline"`
	WhatsApp             string  `json:"whatsapp"`
	DefaultMarkup        float64 `json:"defaultMarkup"`
	EnableCOD            bool    `json:"enableCod"`
	FreeShippingMin      float64 `json:"freeShippingMin"`
	CampaignName         string  `json:"campaignName"`
	CampaignText         string  `json:"campaignText"`
	CampaignDiscountPct  float64 `json:"campaignDiscountPct"`
	CampaignEndsAt       string  `json:"campaignEndsAt"` // YYYY-MM-DD o RFC3339
	AutoHideOutOfStock   bool    `json:"autoHideOutOfStock"`
	AutoProtectMargin    bool    `json:"autoProtectMargin"`
	MinMarginPct         float64 `json:"minMarginPct"`
	AutoRecoverCarts     bool    `json:"autoRecoverCarts"`
	WalletAlertThreshold float64 `json:"walletAlertThreshold"`
	TelegramBotToken     string  `json:"telegramBotToken,omitempty"`
	TelegramChatID       string  `json:"telegramChatId,omitempty"`
	AlertWebhookURL      string  `json:"alertWebhookUrl,omitempty"`
}

// OrderFilter filtra el listado de pedidos del dashboard.
type OrderFilter struct {
	Status     string
	CustomerID string
	Query      string // id, id de Dropi, teléfono o email
	Limit      int
	Offset     int
}
