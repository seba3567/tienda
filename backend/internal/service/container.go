// Package service contiene la lógica de negocio: catálogo, pedidos,
// webhooks, analítica y operaciones administrativas de Dropi.
package service

import (
	"log/slog"

	"dropi-api/internal/config"
	"dropi-api/internal/dropi"
	"dropi-api/internal/store"
)

// Services agrupa todos los casos de uso de la aplicación.
type Services struct {
	Config    config.Config
	Catalog   *CatalogService
	Orders    *OrderService
	Webhooks  *WebhookService
	Admin     *AdminService
	Customers *CustomerService
}

func New(cfg config.Config, client dropi.Client, st store.Store, log *slog.Logger) *Services {
	catalog := NewCatalogService(cfg, client, st, log)
	orders := NewOrderService(cfg, client, st, log)
	return &Services{
		Config:    cfg,
		Catalog:   catalog,
		Orders:    orders,
		Webhooks:  NewWebhookService(cfg, st, log),
		Admin:     NewAdminService(cfg, client, st, catalog, orders, log),
		Customers: NewCustomerService(st, log),
	}
}
