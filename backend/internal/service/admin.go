package service

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"

	"dropi-api/internal/config"
	"dropi-api/internal/domain"
	"dropi-api/internal/dropi"
	"dropi-api/internal/notify"
	"dropi-api/internal/store"
)

// Operation describe una función de Dropi expuesta al dashboard.
type Operation struct {
	Name        string `json:"name"`
	Method      string `json:"method"`
	Path        string `json:"path"`
	Description string `json:"description"`
}

// AdminService exponse todas las capacidades de Dropi para el panel interno.
type AdminService struct {
	cfg     config.Config
	client  dropi.Client
	store   store.Store
	catalog *CatalogService
	orders  *OrderService
	alerter *notify.Alerter
	log     *slog.Logger
}

func NewAdminService(cfg config.Config, client dropi.Client, st store.Store, catalog *CatalogService, orders *OrderService, log *slog.Logger) *AdminService {
	return &AdminService{cfg: cfg, client: client, store: st, catalog: catalog, orders: orders, alerter: notify.NewAlerter(log), log: log}
}

func (s *AdminService) Operations() []Operation {
	return []Operation{
		{"products", "POST", s.cfg.Paths.Products, "Catálogo completo (paginado)"},
		{"recommended", "POST", s.cfg.Paths.Recommended, "Productos recomendados por Dropi"},
		{"favorites", "POST", s.cfg.Paths.Favorites, "Productos favoritos de la cuenta"},
		{"product", "GET", s.cfg.Paths.Product, "Detalle de producto: body.id"},
		{"categories", "GET", s.cfg.Paths.Categories, "Categorías"},
		{"departments", "GET", s.cfg.Paths.Departments, "Departamentos"},
		{"cities", "GET", s.cfg.Paths.Cities, "Ciudades"},
		{"carriers", "GET", s.cfg.Paths.Carriers, "Transportadoras"},
		{"quote", "POST", s.cfg.Paths.Quote, "Cotizador de flete"},
		{"orders", "POST", s.cfg.Paths.Orders + "/index", "Listado de órdenes de Dropi"},
		{"order", "GET", s.cfg.Paths.Order, "Orden por ID: body.id"},
		{"order-by-guide", "GET", s.cfg.Paths.OrderByGuide, "Orden por guía: body.id"},
		{"label", "GET", s.cfg.Paths.Label, "Guía en PDF: body.id"},
		{"wallet", "POST", s.cfg.Paths.Wallet, "Historial de cartera"},
		{"raw", "*", "/...", "Llamada libre: body.method y body.path"},
	}
}

// Call ejecuta una operación y devuelve (cuerpo, content-type, error).
func (s *AdminService) Call(ctx context.Context, name string, body map[string]any) ([]byte, string, error) {
	if body == nil {
		body = map[string]any{}
	}
	jsonResponse := func(v any) ([]byte, string, error) {
		data, err := json.Marshal(v)
		return data, "application/json", err
	}
	asInt := func(v any, def int) int {
		switch n := v.(type) {
		case float64:
			return int(n)
		case int:
			return n
		case string:
			var out int
			if _, err := fmt.Sscan(n, &out); err == nil {
				return out
			}
		}
		return def
	}

	switch strings.ToLower(name) {
	case "products":
		products, err := s.client.ListProducts(ctx, asInt(body["pageSize"], s.cfg.PageSize))
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return jsonResponse(map[string]any{"objects": products, "count": len(products)})
	case "recommended":
		products, err := s.client.Recommended(ctx, body)
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return jsonResponse(map[string]any{"objects": products})
	case "favorites":
		products, err := s.client.Favorites(ctx, body)
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return jsonResponse(map[string]any{"objects": products})
	case "product":
		p, err := s.client.GetProduct(ctx, safeID(body["id"]))
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return jsonResponse(p)
	case "categories":
		items, err := s.client.ListCategories(ctx)
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return jsonResponse(items)
	case "departments":
		items, err := s.client.ListDepartments(ctx)
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return jsonResponse(items)
	case "cities":
		items, err := s.client.ListCities(ctx)
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return jsonResponse(items)
	case "carriers":
		items, err := s.client.ListCarriers(ctx)
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return jsonResponse(items)
	case "quote":
		items, err := s.client.QuoteFreight(ctx, body)
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return jsonResponse(items)
	case "orders":
		items, err := s.client.ListOrders(ctx, body)
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return jsonResponse(map[string]any{"objects": items, "count": len(items)})
	case "order":
		o, err := s.client.GetOrder(ctx, safeID(body["id"]))
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return jsonResponse(o)
	case "order-by-guide":
		o, err := s.client.GetOrderByGuide(ctx, safeID(body["id"]))
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return jsonResponse(o)
	case "label":
		data, err := s.client.GetLabel(ctx, safeID(body["id"]))
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return data, "application/pdf", nil
	case "wallet":
		data, err := s.client.Wallet(ctx, body)
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return data, "application/json", nil
	case "raw":
		method := fmt.Sprint(body["method"])
		if method == "" || method == "<nil>" {
			method = "POST"
		}
		path := fmt.Sprint(body["path"])
		if path == "" || path == "<nil>" {
			return nil, "", fmt.Errorf("%w: raw necesita body.path", ErrValidation)
		}
		delete(body, "method")
		delete(body, "path")
		data, err := s.client.Raw(ctx, strings.ToUpper(method), path, body)
		if err != nil {
			return nil, "", s.upstream(err)
		}
		return data, "application/json", nil
	default:
		return nil, "", fmt.Errorf("%w: operación %q desconocida", ErrNotFound, name)
	}
}

func (s *AdminService) upstream(err error) error {
	return fmt.Errorf("%w: %v", ErrUpstream, err)
}

func safeID(v any) string {
	id := fmt.Sprint(v)
	if id == "<nil>" {
		return ""
	}
	var b strings.Builder
	for _, r := range id {
		if r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '-' || r == '_' {
			b.WriteRune(r)
		}
	}
	return b.String()
}

// Dashboard reúne lo que necesita el panel: métricas, pedidos, eventos y checklist de producción.
func (s *AdminService) Dashboard(ctx context.Context, days ...int) (map[string]any, error) {
	overview, err := s.orders.Overview(ctx, days...)
	if err != nil {
		return nil, err
	}
	recentOrders, err := s.orders.List(ctx, domain.OrderFilter{Limit: 10})
	if err != nil {
		return nil, err
	}
	events, err := s.store.ListWebhookEvents(ctx, 10)
	if err != nil {
		return nil, err
	}
	catalogSync, err := s.store.LastSync(ctx, "catalog")
	if err != nil {
		return nil, err
	}
	referenceSync, err := s.store.LastSync(ctx, "reference")
	if err != nil {
		return nil, err
	}
	eff := s.EffectiveConfig(ctx)
	corsStrict := len(s.cfg.AllowedOrigins) > 0 && s.cfg.AllowedOrigins[0] != "*"
	oosCount, _ := s.store.CountProducts(ctx, domain.ProductFilter{IncludeInactive: true})
	inStockCount, _ := s.store.CountProducts(ctx, domain.ProductFilter{IncludeInactive: true, InStock: true})
	readiness := map[string]any{
		"dropiLive":          !s.cfg.DemoMode,
		"mercadoPagoLive":    s.orders.IsMercadoPagoLive(),
		"mpWebhookSecret":    s.cfg.MPWebhookSecret != "",
		"smtpEnabled":        s.cfg.SMTPHost != "" && s.cfg.SMTPFrom != "",
		"alertsEnabled":      notify.HasAlertChannels(eff),
		"whatsappConfigured": eff.Store.WhatsApp != "" && eff.Store.WhatsApp != "56900000000",
		"adminKeySet":        len(s.cfg.AdminKeys) > 0,
		"corsRestricted":     corsStrict,
		"outOfStockCount":    oosCount - inStockCount,
	}
	return map[string]any{
		"mode":              s.mode(),
		"overview":          overview,
		"recentOrders":      recentOrders,
		"recentWebhooks":    events,
		"lastCatalogSync":   catalogSync,
		"lastReferenceSync": referenceSync,
		"readiness":         readiness,
		"operations":        s.Operations(),
	}, nil
}

// Recommendations combina las recomendaciones de Dropi con el ranking
// calculado a partir de margen real de los pedidos de la tienda.
func (s *AdminService) Recommendations(ctx context.Context) (map[string]any, error) {
	top, err := s.orders.TopProducts(ctx, 10)
	if err != nil {
		return nil, err
	}
	favorites, err := s.store.ListProducts(ctx, domain.ProductFilter{Favorite: true, Limit: 20})
	if err != nil {
		return nil, err
	}
	result := map[string]any{
		"basedOnSales": top,
		"favorites":    favorites,
		"fromDropi":    []domain.Product{},
	}
	remote, err := s.client.Recommended(ctx, map[string]any{"pageSize": 20})
	if err != nil {
		s.log.Warn("recomendados de Dropi no disponibles", "error", err)
		result["dropiError"] = err.Error()
	} else {
		result["fromDropi"] = remote
	}
	return result, nil
}

func (s *AdminService) mode() string {
	if s.cfg.DemoMode {
		return "demo"
	}
	return "live"
}

// AdminProduct combina un producto del catálogo con sus métricas de venta, ganancia exacta y sugerencias.
type AdminProduct struct {
	domain.Product
	Units                  int      `json:"units"`
	Revenue                float64  `json:"revenue"`
	Margin                 float64  `json:"margin"`
	SalePrice              float64  `json:"salePrice"`
	EffectiveSalePrice     float64  `json:"effectiveSalePrice"`
	UnitProfit             float64  `json:"unitProfit"`
	UnitProfitWithFreeShip float64  `json:"unitProfitWithFreeShip"`
	EstMarginPct           float64  `json:"estMarginPct"`
	CampaignDiscountPct    float64  `json:"campaignDiscountPct"`
	Suggestions            []string `json:"suggestions"`
}

// CatalogSummary resume la salud del catálogo para el dashboard.
type CatalogSummary struct {
	Total     int `json:"total"`
	Published int `json:"published"`
	Hidden    int `json:"hidden"`
	ZeroSales int `json:"zeroSales"`
	LowMargin int `json:"lowMargin"`
	LowStock  int `json:"lowStock"`
}

// ProductsOverview devuelve todos los productos (activos y ocultos), sus ventas,
// ranking de más y menos vendidos, y sugerencias de mejora.
func (s *AdminService) ProductsOverview(ctx context.Context, f domain.ProductFilter) (map[string]any, error) {
	f.IncludeInactive = true
	if f.Limit <= 0 {
		f.Limit = 500
	}
	products, err := s.store.ListProducts(ctx, f)
	if err != nil {
		return nil, err
	}
	orders, err := s.store.ListOrders(ctx, domain.OrderFilter{Limit: 500})
	if err != nil {
		return nil, err
	}

	type agg struct {
		units   int
		revenue float64
		margin  float64
	}
	sales := make(map[string]*agg)
	for _, o := range orders {
		st := strings.ToUpper(o.Status)
		if st == "CANCELADO" || st == "CANCELADA" || st == "ANULADO" || st == "DEVUELTO" {
			continue
		}
		for _, it := range o.Items {
			key := firstNonEmpty(it.ProductID, it.SKU)
			if key == "" {
				continue
			}
			a, ok := sales[key]
			if !ok {
				a = &agg{}
				sales[key] = a
			}
			a.units += it.Quantity
			a.revenue = round2(a.revenue + it.UnitPrice*float64(it.Quantity))
			if len(o.Items) > 0 {
				a.margin = round2(a.margin + o.Costs.Margin/float64(len(o.Items)))
			}
		}
	}

	enriched := make([]AdminProduct, 0, len(products))
	var summary CatalogSummary
	summary.Total = len(products)
	eff := s.EffectiveConfig(ctx)
	now := time.Now()
	const avgFreightCLP = 3990.0

	for _, p := range products {
		sale := p.CompareAtPrice
		if sale <= 0 {
			sale = round2(p.Price * eff.DefaultMarkup)
		}
		effectiveSale := eff.Campaign.Apply(sale, now)
		campPct := 0.0
		if eff.Campaign.Active(now) && eff.Campaign.DiscountPct > 0 {
			campPct = eff.Campaign.DiscountPct
		}
		commission := effectiveSale * eff.CommissionRate
		unitProfit := round2(effectiveSale - p.Price - commission)
		unitProfitFreeShip := round2(unitProfit - avgFreightCLP)
		estMarginPct := 0.0
		if effectiveSale > 0 {
			estMarginPct = round2(unitProfit / effectiveSale * 100)
		}
		a := sales[p.ID]
		if a == nil {
			a = sales[p.SKU]
		}
		units, rev, mar := 0, 0.0, 0.0
		if a != nil {
			units, rev, mar = a.units, a.revenue, a.margin
		}

		tips := make([]string, 0, 4)
		if units == 0 {
			summary.ZeroSales++
			tips = append(tips, "Sin ventas: mejora título, fotos o precio")
		}
		if estMarginPct < 25 {
			summary.LowMargin++
			tips = append(tips, "Margen bajo (<25%): sube el precio de venta")
		}
		if len(strings.TrimSpace(p.Description)) < 60 {
			tips = append(tips, "Descripción corta: agrega beneficios y medidas")
		}
		if len(p.Videos) == 0 {
			tips = append(tips, "Sin video: agrega un demo para subir conversión")
		}
		if p.Stock <= 5 {
			summary.LowStock++
			tips = append(tips, "Stock bajo en Dropi")
		}
		if p.Active {
			summary.Published++
		} else {
			summary.Hidden++
		}

		enriched = append(enriched, AdminProduct{
			Product:                p,
			Units:                  units,
			Revenue:                rev,
			Margin:                 mar,
			SalePrice:              sale,
			EffectiveSalePrice:     effectiveSale,
			UnitProfit:             unitProfit,
			UnitProfitWithFreeShip: unitProfitFreeShip,
			EstMarginPct:           estMarginPct,
			CampaignDiscountPct:    campPct,
			Suggestions:            tips,
		})
	}

	top := make([]AdminProduct, 0, len(enriched))
	for _, p := range enriched {
		if p.Units > 0 {
			top = append(top, p)
		}
	}
	sort.Slice(top, func(i, j int) bool {
		if top[i].Units != top[j].Units {
			return top[i].Units > top[j].Units
		}
		return top[i].Revenue > top[j].Revenue
	})
	if len(top) > 5 {
		top = top[:5]
	}

	least := make([]AdminProduct, len(enriched))
	copy(least, enriched)
	sort.Slice(least, func(i, j int) bool {
		if least[i].Units != least[j].Units {
			return least[i].Units < least[j].Units
		}
		return least[i].EstMarginPct < least[j].EstMarginPct
	})
	if len(least) > 5 {
		least = least[:5]
	}

	return map[string]any{
		"objects":      enriched,
		"count":        len(enriched),
		"summary":      summary,
		"topSelling":   top,
		"leastSelling": least,
	}, nil
}

// UpdateProduct guarda mejoras o visibilidad (publicar/sacar de la tienda) de un producto.
func (s *AdminService) UpdateProduct(ctx context.Context, id string, patch domain.ProductPatch) (*domain.Product, error) {
	if patch.CompareAtPrice != nil && *patch.CompareAtPrice < 0 {
		return nil, fmt.Errorf("%w: el precio de venta no puede ser negativo", ErrValidation)
	}
	if patch.Name != nil && strings.TrimSpace(*patch.Name) == "" {
		return nil, fmt.Errorf("%w: el nombre no puede estar vacío", ErrValidation)
	}
	updated, err := s.store.UpdateProduct(ctx, id, patch)
	if err != nil {
		return nil, err
	}
	if updated == nil {
		return nil, ErrNotFound
	}
	return updated, nil
}

// ImportProduct trae un producto puntual desde Dropi por su ID, cachea sus imágenes en el backend y lo activa.
func (s *AdminService) ImportProduct(ctx context.Context, dropiID string) (*domain.Product, error) {
	id := safeID(dropiID)
	if id == "" {
		return nil, fmt.Errorf("%w: falta el ID del producto en Dropi", ErrValidation)
	}
	remote, err := s.client.GetProduct(ctx, id)
	if err != nil {
		return nil, s.upstream(err)
	}
	remote.Active = true
	batch := []domain.Product{*remote}
	s.catalog.media.MirrorProducts(ctx, batch)
	if err := s.store.UpsertProducts(ctx, batch); err != nil {
		return nil, err
	}
	return s.store.GetProduct(ctx, remote.ID)
}

const settingsKey = "store_settings"

// EffectiveConfig combina la configuración de .env con los ajustes guardados en MariaDB.
func (s *AdminService) EffectiveConfig(ctx context.Context) config.Config {
	return loadEffectiveConfig(ctx, s.cfg, s.store)
}

func loadEffectiveConfig(ctx context.Context, base config.Config, st store.Store) config.Config {
	raw, err := st.GetSetting(ctx, settingsKey)
	if err != nil || strings.TrimSpace(raw) == "" {
		return base
	}
	var saved domain.StoreSettings
	if json.Unmarshal([]byte(raw), &saved) != nil {
		return base
	}
	if strings.TrimSpace(saved.StoreName) != "" {
		base.Store.Name = strings.TrimSpace(saved.StoreName)
	}
	if strings.TrimSpace(saved.Tagline) != "" {
		base.Store.Tagline = strings.TrimSpace(saved.Tagline)
	}
	if strings.TrimSpace(saved.WhatsApp) != "" {
		base.Store.WhatsApp = strings.TrimSpace(saved.WhatsApp)
	}
	if saved.DefaultMarkup > 1 {
		base.DefaultMarkup = saved.DefaultMarkup
	}
	base.EnableCOD = saved.EnableCOD
	if saved.FreeShippingMin >= 0 {
		base.FreeShippingMin = saved.FreeShippingMin
	}
	base.AutoHideOutOfStock = saved.AutoHideOutOfStock
	base.AutoProtectMargin = saved.AutoProtectMargin
	if saved.MinMarginPct > 0 {
		base.MinMarginPct = saved.MinMarginPct
	}
	base.AutoRecoverCarts = saved.AutoRecoverCarts
	if saved.WalletAlertThreshold > 0 {
		base.WalletAlertThreshold = saved.WalletAlertThreshold
	}
	if strings.TrimSpace(saved.TelegramBotToken) != "" {
		base.TelegramBotToken = strings.TrimSpace(saved.TelegramBotToken)
	}
	if strings.TrimSpace(saved.TelegramChatID) != "" {
		base.TelegramChatID = strings.TrimSpace(saved.TelegramChatID)
	}
	if strings.TrimSpace(saved.AlertWebhookURL) != "" {
		base.AlertWebhookURL = strings.TrimSpace(saved.AlertWebhookURL)
	}
	base.Campaign = config.Campaign{
		Name:        strings.TrimSpace(saved.CampaignName),
		Text:        strings.TrimSpace(saved.CampaignText),
		DiscountPct: saved.CampaignDiscountPct,
		EndsAt:      parseCampaignEnd(saved.CampaignEndsAt),
	}
	return base
}

func parseCampaignEnd(raw string) time.Time {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return time.Time{}
	}
	if t, err := time.Parse(time.RFC3339, raw); err == nil {
		return t
	}
	if t, err := time.ParseInLocation("2006-01-02", raw, time.Local); err == nil {
		return t.Add(24*time.Hour - time.Second)
	}
	return time.Time{}
}

// Settings devuelve los ajustes activos (BD o fallback .env) para el panel admin.
func (s *AdminService) Settings(ctx context.Context) domain.StoreSettings {
	eff := s.EffectiveConfig(ctx)
	ends := ""
	if !eff.Campaign.EndsAt.IsZero() {
		ends = eff.Campaign.EndsAt.Format("2006-01-02")
	}
	return domain.StoreSettings{
		StoreName:            eff.Store.Name,
		Tagline:              eff.Store.Tagline,
		WhatsApp:             eff.Store.WhatsApp,
		DefaultMarkup:        eff.DefaultMarkup,
		EnableCOD:            eff.EnableCOD,
		FreeShippingMin:      eff.FreeShippingMin,
		CampaignName:         eff.Campaign.Name,
		CampaignText:         eff.Campaign.Text,
		CampaignDiscountPct:  eff.Campaign.DiscountPct,
		CampaignEndsAt:       ends,
		AutoHideOutOfStock:   eff.AutoHideOutOfStock,
		AutoProtectMargin:    eff.AutoProtectMargin,
		MinMarginPct:         eff.MinMarginPct,
		AutoRecoverCarts:     eff.AutoRecoverCarts,
		WalletAlertThreshold: eff.WalletAlertThreshold,
		TelegramBotToken:     eff.TelegramBotToken,
		TelegramChatID:       eff.TelegramChatID,
		AlertWebhookURL:      eff.AlertWebhookURL,
	}
}

// SaveSettings persiste los ajustes de tienda y campaña en MariaDB sin reiniciar el servidor.
func (s *AdminService) SaveSettings(ctx context.Context, in domain.StoreSettings) (domain.StoreSettings, error) {
	if strings.TrimSpace(in.StoreName) == "" {
		return domain.StoreSettings{}, fmt.Errorf("%w: falta el nombre de la tienda", ErrValidation)
	}
	if in.DefaultMarkup <= 1 || in.DefaultMarkup > 10 {
		return domain.StoreSettings{}, fmt.Errorf("%w: el markup debe estar entre 1.05 y 10", ErrValidation)
	}
	if in.CampaignDiscountPct < 0 || in.CampaignDiscountPct >= 90 {
		return domain.StoreSettings{}, fmt.Errorf("%w: el descuento debe estar entre 0 y 89%%", ErrValidation)
	}
	data, err := json.Marshal(in)
	if err != nil {
		return domain.StoreSettings{}, err
	}
	if err := s.store.SetSetting(ctx, settingsKey, string(data)); err != nil {
		return domain.StoreSettings{}, err
	}
	return s.Settings(ctx), nil
}

// ResetTestData vacía pedidos y webhooks de prueba en MariaDB (solo en dev/demo).
func (s *AdminService) ResetTestData(ctx context.Context) (int64, int64, error) {
	if !s.cfg.DemoMode && s.cfg.Env == "prod" {
		return 0, 0, fmt.Errorf("%w: no permitido en producción live", ErrUnauthorized)
	}
	return s.store.ClearTestData(ctx)
}

// DeleteOrder elimina un pedido de prueba o cancelado.
func (s *AdminService) DeleteOrder(ctx context.Context, id string) error {
	if !s.cfg.DemoMode && s.cfg.Env == "prod" {
		return fmt.Errorf("%w: no permitido en producción live", ErrUnauthorized)
	}
	return s.store.DeleteOrder(ctx, id)
}

// ListBundles devuelve paquetes/combos enriquecidos con costo total y ganancia estimada.
func (s *AdminService) ListBundles(ctx context.Context, includeInactive bool) ([]domain.Bundle, error) {
	bundles, err := s.store.ListBundles(ctx, includeInactive)
	if err != nil {
		return nil, err
	}
	eff := s.EffectiveConfig(ctx)
	for i := range bundles {
		var cost, regular float64
		for j := range bundles[i].Items {
			it := &bundles[i].Items[j]
			if p, err := s.store.GetProduct(ctx, it.ProductID); err == nil && p != nil {
				it.Name = p.Name
				it.Cost = p.Price
				cost += p.Price * float64(it.Quantity)
				sale := p.CompareAtPrice
				if sale <= 0 {
					sale = p.Price * eff.DefaultMarkup
				}
				regular += sale * float64(it.Quantity)
				if bundles[i].Image == "" && len(p.Images) > 0 {
					bundles[i].Image = p.Images[0]
				}
			}
		}
		bundles[i].TotalCost = round2(cost)
		if bundles[i].CompareAtPrice <= 0 {
			bundles[i].CompareAtPrice = round2(regular)
		}
		commission := bundles[i].Price * eff.CommissionRate
		bundles[i].EstProfit = round2(bundles[i].Price - cost - commission)
		if bundles[i].Price > 0 {
			bundles[i].EstMarginPct = round2(bundles[i].EstProfit / bundles[i].Price * 100)
		}
	}
	return bundles, nil
}

// SaveBundle crea o actualiza un paquete/combo en MariaDB.
func (s *AdminService) SaveBundle(ctx context.Context, b domain.Bundle) (*domain.Bundle, error) {
	b.Name = strings.TrimSpace(b.Name)
	if b.Name == "" {
		return nil, fmt.Errorf("%w: falta el nombre del paquete", ErrValidation)
	}
	if b.Price <= 0 {
		return nil, fmt.Errorf("%w: el precio del paquete debe ser mayor a 0", ErrValidation)
	}
	if len(b.Items) == 0 {
		return nil, fmt.Errorf("%w: agrega al menos un producto al paquete", ErrValidation)
	}
	for _, it := range b.Items {
		if strings.TrimSpace(it.ProductID) == "" || it.Quantity < 1 {
			return nil, fmt.Errorf("%w: producto o cantidad inválidos en el paquete", ErrValidation)
		}
	}
	if b.ID == "" {
		b.ID = "pack-" + uuid.NewString()[:8]
	}
	if err := s.store.SaveBundle(ctx, &b); err != nil {
		return nil, err
	}
	all, err := s.ListBundles(ctx, true)
	if err != nil {
		return &b, nil
	}
	for i := range all {
		if all[i].ID == b.ID {
			return &all[i], nil
		}
	}
	return &b, nil
}

func (s *AdminService) DeleteBundle(ctx context.Context, id string) error {
	return s.store.DeleteBundle(ctx, id)
}

const walletReconcileKey = "wallet_last_reconciled_at"

// WalletReconciliation calcula cuánto transferir de Mercado Pago a la billetera de Dropi
// y cuánta ganancia limpia queda en Mercado Pago desde la última reposición marcada.
type WalletReconciliation struct {
	OrdersCount      int     `json:"ordersCount"`
	GrossReceived    float64 `json:"grossReceived"`
	MPCommission     float64 `json:"mpCommission"`
	ToReplenishDropi float64 `json:"toReplenishDropi"`
	NetProfit        float64 `json:"netProfit"`
	LastReconciledAt string  `json:"lastReconciledAt,omitempty"`
}

func (s *AdminService) WalletReconciliation(ctx context.Context) (WalletReconciliation, error) {
	raw, _ := s.store.GetSetting(ctx, walletReconcileKey)
	var since time.Time
	if raw != "" {
		since, _ = time.Parse(time.RFC3339, raw)
	}
	var out WalletReconciliation
	if !since.IsZero() {
		out.LastReconciledAt = since.Format(time.RFC3339)
	}
	err := s.store.ForEachOrder(ctx, func(o domain.Order) error {
		if !strings.EqualFold(o.PaymentMethod, "MERCADOPAGO") || !strings.EqualFold(o.PaymentStatus, "PAID") {
			return nil
		}
		if !since.IsZero() && !o.CreatedAt.After(since) {
			return nil
		}
		out.OrdersCount++
		out.GrossReceived += o.Total
		out.MPCommission += o.Costs.Commission
		out.ToReplenishDropi += o.Costs.ProductCost + o.Costs.FreightCost
		out.NetProfit += o.Costs.Margin
		return nil
	})
	if err != nil {
		return WalletReconciliation{}, err
	}
	out.GrossReceived = round2(out.GrossReceived)
	out.MPCommission = round2(out.MPCommission)
	out.ToReplenishDropi = round2(out.ToReplenishDropi)
	out.NetProfit = round2(out.NetProfit)
	return out, nil
}

func (s *AdminService) MarkWalletReconciled(ctx context.Context) (WalletReconciliation, error) {
	if err := s.store.SetSetting(ctx, walletReconcileKey, time.Now().UTC().Format(time.RFC3339)); err != nil {
		return WalletReconciliation{}, err
	}
	return s.WalletReconciliation(ctx)
}

func (s *AdminService) ListCoupons(ctx context.Context) ([]domain.Coupon, error) {
	return s.store.ListCoupons(ctx)
}

func (s *AdminService) SaveCoupon(ctx context.Context, c domain.Coupon) (*domain.Coupon, error) {
	c.Code = strings.ToUpper(strings.TrimSpace(c.Code))
	if len(c.Code) < 3 {
		return nil, fmt.Errorf("%w: el código debe tener al menos 3 caracteres", ErrValidation)
	}
	if c.DiscountPct <= 0 || c.DiscountPct >= 90 {
		return nil, fmt.Errorf("%w: descuento debe estar entre 1%% y 89%%", ErrValidation)
	}
	if err := s.store.SaveCoupon(ctx, &c); err != nil {
		return nil, err
	}
	return s.store.GetCoupon(ctx, c.Code)
}

func (s *AdminService) BulkUpdateProducts(ctx context.Context, ids []string, action string) (int64, error) {
	if len(ids) == 0 {
		return 0, fmt.Errorf("%w: selecciona al menos un producto", ErrValidation)
	}
	eff := s.EffectiveConfig(ctx)
	return s.store.BulkUpdateProducts(ctx, ids, action, eff.DefaultMarkup)
}

func (s *AdminService) DeleteCoupon(ctx context.Context, code string) error {
	return s.store.DeleteCoupon(ctx, code)
}

// TestAlert envía una notificación de prueba a Telegram y/o Webhook configurado.
func (s *AdminService) TestAlert(ctx context.Context) error {
	eff := s.EffectiveConfig(ctx)
	return s.alerter.SendSync(ctx, eff, "Prueba de Piloto Automático · "+eff.Store.Name,
		"Las alertas automáticas están activas. Recibirás avisos de ventas, despachos, novedades Dropi, reposición de billetera y resumen diario.")
}

// CheckWalletThresholdAlert avisa al dueño cuando el saldo por reponer a Dropi supera el umbral (máx 1 vez cada 12h).
func (s *AdminService) CheckWalletThresholdAlert(ctx context.Context) (bool, error) {
	eff := s.EffectiveConfig(ctx)
	if eff.WalletAlertThreshold <= 0 || !notify.HasAlertChannels(eff) {
		return false, nil
	}
	rec, err := s.WalletReconciliation(ctx)
	if err != nil || rec.ToReplenishDropi < eff.WalletAlertThreshold {
		return false, err
	}
	if lastRaw, _ := s.store.GetSetting(ctx, "wallet_last_alert_at"); lastRaw != "" {
		if lastAt, perr := time.Parse(time.RFC3339, lastRaw); perr == nil && time.Since(lastAt) < 12*time.Hour {
			return false, nil
		}
	}
	s.alerter.Send(eff, "Reposición de billetera Dropi sugerida",
		fmt.Sprintf("Tienes %d pedidos pagados acumulados.\n• Transferir a Dropi: $%.0f CLP\n• Tu ganancia neta en Mercado Pago: $%.0f CLP",
			rec.OrdersCount, rec.ToReplenishDropi, rec.NetProfit))
	_ = s.store.SetSetting(ctx, "wallet_last_alert_at", time.Now().UTC().Format(time.RFC3339))
	return true, nil
}

// SendDailyDigestIfDue envía un resumen diario automático a las 21:00 hora local (1 vez por día).
func (s *AdminService) SendDailyDigestIfDue(ctx context.Context) (bool, error) {
	eff := s.EffectiveConfig(ctx)
	if !notify.HasAlertChannels(eff) {
		return false, nil
	}
	now := time.Now()
	if now.Hour() < 21 {
		return false, nil
	}
	today := now.Format("2006-01-02")
	if last, _ := s.store.GetSetting(ctx, "daily_digest_last_date"); last == today {
		return false, nil
	}
	ov, err := s.orders.Overview(ctx, 1)
	if err != nil {
		return false, err
	}
	rec, _ := s.WalletReconciliation(ctx)
	s.alerter.Send(eff, "Resumen diario · "+eff.Store.Name+" ("+today+")",
		fmt.Sprintf("• Pedidos hoy: %d (entregados: %d, pendientes: %d)\n• Ventas brutas: $%.0f CLP\n• Ganancia neta: $%.0f CLP\n• Por reponer a Dropi: $%.0f CLP",
			ov.Orders, ov.Delivered, ov.Pending, ov.Revenue, ov.Margin, rec.ToReplenishDropi))
	_ = s.store.SetSetting(ctx, "daily_digest_last_date", today)
	return true, nil
}

// RunAutomationCycle ejecuta manualmente todo el ciclo de piloto automático y devuelve un reporte.
func (s *AdminService) RunAutomationCycle(ctx context.Context) map[string]any {
	report := map[string]any{"ranAt": time.Now().UTC().Format(time.RFC3339)}
	if count, err := s.catalog.Sync(ctx); err != nil {
		report["catalogError"] = err.Error()
	} else {
		report["catalogSynced"] = count
	}
	if n, err := s.orders.DispatchPendingPaid(ctx); err == nil {
		report["dispatchedPaid"] = n
	}
	if n, err := s.orders.RecoverAbandoned(ctx, 30*time.Minute); err == nil {
		report["abandonedReminders"] = n
	}
	if n, err := s.orders.ExpireUnpaid(ctx, 24*time.Hour); err == nil {
		report["expiredUnpaid"] = n
	}
	if n, err := s.orders.RefreshPending(ctx); err == nil {
		report["ordersRefreshed"] = n
	}
	if alerted, err := s.CheckWalletThresholdAlert(ctx); err == nil {
		report["walletAlertSent"] = alerted
	}
	return report
}
