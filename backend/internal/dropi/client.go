// Package dropi implementa el cliente de la API oficial de Integraciones de Dropi.
package dropi

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"dropi-api/internal/config"
	"dropi-api/internal/domain"
)

// Client es la interfaz que consumen los servicios. El modo demo la implementa
// sin red, para desarrollar la landing y el dashboard sin credenciales.
type Client interface {
	ListProducts(ctx context.Context, pageSize int) ([]domain.Product, error)
	GetProduct(ctx context.Context, id string) (*domain.Product, error)
	Recommended(ctx context.Context, params map[string]any) ([]domain.Product, error)
	Favorites(ctx context.Context, params map[string]any) ([]domain.Product, error)
	ListCategories(ctx context.Context) ([]domain.Category, error)
	ListDepartments(ctx context.Context) ([]domain.Category, error)
	ListCities(ctx context.Context) ([]domain.City, error)
	ListCarriers(ctx context.Context) ([]domain.Carrier, error)
	QuoteFreight(ctx context.Context, params map[string]any) ([]domain.FreightQuote, error)
	CreateOrder(ctx context.Context, in CreateOrderInput) (*domain.Order, error)
	GetOrder(ctx context.Context, id string) (*domain.Order, error)
	GetOrderByGuide(ctx context.Context, guide string) (*domain.Order, error)
	ListOrders(ctx context.Context, params map[string]any) ([]domain.Order, error)
	GetLabel(ctx context.Context, id string) ([]byte, error)
	Wallet(ctx context.Context, params map[string]any) ([]byte, error)
	Raw(ctx context.Context, method, path string, body any) ([]byte, error)
}

// CreateOrderInput es el payload que se envía a Dropi para crear una orden.
type CreateOrderInput struct {
	ShopOrderID    string
	Customer       domain.Customer
	Items          []domain.OrderItem
	CityID         string
	CarrierID      string
	CollectionType string
}

// New devuelve el cliente real o el de demostración según las credenciales.
func New(cfg config.Config) Client {
	if cfg.DemoMode {
		return NewDemoClient()
	}
	return NewHTTPClient(cfg)
}

// HTTPClient consume la API de Dropi con reintentos y el header oficial.
type HTTPClient struct {
	baseURL    string
	key        string
	origin     string
	paths      config.DropiPaths
	http       *http.Client
	maxRetries int
}

// NewHTTPClient construye un cliente HTTP (útil también en tests con httptest).
func NewHTTPClient(cfg config.Config) *HTTPClient {
	retries := cfg.DropiMaxRetries
	if retries < 1 {
		retries = 1
	}
	return &HTTPClient{
		baseURL:    cfg.DropiBaseURL,
		key:        cfg.DropiKey,
		origin:     cfg.DropiOrigin,
		paths:      cfg.Paths,
		http:       &http.Client{Timeout: cfg.DropiHTTPTimeout},
		maxRetries: retries,
	}
}

// Raw permite a los endpoints de administración consumir operaciones nuevas
// de Dropi sin recompilar. Solo acepta rutas relativas para evitar SSRF.
func (c *HTTPClient) Raw(ctx context.Context, method, path string, body any) ([]byte, error) {
	if !strings.HasPrefix(path, "/") || strings.Contains(path, "://") || strings.Contains(path, "..") {
		return nil, fmt.Errorf("ruta inválida: %q", path)
	}
	method = strings.ToUpper(method)
	switch method {
	case http.MethodGet, http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete:
	default:
		return nil, fmt.Errorf("método no permitido: %q", method)
	}
	return c.request(ctx, method, path, body)
}

func (c *HTTPClient) ListProducts(ctx context.Context, pageSize int) ([]domain.Product, error) {
	if pageSize < 1 {
		pageSize = 100
	}
	seen := make(map[string]struct{})
	out := make([]domain.Product, 0, pageSize)
	for start, page := 0, 0; page < 100; page++ {
		body := map[string]any{
			"pageSize": pageSize, "startData": start, "no_count": true,
			"order_by": "id", "order_type": "asc",
		}
		data, err := c.request(ctx, http.MethodPost, c.paths.Products, body)
		if err != nil {
			return nil, err
		}
		items, err := decodeList[rawProduct](data)
		if err != nil {
			return nil, err
		}
		for _, raw := range items {
			p := mapProduct(raw)
			if p.ID == "" {
				continue
			}
			if _, ok := seen[p.ID]; ok {
				continue
			}
			seen[p.ID] = struct{}{}
			out = append(out, p)
		}
		if len(items) < pageSize {
			break
		}
		start += pageSize
	}
	return out, nil
}

func (c *HTTPClient) GetProduct(ctx context.Context, id string) (*domain.Product, error) {
	data, err := c.request(ctx, http.MethodGet, fmt.Sprintf(c.paths.Product, id), nil)
	if err != nil {
		return nil, err
	}
	var raw rawProduct
	if err := decode(data, &raw); err != nil {
		return nil, err
	}
	p := mapProduct(raw)
	return &p, nil
}

func (c *HTTPClient) Recommended(ctx context.Context, params map[string]any) ([]domain.Product, error) {
	return c.productList(ctx, c.paths.Recommended, params)
}

func (c *HTTPClient) Favorites(ctx context.Context, params map[string]any) ([]domain.Product, error) {
	return c.productList(ctx, c.paths.Favorites, params)
}

func (c *HTTPClient) productList(ctx context.Context, path string, params map[string]any) ([]domain.Product, error) {
	var body any
	if params != nil {
		body = params
	}
	data, err := c.request(ctx, http.MethodPost, path, body)
	if err != nil {
		return nil, err
	}
	items, err := decodeList[rawProduct](data)
	if err != nil {
		return nil, err
	}
	out := make([]domain.Product, 0, len(items))
	for _, raw := range items {
		out = append(out, mapProduct(raw))
	}
	return out, nil
}

func (c *HTTPClient) ListCategories(ctx context.Context) ([]domain.Category, error) {
	data, err := c.request(ctx, http.MethodGet, c.paths.Categories, nil)
	if err != nil {
		return nil, err
	}
	items, err := decodeList[rawCategory](data)
	if err != nil {
		return nil, err
	}
	out := make([]domain.Category, 0, len(items))
	for _, raw := range items {
		out = append(out, mapCategory(raw))
	}
	return out, nil
}

func (c *HTTPClient) ListDepartments(ctx context.Context) ([]domain.Category, error) {
	data, err := c.request(ctx, http.MethodGet, c.paths.Departments, nil)
	if err != nil {
		return nil, err
	}
	items, err := decodeList[rawCategory](data)
	if err != nil {
		return nil, err
	}
	out := make([]domain.Category, 0, len(items))
	for _, raw := range items {
		out = append(out, mapCategory(raw))
	}
	return out, nil
}

func (c *HTTPClient) ListCities(ctx context.Context) ([]domain.City, error) {
	data, err := c.request(ctx, http.MethodGet, c.paths.Cities, nil)
	if err != nil {
		return nil, err
	}
	items, err := decodeList[rawCity](data)
	if err != nil {
		return nil, err
	}
	out := make([]domain.City, 0, len(items))
	for _, raw := range items {
		out = append(out, mapCity(raw))
	}
	return out, nil
}

func (c *HTTPClient) ListCarriers(ctx context.Context) ([]domain.Carrier, error) {
	data, err := c.request(ctx, http.MethodGet, c.paths.Carriers, nil)
	if err != nil {
		return nil, err
	}
	items, err := decodeList[rawCarrier](data)
	if err != nil {
		return nil, err
	}
	out := make([]domain.Carrier, 0, len(items))
	for _, raw := range items {
		out = append(out, mapCarrier(raw))
	}
	return out, nil
}

func (c *HTTPClient) QuoteFreight(ctx context.Context, params map[string]any) ([]domain.FreightQuote, error) {
	data, err := c.request(ctx, http.MethodPost, c.paths.Quote, params)
	if err != nil {
		return nil, err
	}
	items, err := decodeList[rawQuote](data)
	if err != nil {
		return nil, err
	}
	out := make([]domain.FreightQuote, 0, len(items))
	for _, raw := range items {
		out = append(out, mapQuote(raw))
	}
	return out, nil
}

func (c *HTTPClient) CreateOrder(ctx context.Context, in CreateOrderInput) (*domain.Order, error) {
	products := make([]map[string]any, 0, len(in.Items))
	for _, item := range in.Items {
		products = append(products, map[string]any{
			"id": item.ProductID, "variation_id": nullable(item.VariantID), "quantity": item.Quantity, "price": item.UnitPrice,
		})
	}
	collection := in.CollectionType
	if collection == "" {
		collection = "CON_RECAUDO"
	}
	body := map[string]any{
		"shop_order_id": in.ShopOrderID,
		"name":          in.Customer.Name,
		"surname":       in.Customer.Surname,
		"phone":         in.Customer.Phone,
		"direction":     in.Customer.Address,
		"address":       in.Customer.Address,
		"city":          in.Customer.City,
		"state":         in.Customer.Department,
		"city_id":       firstNonEmpty(in.CityID, in.Customer.CityID),
		"client_email":  in.Customer.Email,
		"dni":           in.Customer.DNI,
		"dni_type":      in.Customer.DNIType,
		"notes":         in.Customer.Notes,
		"type":          collection,
		"products":      products,
	}
	if in.CarrierID != "" {
		body["shipping_company_id"] = in.CarrierID
		body["distributionCompany"] = in.CarrierID
	}
	data, err := c.request(ctx, http.MethodPost, c.paths.OrderCreate, body)
	if err != nil {
		return nil, err
	}
	var raw rawOrder
	if err := decode(data, &raw); err != nil {
		return nil, err
	}
	order := mapOrder(raw)
	if order.DropiOrderID == "" {
		return nil, fmt.Errorf("dropi no devolvió el id de la orden: %s", truncate(string(data), 160))
	}
	return &order, nil
}

func (c *HTTPClient) GetOrder(ctx context.Context, id string) (*domain.Order, error) {
	data, err := c.request(ctx, http.MethodGet, fmt.Sprintf(c.paths.Order, id), nil)
	if err != nil {
		return nil, err
	}
	return decodeOrder(data)
}

func (c *HTTPClient) GetOrderByGuide(ctx context.Context, guide string) (*domain.Order, error) {
	data, err := c.request(ctx, http.MethodGet, fmt.Sprintf(c.paths.OrderByGuide, guide), nil)
	if err != nil {
		return nil, err
	}
	return decodeOrder(data)
}

func (c *HTTPClient) ListOrders(ctx context.Context, params map[string]any) ([]domain.Order, error) {
	var body any
	if params != nil {
		body = params
	}
	data, err := c.request(ctx, http.MethodPost, c.paths.Orders, body)
	if err != nil {
		return nil, err
	}
	items, err := decodeList[rawOrder](data)
	if err != nil {
		return nil, err
	}
	out := make([]domain.Order, 0, len(items))
	for _, raw := range items {
		out = append(out, mapOrder(raw))
	}
	return out, nil
}

func (c *HTTPClient) GetLabel(ctx context.Context, id string) ([]byte, error) {
	return c.request(ctx, http.MethodGet, fmt.Sprintf(c.paths.Label, id), nil)
}

func (c *HTTPClient) Wallet(ctx context.Context, params map[string]any) ([]byte, error) {
	var body any
	if params != nil {
		body = params
	}
	return c.request(ctx, http.MethodPost, c.paths.Wallet, body)
}

func decodeOrder(data []byte) (*domain.Order, error) {
	var raw rawOrder
	if err := decode(data, &raw); err == nil && (raw.ID != "" || raw.OrderID != "") {
		order := mapOrder(raw)
		return &order, nil
	}
	items, err := decodeList[rawOrder](data)
	if err != nil || len(items) == 0 {
		return nil, fmt.Errorf("dropi: orden no encontrada (%s)", truncate(string(data), 120))
	}
	order := mapOrder(items[0])
	return &order, nil
}

func (c *HTTPClient) request(ctx context.Context, method, path string, body any) ([]byte, error) {
	var payload []byte
	if body != nil {
		var err error
		payload, err = json.Marshal(body)
		if err != nil {
			return nil, fmt.Errorf("codificar body: %w", err)
		}
	}
	url := strings.TrimRight(c.baseURL, "/") + path
	var lastErr error
	for attempt := 0; attempt < c.maxRetries; attempt++ {
		if attempt > 0 {
			delay := time.Duration(150*(1<<(attempt-1))) * time.Millisecond
			select {
			case <-ctx.Done():
				return nil, ctx.Err()
			case <-time.After(delay):
			}
		}
		req, err := http.NewRequestWithContext(ctx, method, url, bytes.NewReader(payload))
		if err != nil {
			return nil, err
		}
		req.Header.Set("Accept", "application/json")
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("dropi-integration-key", c.key)
		req.Header.Set("x-captcha-token", "")
		if c.origin != "" {
			req.Header.Set("Origin", c.origin)
			req.Header.Set("Referer", c.origin)
		}
		resp, err := c.http.Do(req)
		if err != nil {
			lastErr = err
			continue
		}
		data, readErr := io.ReadAll(io.LimitReader(resp.Body, 16<<20))
		_ = resp.Body.Close()
		if readErr != nil {
			lastErr = readErr
			continue
		}
		if resp.StatusCode >= 200 && resp.StatusCode < 300 {
			return data, nil
		}
		lastErr = fmt.Errorf("dropi %s %s → %d: %s", method, path, resp.StatusCode, truncate(string(data), 160))
		if resp.StatusCode < 500 && resp.StatusCode != http.StatusTooManyRequests {
			break
		}
	}
	return nil, lastErr
}

func nullable(v string) any {
	if v == "" {
		return nil
	}
	return v
}
