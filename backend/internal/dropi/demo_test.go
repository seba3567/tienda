package dropi

import (
	"bytes"
	"context"
	"testing"

	"dropi-api/internal/domain"
)

func TestDemoClientOrderFlow(t *testing.T) {
	ctx := context.Background()
	client := NewDemoClient()

	order, err := client.CreateOrder(ctx, CreateOrderInput{
		ShopOrderID: "SHOP-9",
		Customer:    domain.Customer{Name: "Ana", Phone: "3001234567", Address: "Calle 1", CityID: "1"},
		CityID:      "1",
		Items:       []domain.OrderItem{{ProductID: "1001", Quantity: 2, UnitPrice: 28000}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if order.DropiOrderID == "" || order.Total != 56000 {
		t.Fatalf("orden demo incorrecta: %+v", order)
	}

	found, err := client.GetOrder(ctx, order.DropiOrderID)
	if err != nil || found.ID != order.ID {
		t.Fatalf("no se pudo recuperar la orden: %+v, err=%v", found, err)
	}

	pdf, err := client.GetLabel(ctx, order.DropiOrderID)
	if err != nil || !bytes.HasPrefix(pdf, []byte("%PDF-1.4")) {
		t.Fatalf("guía demo inválida: err=%v", err)
	}
}
