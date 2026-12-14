package service_test

import (
	"context"
	"io"
	"log/slog"
	"path/filepath"
	"testing"
	"time"

	"dropi-api/internal/config"
	"dropi-api/internal/domain"
	"dropi-api/internal/dropi"
	"dropi-api/internal/service"
	"dropi-api/internal/store"
)

func testServices(t *testing.T, webhookSecret string) *service.Services {
	t.Helper()
	cfg := config.Config{
		DBDriver:        "sqlite",
		DBDSN:           "file:" + filepath.ToSlash(filepath.Join(t.TempDir(), "test.db")),
		DemoMode:        true,
		EnableCOD:       true,
		PageSize:        100,
		CommissionRate:  0.035,
		DefaultMarkup:   1.5,
		WebhookSecret:   webhookSecret,
		CatalogInterval: time.Hour,
		RefInterval:     time.Hour,
		OrderInterval:   time.Hour,
	}
	st, err := store.Open(cfg)
	if err != nil {
		t.Fatalf("no se pudo abrir la BD de prueba: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	return service.New(cfg, dropi.NewDemoClient(), st, log)
}

func TestFullFlowWithDemoClient(t *testing.T) {
	ctx := context.Background()
	svc := testServices(t, "secreto-webhook")

	synced, err := svc.Catalog.Sync(ctx)
	if err != nil || synced != 48 {
		t.Fatalf("sincronización: count=%d err=%v", synced, err)
	}
	products, err := svc.Catalog.ListProducts(ctx, domain.ProductFilter{Limit: 50})
	if err != nil || len(products) != 48 {
		t.Fatalf("catálogo: count=%d err=%v", len(products), err)
	}

	req := domain.CreateOrderRequest{
		IdempotencyKey: "idem-1",
		ShopOrderID:    "SHOP-1",
		Customer: domain.Customer{
			Name: "Ana", Phone: "3001234567", Address: "Calle 1 #2-3", CityID: "1",
		},
		CityID: "1",
		Items:  []domain.OrderItem{{ProductID: "1001", Quantity: 2}},
	}
	order, reused, err := svc.Orders.Create(ctx, req)
	if err != nil {
		t.Fatal(err)
	}
	if reused {
		t.Fatal("la primera llamada no debía reutilizar una orden")
	}
	// El producto demo 1001 cuesta 6990 y se vende a 12990; total incluye envío si no alcanza envío gratis.
	expectedTotal := 25980 + order.Costs.ShippingCharge
	if order.Total != expectedTotal {
		t.Errorf("total: esperaba %v, got %v", expectedTotal, order.Total)
	}
	if order.Costs.ProductCost != 13980 {
		t.Errorf("costo producto: esperaba 13980, got %v", order.Costs.ProductCost)
	}
	if order.Costs.Commission <= 0 {
		t.Errorf("comisión: esperaba > 0, got %v", order.Costs.Commission)
	}
	if order.Costs.FreightCost <= 0 || order.Costs.Margin <= 0 {
		t.Errorf("costos incompletos: %+v", order.Costs)
	}

	same, reused, err := svc.Orders.Create(ctx, req)
	if err != nil || !reused || same.ID != order.ID {
		t.Fatalf("idempotencia fallida: reused=%v id=%s err=%v", reused, same.ID, err)
	}

	payload := []byte(`{"dropi_order_id":"` + order.DropiOrderID + `","status":"GUIA_GENERADA","guide":"GUIA-1"}`)
	if err := svc.Webhooks.Handle(ctx, payload, "secreto-webhook"); err != nil {
		t.Fatal(err)
	}
	updated, err := svc.Orders.Get(ctx, order.ID)
	if err != nil || updated.Status != "GUIA_GENERADA" || updated.Guide != "GUIA-1" {
		t.Fatalf("webhook no actualizó la orden: %+v err=%v", updated, err)
	}
	if err := svc.Webhooks.Handle(ctx, payload, "secreto-webhook"); err != nil {
		t.Fatalf("el webhook duplicado debía ignorarse: %v", err)
	}
	if err := svc.Webhooks.Handle(ctx, payload, "token-malo"); err == nil {
		t.Fatal("un token inválido debía fallar")
	}

	overview, err := svc.Orders.Overview(ctx)
	if err != nil || overview.Orders != 1 || overview.Revenue < order.Total {
		t.Fatalf("overview incorrecto: %+v err=%v", overview, err)
	}
	dashboard, err := svc.Admin.Dashboard(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if dashboard["mode"] != "demo" {
		t.Fatalf("esperaba modo demo, got %v", dashboard["mode"])
	}
}

func TestClientCannotSetPrice(t *testing.T) {
	ctx := context.Background()
	svc := testServices(t, "")
	if _, err := svc.Catalog.Sync(ctx); err != nil {
		t.Fatal(err)
	}
	order, _, err := svc.Orders.Create(ctx, domain.CreateOrderRequest{
		Customer: domain.Customer{Name: "Ana", Phone: "3001234567", Address: "Calle 1", CityID: "1"},
		CityID:   "1",
		Items:    []domain.OrderItem{{ProductID: "1001", Quantity: 1, UnitPrice: 1, Cost: 1}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if order.Items[0].UnitPrice != 12990 {
		t.Errorf("el precio unitario debe salir del catálogo: esperaba 12990, got %v", order.Items[0].UnitPrice)
	}
	if order.Total != 12990+order.Costs.ShippingCharge {
		t.Errorf("total inesperado: got %v", order.Total)
	}
}
