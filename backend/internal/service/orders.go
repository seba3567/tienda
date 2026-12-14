package service

import (
	"context"
	"fmt"
	"log/slog"
	"math"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"dropi-api/internal/config"
	"dropi-api/internal/domain"
	"dropi-api/internal/dropi"
	"dropi-api/internal/notify"
	"dropi-api/internal/payments"
	"dropi-api/internal/store"
)

// OrderService crea pedidos en Dropi y mantiene su réplica local.
type OrderService struct {
	cfg     config.Config
	client  dropi.Client
	store   store.Store
	mp      *payments.MercadoPago
	mailer  *notify.Mailer
	alerter *notify.Alerter
	log     *slog.Logger
	locks   sync.Map
}

func NewOrderService(cfg config.Config, client dropi.Client, st store.Store, log *slog.Logger) *OrderService {
	return &OrderService{
		cfg: cfg, client: client, store: st,
		mp: payments.NewMercadoPago(cfg), mailer: notify.New(cfg, log), alerter: notify.NewAlerter(log), log: log,
	}
}

func (s *OrderService) MercadoPagoMode() string { return s.mp.Mode() }
func (s *OrderService) IsMercadoPagoLive() bool { return s.mp.IsLive() }
func (s *OrderService) VerifyMPSignature(sig, reqID, dataID string) bool {
	return s.mp.VerifySignature(sig, reqID, dataID)
}

// Create valida, calcula costos y envía la orden a Dropi.
// El segundo valor indica que se reutilizó una orden por idempotency key.
func (s *OrderService) Create(ctx context.Context, req domain.CreateOrderRequest) (*domain.Order, bool, error) {
	if err := validateOrder(req); err != nil {
		return nil, false, err
	}
	if req.IdempotencyKey != "" {
		unlock := s.lockKey(req.IdempotencyKey)
		defer unlock()
	}
	if req.IdempotencyKey != "" {
		existing, err := s.store.GetOrderByIdempotency(ctx, req.IdempotencyKey)
		if err != nil {
			return nil, false, err
		}
		if existing != nil {
			return existing, true, nil
		}
	}

	cityID := firstNonEmpty(req.CityID, req.Customer.CityID)
	customer := req.Customer
	customer.CityID = cityID

	items := make([]domain.OrderItem, 0, len(req.Items))
	var productCost float64
	// El precio y el costo salen siempre del catálogo; nunca del cliente.
	eff := s.effectiveConfig(ctx)
	for _, item := range req.Items {
		product, err := s.store.GetProduct(ctx, item.ProductID)
		if err != nil {
			return nil, false, err
		}
		if product == nil {
			remote, err := s.client.GetProduct(ctx, item.ProductID)
			if err != nil {
				return nil, false, fmt.Errorf("%w: %v", ErrUpstream, err)
			}
			product = remote
			if err := s.store.UpsertProducts(ctx, []domain.Product{*product}); err != nil {
				s.log.Warn("no se pudo cachear el producto remoto", "error", err)
			}
		}
		variant := pickVariant(product, item.VariantID)
		stock := product.Stock
		if variant != nil {
			stock = variant.Stock
		}
		if stock < item.Quantity {
			return nil, false, fmt.Errorf("%w: %s sin stock suficiente", ErrValidation, product.Name)
		}
		// El precio y el costo salen siempre del catálogo; nunca del cliente.
		unitPrice := product.CompareAtPrice
		if unitPrice <= 0 {
			unitPrice = product.Price * eff.DefaultMarkup
		}
		unitPrice = eff.Campaign.Apply(unitPrice, time.Now())
		cost := product.Price
		item.SKU = firstNonEmpty(item.SKU, product.SKU)
		item.Name = firstNonEmpty(item.Name, product.Name)
		if item.VariantID == "" && len(product.Variants) == 1 {
			item.VariantID = product.Variants[0].ID
		}
		item.UnitPrice = unitPrice
		item.Cost = cost
		items = append(items, item)
		productCost += cost * float64(item.Quantity)
	}

	// Expande paquetes/combos a los productos reales de Dropi, prorrateando el precio del pack.
	for _, bReq := range req.Bundles {
		if bReq.Quantity < 1 {
			return nil, false, fmt.Errorf("%w: cantidad inválida en paquete", ErrValidation)
		}
		bundle, err := s.store.GetBundle(ctx, bReq.BundleID)
		if err != nil {
			return nil, false, err
		}
		if bundle == nil || !bundle.Active {
			return nil, false, fmt.Errorf("%w: paquete %s no disponible", ErrValidation, bReq.BundleID)
		}
		totalUnits := 0
		for _, bi := range bundle.Items {
			totalUnits += bi.Quantity
		}
		if totalUnits <= 0 {
			continue
		}
		bundleSalePrice := eff.Campaign.Apply(bundle.Price, time.Now())
		unitAlloc := math.Round(bundleSalePrice / float64(totalUnits))
		for _, bi := range bundle.Items {
			qty := bi.Quantity * bReq.Quantity
			product, err := s.store.GetProduct(ctx, bi.ProductID)
			if err != nil {
				return nil, false, err
			}
			if product == nil {
				return nil, false, fmt.Errorf("%w: producto %s del paquete no encontrado", ErrValidation, bi.ProductID)
			}
			variant := pickVariant(product, bi.VariantID)
			stock := product.Stock
			if variant != nil {
				stock = variant.Stock
			}
			if stock < qty {
				return nil, false, fmt.Errorf("%w: %s sin stock suficiente para el paquete", ErrValidation, product.Name)
			}
			varID := bi.VariantID
			if varID == "" && len(product.Variants) == 1 {
				varID = product.Variants[0].ID
			}
			items = append(items, domain.OrderItem{
				ProductID: product.ID,
				VariantID: varID,
				SKU:       product.SKU,
				Name:      fmt.Sprintf("%s (Pack: %s)", product.Name, bundle.Name),
				Quantity:  qty,
				UnitPrice: unitAlloc,
				Cost:      product.Price,
			})
			productCost += product.Price * float64(qty)
		}
	}

	var total float64
	for _, item := range items {
		total += item.UnitPrice * float64(item.Quantity)
	}

	var appliedCoupon string
	if code := strings.ToUpper(strings.TrimSpace(req.CouponCode)); code != "" {
		c, err := s.ValidateCoupon(ctx, code)
		if err != nil {
			return nil, false, err
		}
		appliedCoupon = c.Code
		factor := 1 - c.DiscountPct/100
		total = 0
		for i := range items {
			items[i].UnitPrice = math.Round(items[i].UnitPrice * factor)
			total += items[i].UnitPrice * float64(items[i].Quantity)
		}
	}

	paymentMethod := strings.ToUpper(strings.TrimSpace(req.PaymentMethod))
	if paymentMethod == "" {
		paymentMethod = "COD"
	}
	if paymentMethod != "COD" && paymentMethod != "MERCADOPAGO" {
		return nil, false, fmt.Errorf("%w: método de pago %q no soportado", ErrValidation, paymentMethod)
	}
	if paymentMethod == "COD" && !eff.EnableCOD {
		return nil, false, fmt.Errorf("%w: el pago contra entrega está desactivado", ErrValidation)
	}

	collection := firstNonEmpty(req.CollectionType, "CON_RECAUDO")
	paymentStatus := "NOT_REQUIRED"
	initialStatus := "PENDIENTE"
	if paymentMethod == "MERCADOPAGO" {
		collection = "SIN_RECAUDO"
		paymentStatus = "PENDING"
		initialStatus = "ESPERANDO_PAGO"
	}

	carrierID, carrierName, freight := s.resolveFreight(ctx, cityID, collection, req.CarrierID, req.CarrierName, items)
	freeShip := eff.FreeShippingMin > 0 && total >= eff.FreeShippingMin
	shippingCharge := 0.0
	if freight > 0 && !freeShip {
		shippingCharge = math.Round(freight)
	}
	grandTotal := math.Round(total + shippingCharge)
	costs := domain.OrderCosts{
		ProductCost:    round2(productCost),
		FreightCost:    round2(freight),
		ShippingCharge: shippingCharge,
		SaleTotal:      grandTotal,
	}
	costs.Commission = round2(grandTotal * s.cfg.CommissionRate)
	costs.Margin = round2(costs.SaleTotal - costs.ProductCost - costs.FreightCost - costs.Commission)
	if costs.SaleTotal > 0 {
		costs.MarginPct = round2(costs.Margin / costs.SaleTotal * 100)
	}

	now := time.Now()
	localID := uuid.NewString()
	shopOrderID := firstNonEmpty(req.ShopOrderID, localID)
	order := &domain.Order{
		ID: localID, CustomerID: req.CustomerID, ShopOrderID: shopOrderID, Status: initialStatus, Customer: customer,
		Items: items, Total: grandTotal, Costs: costs, CollectionType: collection,
		CarrierID: carrierID, CarrierName: carrierName,
		PaymentMethod: paymentMethod, PaymentStatus: paymentStatus,
		IdempotencyKey: req.IdempotencyKey, CreatedAt: now, UpdatedAt: now,
	}

	if paymentMethod == "MERCADOPAGO" {
		payURL, err := s.mp.CreatePreference(ctx, order)
		if err != nil {
			return nil, false, fmt.Errorf("%w: %v", ErrUpstream, err)
		}
		order.PaymentURL = payURL
		if err := s.store.CreateOrder(ctx, order); err != nil {
			return nil, false, fmt.Errorf("guardar pedido pendiente de pago: %w", err)
		}
		if appliedCoupon != "" {
			_ = s.store.IncrementCouponUse(ctx, appliedCoupon)
		}
		s.log.Info("pedido esperando pago Mercado Pago", "id", order.ID, "total", order.Total, "mp_mode", s.mp.Mode())
		return order, false, nil
	}

	remote, err := s.client.CreateOrder(ctx, dropi.CreateOrderInput{
		ShopOrderID: shopOrderID, Customer: customer, Items: items, CityID: cityID, CarrierID: carrierID, CollectionType: collection,
	})
	if err != nil {
		return nil, false, fmt.Errorf("%w: %v", ErrUpstream, err)
	}
	order.DropiOrderID = remote.DropiOrderID
	if remote.Status != "" {
		order.Status = strings.ToUpper(remote.Status)
	}
	order.Guide = remote.Guide
	order.TrackingURL = remote.TrackingURL

	if err := s.store.CreateOrder(ctx, order); err != nil {
		s.log.Error("la orden se creó en Dropi pero no se pudo guardar localmente",
			"dropi_order_id", order.DropiOrderID, "error", err)
		return nil, false, fmt.Errorf("guardar pedido: %w", err)
	}
	if appliedCoupon != "" {
		_ = s.store.IncrementCouponUse(ctx, appliedCoupon)
	}
	s.log.Info("pedido creado", "id", order.ID, "dropi", order.DropiOrderID, "total", order.Total)
	s.alerter.Send(eff, "Nuevo pedido contra entrega",
		fmt.Sprintf("Pedido #%s\nCliente: %s (%s)\nTotal: $%.0f CLP · Margen est.: $%.0f CLP\nDropi ID: %s",
			order.ID[:min(8, len(order.ID))], order.Customer.Name, order.Customer.City, order.Total, order.Costs.Margin, order.DropiOrderID))
	return order, false, nil
}

// ConfirmPayment confirma o rechaza un pago online y, si fue aprobado, marca PAID
// y despacha automáticamente a Dropi (SIN_RECAUDO). Si Dropi falla temporalmente,
// queda en PAGADO_PENDIENTE_DESPACHO para que el worker reintente automáticamente.
func (s *OrderService) ConfirmPayment(ctx context.Context, orderID, paymentID string, approved bool) (*domain.Order, error) {
	unlock := s.lockKey("pay:" + orderID)
	defer unlock()

	order, err := s.Get(ctx, orderID)
	if err != nil {
		return nil, err
	}
	if strings.EqualFold(order.PaymentStatus, "PAID") && order.DropiOrderID != "" {
		return order, nil
	}
	if !approved {
		if err := s.store.UpdateOrderPayment(ctx, order.ID, "FAILED", paymentID, "", "", "PAGO_RECHAZADO", "", ""); err != nil {
			return nil, err
		}
		return s.Get(ctx, order.ID)
	}

	// 1) Registrar primero el pago aprobado en MariaDB para no perderlo jamás.
	if err := s.store.UpdateOrderPayment(ctx, order.ID, "PAID", paymentID, "", "", "PAGADO_PENDIENTE_DESPACHO", "", ""); err != nil {
		return nil, err
	}
	order, err = s.Get(ctx, order.ID)
	if err != nil {
		return nil, err
	}
	s.mailer.SendOrderPaid(order)
	eff := s.effectiveConfig(ctx)

	// 2) Despachar inmediatamente a Dropi (SIN_RECAUDO). Si falla, el worker reintenta.
	if err := s.dispatchToDropi(ctx, order); err != nil {
		s.log.Warn("pago aprobado pero Dropi no aceptó aún; queda en cola de reintento automático",
			"id", order.ID, "payment_id", paymentID, "error", err)
		s.alerter.Send(eff, "ALERTA: Pago aprobado pero Dropi rechazó el despacho",
			fmt.Sprintf("Pedido #%s ($%.0f CLP)\nRevisa saldo en billetera Dropi. El worker reintentará automáticamente.\nError: %v",
				order.ID[:min(8, len(order.ID))], order.Total, err))
		return order, nil
	}
	updated, err := s.Get(ctx, order.ID)
	if err == nil && updated != nil {
		s.alerter.Send(eff, "Venta confirmada y despachada a Dropi",
			fmt.Sprintf("Pedido #%s\nCliente: %s (%s)\nTotal: $%.0f CLP · Ganancia neta: $%.0f CLP\nDropi ID: %s",
				updated.ID[:min(8, len(updated.ID))], updated.Customer.Name, updated.Customer.City, updated.Total, updated.Costs.Margin, updated.DropiOrderID))
		return updated, nil
	}
	return s.Get(ctx, order.ID)
}

// DispatchOrder permite reintentar manualmente desde el admin o desde el worker.
func (s *OrderService) DispatchOrder(ctx context.Context, orderID string) (*domain.Order, error) {
	unlock := s.lockKey("pay:" + orderID)
	defer unlock()

	order, err := s.Get(ctx, orderID)
	if err != nil {
		return nil, err
	}
	if order.DropiOrderID != "" {
		return order, nil
	}
	if !strings.EqualFold(order.PaymentStatus, "PAID") {
		return nil, fmt.Errorf("%w: el pedido aún no tiene pago confirmado", ErrValidation)
	}
	if err := s.dispatchToDropi(ctx, order); err != nil {
		return nil, fmt.Errorf("%w: %v", ErrUpstream, err)
	}
	return s.Get(ctx, order.ID)
}

func (s *OrderService) dispatchToDropi(ctx context.Context, order *domain.Order) error {
	remote, err := s.client.CreateOrder(ctx, dropi.CreateOrderInput{
		ShopOrderID:    order.ShopOrderID,
		Customer:       order.Customer,
		Items:          order.Items,
		CityID:         order.Customer.CityID,
		CarrierID:      order.CarrierID,
		CollectionType: "SIN_RECAUDO",
	})
	if err != nil {
		return err
	}
	status := "PENDIENTE"
	if remote.Status != "" {
		status = strings.ToUpper(remote.Status)
	}
	if err := s.store.UpdateOrderPayment(ctx, order.ID, "PAID", order.PaymentID, "", remote.DropiOrderID, status, remote.Guide, remote.TrackingURL); err != nil {
		return err
	}
	s.log.Info("orden pagada despachada automáticamente a Dropi", "id", order.ID, "dropi", remote.DropiOrderID)
	return nil
}

// DispatchPendingPaid reintenta automáticamente todos los pedidos pagados que aún no entraron a Dropi.
func (s *OrderService) DispatchPendingPaid(ctx context.Context) (int, error) {
	orders, err := s.store.ListOrders(ctx, domain.OrderFilter{Status: "PAGADO_PENDIENTE_DESPACHO", Limit: 100})
	if err != nil {
		return 0, err
	}
	dispatched := 0
	for i := range orders {
		o := &orders[i]
		if o.DropiOrderID != "" || !strings.EqualFold(o.PaymentStatus, "PAID") {
			continue
		}
		if err := s.dispatchToDropi(ctx, o); err != nil {
			s.log.Warn("reintento automático de despacho fallido", "id", o.ID, "error", err)
			continue
		}
		dispatched++
	}
	return dispatched, nil
}

// ExpireUnpaid marca como EXPIRADO los pedidos en ESPERANDO_PAGO sin pago tras maxAge.
func (s *OrderService) ExpireUnpaid(ctx context.Context, maxAge time.Duration) (int, error) {
	orders, err := s.store.ListOrders(ctx, domain.OrderFilter{Status: "ESPERANDO_PAGO", Limit: 200})
	if err != nil {
		return 0, err
	}
	cutoff := time.Now().Add(-maxAge)
	expired := 0
	for _, o := range orders {
		if o.CreatedAt.IsZero() || o.CreatedAt.After(cutoff) {
			continue
		}
		if err := s.store.UpdateOrderPayment(ctx, o.ID, "EXPIRED", "", "", "", "EXPIRADO", "", ""); err != nil {
			continue
		}
		expired++
	}
	return expired, nil
}

// RecoverAbandoned envía un recordatorio automático por correo con el link de Mercado Pago
// a pedidos en ESPERANDO_PAGO con más de minAge (por defecto 30 min) que aún no fueron recordados.
func (s *OrderService) RecoverAbandoned(ctx context.Context, minAge time.Duration) (int, error) {
	eff := s.effectiveConfig(ctx)
	if !eff.AutoRecoverCarts || !s.mailer.Enabled() {
		return 0, nil
	}
	orders, err := s.store.ListOrders(ctx, domain.OrderFilter{Status: "ESPERANDO_PAGO", Limit: 200})
	if err != nil {
		return 0, err
	}
	now := time.Now()
	sent := 0
	for i := range orders {
		o := &orders[i]
		if o.ReminderSent || o.PaymentURL == "" || o.CreatedAt.IsZero() {
			continue
		}
		age := now.Sub(o.CreatedAt)
		if age < minAge || age >= 24*time.Hour {
			continue
		}
		if s.mailer.SendAbandonedCheckout(o) {
			_ = s.store.MarkOrderReminderSent(ctx, o.ID)
			sent++
		}
	}
	return sent, nil
}

// ValidateCoupon comprueba si un cupón existe, está activo, no expiró y tiene cupo.
func (s *OrderService) ValidateCoupon(ctx context.Context, code string) (*domain.Coupon, error) {
	c, err := s.store.GetCoupon(ctx, code)
	if err != nil {
		return nil, err
	}
	if c == nil || !c.Active {
		return nil, fmt.Errorf("%w: cupón inválido o inactivo", ErrValidation)
	}
	if c.MaxUses > 0 && c.UsedCount >= c.MaxUses {
		return nil, fmt.Errorf("%w: este cupón alcanzó su límite de usos", ErrValidation)
	}
	if end := parseCampaignEnd(c.ExpiresAt); !end.IsZero() && time.Now().After(end) {
		return nil, fmt.Errorf("%w: este cupón expiró", ErrValidation)
	}
	return c, nil
}

// HandleMercadoPagoWebhook verifica el pago directo contra Mercado Pago antes de despachar.
func (s *OrderService) HandleMercadoPagoWebhook(ctx context.Context, paymentID string) error {
	if strings.TrimSpace(paymentID) == "" {
		return fmt.Errorf("%w: falta el id del pago", ErrValidation)
	}
	info, err := s.mp.GetPayment(ctx, paymentID)
	if err != nil {
		return fmt.Errorf("%w: %v", ErrUpstream, err)
	}
	if info.ExternalReference == "" {
		s.log.Warn("pago de Mercado Pago sin external_reference", "payment_id", paymentID)
		return nil
	}
	switch info.Status {
	case "approved":
		_, err = s.ConfirmPayment(ctx, info.ExternalReference, info.ID, true)
		return err
	case "rejected", "cancelled":
		_, err = s.ConfirmPayment(ctx, info.ExternalReference, info.ID, false)
		return err
	default:
		return nil
	}
}

func (s *OrderService) resolveFreight(ctx context.Context, cityID, rateType, wantedCarrierID, wantedCarrierName string, items []domain.OrderItem) (string, string, float64) {
	qctx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()
	products := make([]map[string]any, 0, len(items))
	for _, item := range items {
		products = append(products, map[string]any{"id": item.ProductID, "quantity": item.Quantity})
	}
	quotes, err := s.client.QuoteFreight(qctx, map[string]any{
		"cityId": cityID, "rateType": rateType, "rate_type": rateType, "products": products,
	})
	if err != nil || len(quotes) == 0 {
		if err != nil {
			s.log.Warn("cotización de flete no disponible", "error", err)
		}
		return wantedCarrierID, wantedCarrierName, 0
	}
	if wantedCarrierID != "" {
		for _, q := range quotes {
			if q.CarrierID == wantedCarrierID && q.Price > 0 {
				return q.CarrierID, firstNonEmpty(q.CarrierName, wantedCarrierName), q.Price
			}
		}
	}
	best := quotes[0]
	for _, q := range quotes[1:] {
		if q.Price > 0 && (best.Price <= 0 || q.Price < best.Price) {
			best = q
		}
	}
	return best.CarrierID, best.CarrierName, best.Price
}

func validateOrder(req domain.CreateOrderRequest) error {
	if len(req.Items) == 0 && len(req.Bundles) == 0 {
		return fmt.Errorf("%w: el pedido debe tener al menos un producto o paquete", ErrValidation)
	}
	if strings.TrimSpace(req.Customer.Name) == "" {
		return fmt.Errorf("%w: falta el nombre del cliente", ErrValidation)
	}
	if strings.TrimSpace(req.Customer.Phone) == "" {
		return fmt.Errorf("%w: falta el teléfono", ErrValidation)
	}
	if strings.TrimSpace(req.Customer.Address) == "" {
		return fmt.Errorf("%w: falta la dirección", ErrValidation)
	}
	if firstNonEmpty(req.CityID, req.Customer.CityID) == "" {
		return fmt.Errorf("%w: falta la ciudad", ErrValidation)
	}
	for i, item := range req.Items {
		if strings.TrimSpace(item.ProductID) == "" {
			return fmt.Errorf("%w: producto %d sin id", ErrValidation, i+1)
		}
		if item.Quantity < 1 {
			return fmt.Errorf("%w: cantidad inválida en el producto %d", ErrValidation, i+1)
		}
	}
	return nil
}

func (s *OrderService) Get(ctx context.Context, id string) (*domain.Order, error) {
	o, err := s.store.GetOrder(ctx, id)
	if err != nil {
		return nil, err
	}
	if o == nil {
		o, err = s.store.GetOrderByDropiID(ctx, id)
		if err != nil {
			return nil, err
		}
	}
	if o == nil {
		return nil, ErrNotFound
	}
	return o, nil
}

func (s *OrderService) GetByGuide(ctx context.Context, guide string) (*domain.Order, error) {
	o, err := s.store.GetOrderByGuide(ctx, guide)
	if err != nil {
		return nil, err
	}
	if o == nil {
		return nil, ErrNotFound
	}
	return o, nil
}

func (s *OrderService) List(ctx context.Context, f domain.OrderFilter) ([]domain.Order, error) {
	return s.store.ListOrders(ctx, f)
}

func (s *OrderService) Label(ctx context.Context, id string) ([]byte, error) {
	o, err := s.Get(ctx, id)
	if err != nil {
		return nil, err
	}
	if o.DropiOrderID == "" {
		return nil, fmt.Errorf("%w: la orden aún no tiene guía de Dropi", ErrNotFound)
	}
	data, err := s.client.GetLabel(ctx, o.DropiOrderID)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrUpstream, err)
	}
	return data, nil
}

// Refresh consulta el estado actual en Dropi y lo aplica a la réplica local.
func (s *OrderService) Refresh(ctx context.Context, id string) (*domain.Order, error) {
	o, err := s.Get(ctx, id)
	if err != nil {
		return nil, err
	}
	// En modo demo el cliente en memoria se reinicia con el proceso;
	// los estados los cambian los webhooks, no una consulta remota.
	if s.cfg.DemoMode || o.DropiOrderID == "" {
		return o, nil
	}
	remote, err := s.client.GetOrder(ctx, o.DropiOrderID)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrUpstream, err)
	}
	if _, err := s.store.UpdateOrderStatus(ctx, o.DropiOrderID, remote.Status, remote.Guide, remote.TrackingURL); err != nil {
		return nil, err
	}
	return s.Get(ctx, o.ID)
}

// RefreshPending actualiza todas las órdenes que aún no están en estado final.
func (s *OrderService) RefreshPending(ctx context.Context) (int, error) {
	if s.cfg.DemoMode {
		return 0, nil
	}
	orders, err := s.store.ListOrders(ctx, domain.OrderFilter{Limit: 200})
	if err != nil {
		return 0, err
	}
	updated := 0
	for _, o := range orders {
		if isFinalStatus(o.Status) || o.DropiOrderID == "" {
			continue
		}
		remote, err := s.client.GetOrder(ctx, o.DropiOrderID)
		if err != nil {
			s.log.Warn("no se pudo refrescar una orden", "id", o.ID, "error", err)
			continue
		}
		changed, err := s.store.UpdateOrderStatus(ctx, o.DropiOrderID, remote.Status, remote.Guide, remote.TrackingURL)
		if err != nil {
			s.log.Warn("no se pudo guardar el estado", "id", o.ID, "error", err)
			continue
		}
		if changed {
			updated++
			if fresh, gerr := s.Get(ctx, o.ID); gerr == nil && fresh != nil {
				s.mailer.SendOrderStatus(fresh)
				if isIncidentStatus(fresh.Status) {
					s.alerter.Send(s.effectiveConfig(ctx), "Novedad en pedido "+fresh.Status,
						fmt.Sprintf("Pedido #%s · Cliente: %s (%s)\nGuía: %s\nEstado: %s",
							fresh.ID[:min(8, len(fresh.ID))], fresh.Customer.Name, fresh.Customer.Phone, fresh.Guide, fresh.Status))
				}
			}
		}
	}
	return updated, nil
}

func isIncidentStatus(status string) bool {
	switch strings.ToUpper(strings.TrimSpace(status)) {
	case "NOVEDAD", "DEVUELTO", "NO ENTREGADO", "NO_ENTREGADO", "CANCELADO", "CANCELADA", "ANULADO":
		return true
	default:
		return false
	}
}

func isFinalStatus(status string) bool {
	switch strings.ToUpper(strings.TrimSpace(status)) {
	case "ENTREGADO", "ENTREGADA", "CANCELADO", "CANCELADA", "DEVUELTO", "NO ENTREGADO", "NO_ENTREGADO", "ANULADO":
		return true
	default:
		return false
	}
}

// Overview agrega métricas reales sobre TODOS los pedidos en la BD.
type Overview struct {
	Orders      int                  `json:"orders"`
	Delivered   int                  `json:"delivered"`
	Pending     int                  `json:"pending"`
	Cancelled   int                  `json:"cancelled"`
	Revenue     float64              `json:"revenue"`
	ProductCost float64              `json:"productCost"`
	Freight     float64              `json:"freight"`
	Commission  float64              `json:"commission"`
	Margin      float64              `json:"margin"`
	AvgTicket   float64              `json:"avgTicket"`
	ByStatus    map[string]int       `json:"byStatus"`
	Daily       []domain.DailyMetric `json:"daily"`
}

func (s *OrderService) Overview(ctx context.Context, days ...int) (Overview, error) {
	window := 0
	if len(days) > 0 && days[0] > 0 {
		window = days[0]
	}
	now := time.Now()
	var filterFrom time.Time
	if window > 0 {
		y, m, d := now.Date()
		filterFrom = time.Date(y, m, d, 0, 0, 0, 0, now.Location()).AddDate(0, 0, -(window - 1))
	}

	chartDays := window
	if chartDays <= 0 {
		chartDays = 14
	}
	if chartDays > 30 {
		chartDays = 30
	}
	y, m, d := now.Date()
	chartStart := time.Date(y, m, d, 0, 0, 0, 0, now.Location()).AddDate(0, 0, -(chartDays - 1))

	out := Overview{ByStatus: make(map[string]int)}
	dailyMap := make(map[string]*domain.DailyMetric, chartDays)
	dailyOrder := make([]string, 0, chartDays)
	for i := 0; i < chartDays; i++ {
		key := chartStart.AddDate(0, 0, i).Format("2006-01-02")
		dm := &domain.DailyMetric{Date: key}
		dailyMap[key] = dm
		dailyOrder = append(dailyOrder, key)
	}

	err := s.store.ForEachOrder(ctx, func(o domain.Order) error {
		if !filterFrom.IsZero() && o.CreatedAt.Before(filterFrom) {
			return nil
		}
		out.Orders++
		status := strings.ToUpper(strings.TrimSpace(o.Status))
		if status == "" {
			status = "PENDIENTE"
		}
		out.ByStatus[status]++
		if status == "ENTREGADO" || status == "ENTREGADA" {
			out.Delivered++
		}
		if status == "CANCELADO" || status == "CANCELADA" || status == "DEVUELTO" || status == "ANULADO" || status == "PAGO_RECHAZADO" {
			out.Cancelled++
		}
		if !isFinalStatus(status) {
			out.Pending++
		}
		out.Revenue += o.Total
		out.ProductCost += o.Costs.ProductCost
		out.Freight += o.Costs.FreightCost
		out.Commission += o.Costs.Commission
		out.Margin += o.Costs.Margin

		if !o.CreatedAt.IsZero() {
			key := o.CreatedAt.In(now.Location()).Format("2006-01-02")
			if dm, ok := dailyMap[key]; ok {
				dm.Orders++
				dm.Revenue = round2(dm.Revenue + o.Total)
				dm.Margin = round2(dm.Margin + o.Costs.Margin)
			}
		}
		return nil
	})
	if err != nil {
		return Overview{}, err
	}
	out.Revenue, out.ProductCost, out.Freight = round2(out.Revenue), round2(out.ProductCost), round2(out.Freight)
	out.Commission, out.Margin = round2(out.Commission), round2(out.Margin)
	if out.Orders > 0 {
		out.AvgTicket = round2(out.Revenue / float64(out.Orders))
	}
	out.Daily = make([]domain.DailyMetric, 0, len(dailyOrder))
	for _, k := range dailyOrder {
		out.Daily = append(out.Daily, *dailyMap[k])
	}
	return out, nil
}

// TopProduct es un producto recomendado por rentabilidad local.
type TopProduct struct {
	ProductID string  `json:"productId"`
	Name      string  `json:"name"`
	Units     int     `json:"units"`
	Revenue   float64 `json:"revenue"`
	Margin    float64 `json:"margin"`
}

func (s *OrderService) TopProducts(ctx context.Context, limit int) ([]TopProduct, error) {
	orders, err := s.store.ListOrders(ctx, domain.OrderFilter{Limit: 500})
	if err != nil {
		return nil, err
	}
	byID := make(map[string]*TopProduct)
	for _, o := range orders {
		for _, item := range o.Items {
			key := firstNonEmpty(item.ProductID, item.SKU)
			if key == "" {
				continue
			}
			entry, ok := byID[key]
			if !ok {
				entry = &TopProduct{ProductID: key, Name: firstNonEmpty(item.Name, item.SKU)}
				byID[key] = entry
			}
			entry.Units += item.Quantity
			entry.Revenue = round2(entry.Revenue + item.UnitPrice*float64(item.Quantity))
			// El margen de la orden se prorratea entre sus líneas.
			if len(o.Items) > 0 {
				entry.Margin = round2(entry.Margin + o.Costs.Margin/float64(len(o.Items)))
			}
		}
	}
	out := make([]TopProduct, 0, len(byID))
	for _, v := range byID {
		out = append(out, *v)
	}
	sortTopProducts(out)
	if limit > 0 && len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}

func sortTopProducts(items []TopProduct) {
	for i := 1; i < len(items); i++ {
		for j := i; j > 0; j-- {
			if items[j].Margin > items[j-1].Margin {
				items[j], items[j-1] = items[j-1], items[j]
			} else {
				break
			}
		}
	}
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

func (s *OrderService) effectiveConfig(ctx context.Context) config.Config {
	return loadEffectiveConfig(ctx, s.cfg, s.store)
}

func pickVariant(p *domain.Product, id string) *domain.Variant {
	for i := range p.Variants {
		if id != "" && p.Variants[i].ID == id {
			return &p.Variants[i]
		}
	}
	if id == "" && len(p.Variants) == 1 {
		return &p.Variants[0]
	}
	return nil
}

func (s *OrderService) lockKey(key string) func() {
	m, _ := s.locks.LoadOrStore(key, &sync.Mutex{})
	mu := m.(*sync.Mutex)
	mu.Lock()
	return mu.Unlock
}
