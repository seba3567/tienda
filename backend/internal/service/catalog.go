package service

import (
	"bytes"
	"context"
	"encoding/csv"
	"fmt"
	"log/slog"
	"math"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"dropi-api/internal/config"
	"dropi-api/internal/domain"
	"dropi-api/internal/dropi"
	"dropi-api/internal/media"
	"dropi-api/internal/notify"
	"dropi-api/internal/store"
)

// CatalogService cachea el catálogo de Dropi en MariaDB.
type CatalogService struct {
	cfg     config.Config
	client  dropi.Client
	store   store.Store
	media   *media.Cache
	alerter *notify.Alerter
	log     *slog.Logger
	mu      sync.Mutex
}

func NewCatalogService(cfg config.Config, client dropi.Client, st store.Store, log *slog.Logger) *CatalogService {
	return &CatalogService{
		cfg: cfg, client: client, store: st,
		media: media.NewCache(cfg.MediaCacheDir, log), alerter: notify.NewAlerter(log), log: log,
	}
}

// Sync descarga todas las páginas de productos, cachea sus imágenes en disco y las guarda en la BD.
func (s *CatalogService) Sync(ctx context.Context) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	products, err := s.client.ListProducts(ctx, s.cfg.PageSize)
	if err != nil {
		return 0, fmt.Errorf("%w: %v", ErrUpstream, err)
	}
	if mirrored := s.media.MirrorProducts(ctx, products); mirrored > 0 {
		s.log.Info("imágenes de Dropi cacheadas en el backend", "imagenes", mirrored)
	}
	if err := s.store.UpsertProducts(ctx, products); err != nil {
		return 0, fmt.Errorf("guardar catálogo: %w", err)
	}
	eff := loadEffectiveConfig(ctx, s.cfg, s.store)
	hidden, restored, repriced, err := s.store.ApplyAutopilotCatalogRules(
		ctx, eff.AutoHideOutOfStock, eff.AutoProtectMargin, eff.MinMarginPct, eff.DefaultMarkup, eff.CommissionRate,
	)
	if err != nil {
		s.log.Warn("error aplicando reglas automáticas de catálogo", "error", err)
	} else if hidden > 0 || restored > 0 || repriced > 0 {
		s.log.Info("piloto automático de catálogo ejecutado", "ocultados_sin_stock", hidden, "reactivados", restored, "precios_protegidos", repriced)
		s.alerter.Send(eff, "Piloto Automático de Catálogo",
			fmt.Sprintf("Sincronización Dropi aplicada:\n• Ocultados sin stock: %d\n• Reactivados con stock: %d\n• Precios ajustados por margen: %d", hidden, restored, repriced))
	}
	if err := s.store.SetSync(ctx, "catalog", time.Now()); err != nil {
		return 0, err
	}
	s.log.Info("catálogo sincronizado", "productos", len(products))
	return len(products), nil
}

// SyncIfStale sincroniza solo si pasó el intervalo configurado.
func (s *CatalogService) SyncIfStale(ctx context.Context, interval time.Duration) error {
	last, err := s.store.LastSync(ctx, "catalog")
	if err != nil {
		return err
	}
	if !last.IsZero() && time.Since(last) < interval {
		return nil
	}
	_, err = s.Sync(ctx)
	return err
}

// SyncReference guarda ciudades, transportadoras y categorías.
func (s *CatalogService) SyncReference(ctx context.Context) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	last, err := s.store.LastSync(ctx, "reference")
	if err != nil {
		return err
	}
	if !last.IsZero() && time.Since(last) < s.cfg.RefInterval {
		return nil
	}

	categories, err := s.client.ListCategories(ctx)
	if err != nil {
		s.log.Warn("no se pudieron sincronizar categorías", "error", err)
	} else if err := s.store.UpsertCategories(ctx, categories); err != nil {
		return err
	}
	cities, err := s.client.ListCities(ctx)
	if err != nil {
		s.log.Warn("no se pudieron sincronizar ciudades", "error", err)
	} else if err := s.store.UpsertCities(ctx, cities); err != nil {
		return err
	}
	carriers, err := s.client.ListCarriers(ctx)
	if err != nil {
		s.log.Warn("no se pudieron sincronizar transportadoras", "error", err)
	} else if err := s.store.UpsertCarriers(ctx, carriers); err != nil {
		return err
	}
	return s.store.SetSync(ctx, "reference", time.Now())
}

// ForceSyncReference ignora el intervalo y vuelve a traer datos de referencia.
func (s *CatalogService) ForceSyncReference(ctx context.Context) error {
	if err := s.store.SetSync(ctx, "reference", time.Time{}); err != nil {
		return err
	}
	return s.SyncReference(ctx)
}

func (s *CatalogService) ListProducts(ctx context.Context, f domain.ProductFilter) ([]domain.Product, error) {
	return s.store.ListProducts(ctx, f)
}

func (s *CatalogService) CountProducts(ctx context.Context, f domain.ProductFilter) (int64, error) {
	return s.store.CountProducts(ctx, f)
}

func (s *CatalogService) ListReviews(ctx context.Context, productID string) ([]domain.Review, error) {
	return s.store.ListReviews(ctx, productID)
}

// CreateVerifiedReview solo permite reseñar a clientes con un pedido real pagado o entregado que incluya el producto.
func (s *CatalogService) CreateVerifiedReview(ctx context.Context, productID, orderID string, rating int, comment string) (*domain.Review, error) {
	orderID = strings.TrimSpace(orderID)
	comment = strings.TrimSpace(comment)
	if orderID == "" {
		return nil, fmt.Errorf("%w: ingresa el ID de tu pedido para verificar la compra", ErrValidation)
	}
	if rating < 1 || rating > 5 {
		return nil, fmt.Errorf("%w: la calificación debe ser entre 1 y 5 estrellas", ErrValidation)
	}
	if len(comment) < 5 {
		return nil, fmt.Errorf("%w: escribe un comentario de al menos 5 caracteres", ErrValidation)
	}
	order, err := s.store.GetOrder(ctx, orderID)
	if err != nil {
		return nil, err
	}
	if order == nil {
		return nil, fmt.Errorf("%w: no encontramos un pedido con ese ID", ErrValidation)
	}
	status := strings.ToUpper(order.Status)
	paid := strings.EqualFold(order.PaymentStatus, "PAID") || status == "ENTREGADO" || status == "ENTREGADA"
	if !paid {
		return nil, fmt.Errorf("%w: solo los pedidos pagados o entregados pueden dejar reseña", ErrValidation)
	}
	bought := false
	for _, it := range order.Items {
		if it.ProductID == productID {
			bought = true
			break
		}
	}
	if !bought {
		return nil, fmt.Errorf("%w: ese pedido no incluye este producto", ErrValidation)
	}
	exists, err := s.store.HasReviewForOrder(ctx, order.ID, productID)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, fmt.Errorf("%w: ya dejaste una reseña para este producto en ese pedido", ErrValidation)
	}
	author := strings.TrimSpace(order.Customer.Name)
	if parts := strings.Fields(author); len(parts) > 1 {
		author = parts[0] + " " + string([]rune(parts[1])[0]) + "."
	}
	if author == "" {
		author = "Cliente verificado"
	}
	rev := &domain.Review{
		ID: uuid.NewString(), ProductID: productID, OrderID: order.ID,
		AuthorName: author, Rating: rating, Comment: comment, Verified: true, CreatedAt: time.Now(),
	}
	if err := s.store.CreateReview(ctx, rev); err != nil {
		return nil, err
	}
	rev.OrderID = ""
	return rev, nil
}

// ProductsFeedCSV genera un feed compatible con Meta Catalog (Instagram/Facebook) y Google Merchant.
func (s *CatalogService) ProductsFeedCSV(ctx context.Context) ([]byte, error) {
	products, err := s.store.ListProducts(ctx, domain.ProductFilter{InStock: true, Limit: 500})
	if err != nil {
		return nil, err
	}
	eff := loadEffectiveConfig(ctx, s.cfg, s.store)
	baseURL := strings.TrimRight(eff.StoreBaseURL, "/")
	var buf bytes.Buffer
	w := csv.NewWriter(&buf)
	_ = w.Write([]string{"id", "title", "description", "availability", "condition", "price", "link", "image_link", "brand", "google_product_category"})
	now := time.Now()
	for _, p := range products {
		sale := p.CompareAtPrice
		if sale <= 0 {
			sale = math.Round(p.Price * eff.DefaultMarkup)
		}
		sale = eff.Campaign.Apply(sale, now)
		img := ""
		if len(p.Images) > 0 {
			img = p.Images[0]
			if strings.HasPrefix(img, "/") {
				img = baseURL + img
			}
		}
		_ = w.Write([]string{
			p.ID, p.Name, p.Description, "in stock", "new",
			fmt.Sprintf("%.0f CLP", sale),
			baseURL + "/products/" + p.ID,
			img, eff.Store.Name, p.CategoryName,
		})
	}
	w.Flush()
	return buf.Bytes(), w.Error()
}

func (s *CatalogService) GetProduct(ctx context.Context, id string) (*domain.Product, error) {
	p, err := s.store.GetProduct(ctx, id)
	if err != nil {
		return nil, err
	}
	if p == nil {
		return nil, ErrNotFound
	}
	return p, nil
}

func (s *CatalogService) ListCities(ctx context.Context) ([]domain.City, error) {
	return s.store.ListCities(ctx)
}

func (s *CatalogService) ListCarriers(ctx context.Context) ([]domain.Carrier, error) {
	return s.store.ListCarriers(ctx)
}

// ListCategories devuelve solo categorías con productos activos y su cantidad real,
// derivándolas dinámicamente del catálogo sincronizado para que los menús nunca queden vacíos.
func (s *CatalogService) ListCategories(ctx context.Context) ([]domain.Category, error) {
	products, err := s.store.ListProducts(ctx, domain.ProductFilter{Limit: 500})
	if err != nil {
		return s.store.ListCategories(ctx)
	}
	byKey := make(map[string]*domain.Category)
	for _, p := range products {
		name := strings.TrimSpace(p.CategoryName)
		if name == "" {
			continue
		}
		key := strings.ToLower(name)
		entry, ok := byKey[key]
		if !ok {
			entry = &domain.Category{ID: firstNonEmpty(p.CategoryID, key), Name: name}
			byKey[key] = entry
		}
		entry.Count++
	}
	if len(byKey) == 0 {
		return s.store.ListCategories(ctx)
	}
	out := make([]domain.Category, 0, len(byKey))
	for _, c := range byKey {
		out = append(out, *c)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Count != out[j].Count {
			return out[i].Count > out[j].Count
		}
		return out[i].Name < out[j].Name
	})
	return out, nil
}

// Departments se deriva de las ciudades cacheadas (Dropi no siempre expone
// el endpoint de departamentos en Integraciones).
func (s *CatalogService) Departments(ctx context.Context) ([]domain.Category, error) {
	cities, err := s.store.ListCities(ctx)
	if err != nil {
		return nil, err
	}
	seen := make(map[string]struct{})
	out := make([]domain.Category, 0)
	for _, c := range cities {
		key := firstNonEmpty(c.DepartmentID, c.Department)
		if key == "" {
			continue
		}
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, domain.Category{ID: key, Name: firstNonEmpty(c.Department, c.Name)})
	}
	return out, nil
}

func (s *CatalogService) Quote(ctx context.Context, params map[string]any) ([]domain.FreightQuote, error) {
	if firstNonEmpty(fmt.Sprint(params["cityId"])) == "" || fmt.Sprint(params["cityId"]) == "<nil>" {
		return nil, fmt.Errorf("%w: cityId es obligatorio", ErrValidation)
	}
	quotes, err := s.client.QuoteFreight(ctx, params)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrUpstream, err)
	}
	return quotes, nil
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}
