// Package store persiste el catálogo, pedidos y eventos en MariaDB.
// El esquema se crea/migra automáticamente al iniciar el servicio.
package store

import (
	"context"
	"time"

	"dropi-api/internal/config"
	"dropi-api/internal/domain"
)

// Store abstrae la persistencia para poder testear sin base de datos real.
type Store interface {
	Close() error
	UpsertProducts(ctx context.Context, products []domain.Product) error
	ListProducts(ctx context.Context, filter domain.ProductFilter) ([]domain.Product, error)
	CountProducts(ctx context.Context, filter domain.ProductFilter) (int64, error)
	GetProduct(ctx context.Context, id string) (*domain.Product, error)
	UpdateProduct(ctx context.Context, id string, patch domain.ProductPatch) (*domain.Product, error)
	BulkUpdateProducts(ctx context.Context, ids []string, action string, defaultMarkup float64) (int64, error)

	ListReviews(ctx context.Context, productID string) ([]domain.Review, error)
	CreateReview(ctx context.Context, r *domain.Review) error
	HasReviewForOrder(ctx context.Context, orderID, productID string) (bool, error)

	UpsertCategories(ctx context.Context, categories []domain.Category) error
	ListCategories(ctx context.Context) ([]domain.Category, error)
	UpsertCities(ctx context.Context, cities []domain.City) error
	ListCities(ctx context.Context) ([]domain.City, error)
	UpsertCarriers(ctx context.Context, carriers []domain.Carrier) error
	ListCarriers(ctx context.Context) ([]domain.Carrier, error)

	CreateOrder(ctx context.Context, order *domain.Order) error
	GetOrder(ctx context.Context, id string) (*domain.Order, error)
	GetOrderByDropiID(ctx context.Context, id string) (*domain.Order, error)
	GetOrderByShopID(ctx context.Context, id string) (*domain.Order, error)
	GetOrderByGuide(ctx context.Context, guide string) (*domain.Order, error)
	GetOrderByIdempotency(ctx context.Context, key string) (*domain.Order, error)
	ListOrders(ctx context.Context, filter domain.OrderFilter) ([]domain.Order, error)
	UpdateOrderStatus(ctx context.Context, dropiID, status, guide, tracking string) (bool, error)
	UpdateOrderCosts(ctx context.Context, id string, costs domain.OrderCosts) error
	UpdateOrderPayment(ctx context.Context, id, paymentStatus, paymentID, paymentURL, dropiID, status, guide, tracking string) error
	MarkOrderReminderSent(ctx context.Context, id string) error
	ApplyAutopilotCatalogRules(ctx context.Context, autoHideOOS, autoProtectMargin bool, minMarginPct, defaultMarkup, commissionRate float64) (hidden, restored, repriced int, err error)

	SaveWebhookEvent(ctx context.Context, event *domain.WebhookEvent) (bool, error)
	ListWebhookEvents(ctx context.Context, limit int) ([]domain.WebhookEvent, error)

	LastSync(ctx context.Context, name string) (time.Time, error)
	SetSync(ctx context.Context, name string, at time.Time) error

	GetSetting(ctx context.Context, key string) (string, error)
	SetSetting(ctx context.Context, key, value string) error
	ForEachOrder(ctx context.Context, fn func(domain.Order) error) error
	DeleteOrder(ctx context.Context, id string) error
	ClearTestData(ctx context.Context) (ordersDeleted, eventsDeleted int64, err error)

	ListBundles(ctx context.Context, includeInactive bool) ([]domain.Bundle, error)
	GetBundle(ctx context.Context, id string) (*domain.Bundle, error)
	SaveBundle(ctx context.Context, b *domain.Bundle) error
	DeleteBundle(ctx context.Context, id string) error

	ListCoupons(ctx context.Context) ([]domain.Coupon, error)
	GetCoupon(ctx context.Context, code string) (*domain.Coupon, error)
	SaveCoupon(ctx context.Context, c *domain.Coupon) error
	IncrementCouponUse(ctx context.Context, code string) error
	DeleteCoupon(ctx context.Context, code string) error

	CreateCustomer(ctx context.Context, account *domain.CustomerAccount, passwordHash string) error
	GetCustomer(ctx context.Context, id string) (*domain.CustomerAccount, error)
	GetCustomerByEmail(ctx context.Context, email string) (*domain.CustomerAccount, string, error)
	CreateCustomerSession(ctx context.Context, session *domain.CustomerSession) error
	GetCustomerBySession(ctx context.Context, tokenHash string) (*domain.CustomerAccount, error)
	DeleteCustomerSession(ctx context.Context, tokenHash string) error
	DeleteExpiredCustomerSessions(ctx context.Context) error
	ListCustomerFavorites(ctx context.Context, customerID string) ([]string, error)
	ReplaceCustomerFavorites(ctx context.Context, customerID string, productIDs []string) error
}

// Open conecta y ejecuta AutoMigrate. Driver "sqlite" se usa solo en tests.
func Open(cfg config.Config) (Store, error) {
	return open(cfg)
}
