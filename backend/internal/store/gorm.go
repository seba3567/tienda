package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"github.com/glebarez/sqlite"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"gorm.io/gorm/logger"

	"dropi-api/internal/config"
	"dropi-api/internal/domain"
)

// GormStore es la implementación con GORM (MariaDB en producción).
type GormStore struct {
	db *gorm.DB
}

// Close libera el pool de conexiones (necesario en Windows para borrar BD temporales).
func (s *GormStore) Close() error {
	sqlDB, err := s.db.DB()
	if err != nil {
		return err
	}
	return sqlDB.Close()
}

func open(cfg config.Config) (Store, error) {
	var db *gorm.DB
	var err error
	gormCfg := &gorm.Config{Logger: logger.New(
		log.New(os.Stdout, "\r\n", log.LstdFlags),
		logger.Config{LogLevel: logger.Warn, IgnoreRecordNotFoundError: true},
	)}
	if cfg.DBDriver == "sqlite" {
		db, err = gorm.Open(sqlite.Open(strings.TrimPrefix(cfg.DBDSN, "file:")), gormCfg)
	} else {
		db, err = gorm.Open(mysql.Open(cfg.DBDSN), gormCfg)
	}
	if err != nil {
		return nil, fmt.Errorf("conectar a la base de datos: %w", err)
	}
	if err := db.AutoMigrate(
		&productModel{}, &categoryModel{}, &cityModel{}, &carrierModel{},
		&orderModel{}, &webhookEventModel{}, &syncStateModel{}, &settingModel{}, &bundleModel{}, &couponModel{}, &reviewModel{},
		&customerModel{}, &customerSessionModel{}, &customerFavoriteModel{},
	); err != nil {
		return nil, fmt.Errorf("auto-migrar esquema: %w", err)
	}
	return &GormStore{db: db}, nil
}

// ── Catálogo ──────────────────────────────────────────────────────────────

func (s *GormStore) UpsertProducts(ctx context.Context, products []domain.Product) error {
	if len(products) == 0 {
		return nil
	}
	var customized []productModel
	_ = s.db.WithContext(ctx).Where("custom_edited = ?", true).Find(&customized).Error
	customByID := make(map[string]productModel, len(customized))
	for _, c := range customized {
		customByID[c.ID] = c
	}

	models := make([]productModel, 0, len(products))
	for _, p := range products {
		m := productToModel(p)
		if prev, ok := customByID[m.ID]; ok {
			// Conserva las mejoras y visibilidad definidas en el dashboard;
			// solo sincroniza costo, stock, variantes y categoría desde Dropi.
			m.Name = prev.Name
			m.Description = prev.Description
			m.CompareAtPrice = prev.CompareAtPrice
			m.Active = prev.Active
			m.Favorite = prev.Favorite
			m.ImagesJSON = prev.ImagesJSON
			m.VideosJSON = prev.VideosJSON
			m.CustomEdited = true
		}
		models = append(models, m)
	}
	return s.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "id"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"sku", "name", "description", "price", "compare_at_price", "currency", "stock",
			"images_json", "videos_json", "variants_json", "category_id", "category_name", "active", "favorite", "updated_at",
		}),
	}).CreateInBatches(models, 200).Error
}

func (s *GormStore) UpdateProduct(ctx context.Context, id string, patch domain.ProductPatch) (*domain.Product, error) {
	updates := map[string]any{"custom_edited": true, "updated_at": time.Now()}
	if patch.Name != nil {
		updates["name"] = strings.TrimSpace(*patch.Name)
	}
	if patch.Description != nil {
		updates["description"] = strings.TrimSpace(*patch.Description)
	}
	if patch.CompareAtPrice != nil {
		updates["compare_at_price"] = *patch.CompareAtPrice
	}
	if patch.Active != nil {
		updates["active"] = *patch.Active
	}
	if patch.Favorite != nil {
		updates["favorite"] = *patch.Favorite
	}
	if patch.Images != nil {
		updates["images_json"] = mustJSON(*patch.Images)
	}
	if patch.Videos != nil {
		updates["videos_json"] = mustJSON(*patch.Videos)
	}
	res := s.db.WithContext(ctx).Model(&productModel{}).Where("id = ?", id).Updates(updates)
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		return nil, nil
	}
	return s.GetProduct(ctx, id)
}

func (s *GormStore) productQuery(ctx context.Context, f domain.ProductFilter) *gorm.DB {
	q := s.db.WithContext(ctx).Model(&productModel{})
	if len(f.IDs) > 0 {
		q = q.Where("id IN ?", f.IDs)
	}
	if strings.TrimSpace(f.Query) != "" {
		like := "%" + strings.TrimSpace(f.Query) + "%"
		q = q.Where("name LIKE ? OR sku LIKE ? OR category_name LIKE ? OR description LIKE ?", like, like, like, like)
	}
	if f.Category != "" {
		q = q.Where("LOWER(category_id) = LOWER(?) OR LOWER(category_name) = LOWER(?)", f.Category, f.Category)
	}
	markup := f.Markup
	if markup <= 0 {
		markup = 1.5
	}
	if f.MinPrice > 0 {
		q = q.Where("CASE WHEN compare_at_price > 0 THEN compare_at_price ELSE price * ? END >= ?", markup, f.MinPrice)
	}
	if f.MaxPrice > 0 {
		q = q.Where("CASE WHEN compare_at_price > 0 THEN compare_at_price ELSE price * ? END <= ?", markup, f.MaxPrice)
	}
	if f.Favorite {
		q = q.Where("favorite = ?", true)
	}
	if f.InStock {
		q = q.Where("stock > 0")
	}
	switch strings.ToLower(f.Status) {
	case "active":
		q = q.Where("active = ?", true)
	case "hidden":
		q = q.Where("active = ?", false)
	default:
		if !f.IncludeInactive {
			q = q.Where("active = ?", true)
		}
	}
	return q
}

func (s *GormStore) CountProducts(ctx context.Context, f domain.ProductFilter) (int64, error) {
	var total int64
	if err := s.productQuery(ctx, f).Count(&total).Error; err != nil {
		return 0, err
	}
	return total, nil
}

func (s *GormStore) ListProducts(ctx context.Context, f domain.ProductFilter) ([]domain.Product, error) {
	q := s.productQuery(ctx, f)
	markup := f.Markup
	if markup <= 0 {
		markup = 1.5
	}
	switch strings.ToLower(strings.TrimSpace(f.Sort)) {
	case "price_asc":
		q = q.Order(fmt.Sprintf("CASE WHEN compare_at_price > 0 THEN compare_at_price ELSE price * %.4f END ASC", markup))
	case "price_desc":
		q = q.Order(fmt.Sprintf("CASE WHEN compare_at_price > 0 THEN compare_at_price ELSE price * %.4f END DESC", markup))
	case "newest":
		q = q.Order("updated_at DESC")
	case "featured":
		q = q.Order("favorite DESC, name ASC")
	default:
		q = q.Order("favorite DESC, category_name ASC, name ASC")
	}
	q = q.Limit(clamp(f.Limit, 50, 500)).Offset(max(0, f.Offset))
	var rows []productModel
	if err := q.Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.Product, 0, len(rows))
	for _, row := range rows {
		out = append(out, productFromModel(row))
	}
	return out, nil
}

func (s *GormStore) GetProduct(ctx context.Context, id string) (*domain.Product, error) {
	var row productModel
	err := s.db.WithContext(ctx).Where("id = ? OR sku = ?", id, id).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	p := productFromModel(row)
	return &p, nil
}

func productToModel(p domain.Product) productModel {
	updated := p.UpdatedAt
	if updated.IsZero() {
		updated = time.Now()
	}
	return productModel{
		ID: p.ID, SKU: p.SKU, Name: p.Name, Description: p.Description,
		Price: p.Price, CompareAtPrice: p.CompareAtPrice, Currency: firstNonEmpty(p.Currency, "CLP"),
		Stock: p.Stock, ImagesJSON: mustJSON(p.Images), VideosJSON: mustJSON(p.Videos), VariantsJSON: mustJSON(p.Variants),
		CategoryID: p.CategoryID, CategoryName: p.CategoryName, Active: p.Active || p.ID != "",
		Favorite: p.Favorite, UpdatedAt: updated,
	}
}

func productFromModel(m productModel) domain.Product {
	var images []string
	var videos []string
	var variants []domain.Variant
	_ = json.Unmarshal([]byte(m.ImagesJSON), &images)
	_ = json.Unmarshal([]byte(m.VideosJSON), &videos)
	_ = json.Unmarshal([]byte(m.VariantsJSON), &variants)
	return domain.Product{
		ID: m.ID, SKU: m.SKU, Name: m.Name, Description: m.Description,
		Price: m.Price, CompareAtPrice: m.CompareAtPrice, Currency: m.Currency, Stock: m.Stock,
		Images: images, Videos: videos, CategoryID: m.CategoryID, CategoryName: m.CategoryName,
		Variants: variants, Active: m.Active, Favorite: m.Favorite, UpdatedAt: m.UpdatedAt,
	}
}

// ── Datos de referencia ───────────────────────────────────────────────────

func (s *GormStore) UpsertCategories(ctx context.Context, categories []domain.Category) error {
	if len(categories) == 0 {
		return nil
	}
	rows := make([]categoryModel, 0, len(categories))
	for _, c := range categories {
		rows = append(rows, categoryModel{ID: c.ID, Name: c.Name})
	}
	return s.db.WithContext(ctx).Clauses(clause.OnConflict{UpdateAll: true}).CreateInBatches(rows, 200).Error
}

func (s *GormStore) ListCategories(ctx context.Context) ([]domain.Category, error) {
	var rows []categoryModel
	if err := s.db.WithContext(ctx).Order("name ASC").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.Category, 0, len(rows))
	for _, r := range rows {
		out = append(out, domain.Category{ID: r.ID, Name: r.Name})
	}
	return out, nil
}

func (s *GormStore) UpsertCities(ctx context.Context, cities []domain.City) error {
	if len(cities) == 0 {
		return nil
	}
	rows := make([]cityModel, 0, len(cities))
	for _, c := range cities {
		rows = append(rows, cityModel{ID: c.ID, Name: c.Name, Department: c.Department, DepartmentID: c.DepartmentID, Code: c.Code})
	}
	return s.db.WithContext(ctx).Clauses(clause.OnConflict{UpdateAll: true}).CreateInBatches(rows, 200).Error
}

func (s *GormStore) ListCities(ctx context.Context) ([]domain.City, error) {
	var rows []cityModel
	if err := s.db.WithContext(ctx).Order("name ASC").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.City, 0, len(rows))
	for _, r := range rows {
		out = append(out, domain.City{ID: r.ID, Name: r.Name, Department: r.Department, DepartmentID: r.DepartmentID, Code: r.Code})
	}
	return out, nil
}

func (s *GormStore) UpsertCarriers(ctx context.Context, carriers []domain.Carrier) error {
	if len(carriers) == 0 {
		return nil
	}
	rows := make([]carrierModel, 0, len(carriers))
	for _, c := range carriers {
		rows = append(rows, carrierModel{ID: c.ID, Name: c.Name, Code: c.Code})
	}
	return s.db.WithContext(ctx).Clauses(clause.OnConflict{UpdateAll: true}).CreateInBatches(rows, 200).Error
}

func (s *GormStore) ListCarriers(ctx context.Context) ([]domain.Carrier, error) {
	var rows []carrierModel
	if err := s.db.WithContext(ctx).Order("name ASC").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.Carrier, 0, len(rows))
	for _, r := range rows {
		out = append(out, domain.Carrier{ID: r.ID, Name: r.Name, Code: r.Code})
	}
	return out, nil
}

// ── Pedidos ───────────────────────────────────────────────────────────────

func (s *GormStore) CreateOrder(ctx context.Context, order *domain.Order) error {
	return s.db.WithContext(ctx).Create(orderToModel(order)).Error
}

func (s *GormStore) GetOrder(ctx context.Context, id string) (*domain.Order, error) {
	return s.firstOrder(ctx, "id = ?", id)
}

func (s *GormStore) GetOrderByDropiID(ctx context.Context, id string) (*domain.Order, error) {
	return s.firstOrder(ctx, "dropi_order_id = ?", id)
}

func (s *GormStore) GetOrderByShopID(ctx context.Context, id string) (*domain.Order, error) {
	return s.firstOrder(ctx, "shop_order_id = ?", id)
}

func (s *GormStore) GetOrderByGuide(ctx context.Context, guide string) (*domain.Order, error) {
	return s.firstOrder(ctx, "guide = ?", guide)
}

func (s *GormStore) GetOrderByIdempotency(ctx context.Context, key string) (*domain.Order, error) {
	if key == "" {
		return nil, nil
	}
	return s.firstOrder(ctx, "idempotency_key = ?", key)
}

func (s *GormStore) firstOrder(ctx context.Context, query string, args ...any) (*domain.Order, error) {
	var row orderModel
	err := s.db.WithContext(ctx).Where(query, args...).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	o := orderFromModel(row)
	return &o, nil
}

func (s *GormStore) ListOrders(ctx context.Context, f domain.OrderFilter) ([]domain.Order, error) {
	q := s.db.WithContext(ctx).Model(&orderModel{})
	if f.CustomerID != "" {
		q = q.Where("customer_id = ?", f.CustomerID)
	}
	if f.Status != "" {
		q = q.Where("status = ?", strings.ToUpper(f.Status))
	}
	if strings.TrimSpace(f.Query) != "" {
		like := "%" + strings.TrimSpace(f.Query) + "%"
		q = q.Where("id LIKE ? OR dropi_order_id LIKE ? OR shop_order_id LIKE ? OR customer_json LIKE ?", like, like, like, like)
	}
	q = q.Order("created_at DESC").Limit(clamp(f.Limit, 50, 500)).Offset(max(0, f.Offset))
	var rows []orderModel
	if err := q.Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.Order, 0, len(rows))
	for _, r := range rows {
		out = append(out, orderFromModel(r))
	}
	return out, nil
}

func (s *GormStore) UpdateOrderStatus(ctx context.Context, dropiID, status, guide, tracking string) (bool, error) {
	updates := map[string]any{"status": strings.ToUpper(status), "updated_at": time.Now()}
	if guide != "" {
		updates["guide"] = guide
	}
	if tracking != "" {
		updates["tracking_url"] = tracking
	}
	res := s.db.WithContext(ctx).Model(&orderModel{}).Where("dropi_order_id = ?", dropiID).Updates(updates)
	if res.Error != nil {
		return false, res.Error
	}
	return res.RowsAffected > 0, nil
}

func (s *GormStore) UpdateOrderCosts(ctx context.Context, id string, costs domain.OrderCosts) error {
	return s.db.WithContext(ctx).Model(&orderModel{}).Where("id = ?", id).Update("costs_json", mustJSON(costs)).Error
}

func (s *GormStore) UpdateOrderPayment(ctx context.Context, id, paymentStatus, paymentID, paymentURL, dropiID, status, guide, tracking string) error {
	updates := map[string]any{"updated_at": time.Now()}
	if paymentStatus != "" {
		updates["payment_status"] = strings.ToUpper(paymentStatus)
	}
	if paymentID != "" {
		updates["payment_id"] = paymentID
	}
	if paymentURL != "" {
		updates["payment_url"] = paymentURL
	}
	if dropiID != "" {
		updates["dropi_order_id"] = dropiID
	}
	if status != "" {
		updates["status"] = strings.ToUpper(status)
	}
	if guide != "" {
		updates["guide"] = guide
	}
	if tracking != "" {
		updates["tracking_url"] = tracking
	}
	return s.db.WithContext(ctx).Model(&orderModel{}).Where("id = ?", id).Updates(updates).Error
}

func (s *GormStore) MarkOrderReminderSent(ctx context.Context, id string) error {
	return s.db.WithContext(ctx).Model(&orderModel{}).Where("id = ?", id).Update("reminder_sent", true).Error
}

// ApplyAutopilotCatalogRules aplica reglas automáticas tras sincronizar con Dropi:
// 1) Oculta productos con stock 0 y reactiva cuando vuelve el stock (si no fueron ocultados manualmente).
// 2) Protege el margen mínimo: si el proveedor subió el costo, recalcula el precio a $X.990 CLP.
func (s *GormStore) ApplyAutopilotCatalogRules(ctx context.Context, autoHideOOS, autoProtectMargin bool, minMarginPct, defaultMarkup, commissionRate float64) (hidden, restored, repriced int, err error) {
	var rows []productModel
	if err = s.db.WithContext(ctx).Find(&rows).Error; err != nil {
		return 0, 0, 0, err
	}
	for _, r := range rows {
		updates := map[string]any{}
		if autoHideOOS {
			if r.Stock <= 0 && r.Active {
				updates["active"] = false
				hidden++
			} else if r.Stock > 0 && !r.Active && !r.CustomEdited {
				updates["active"] = true
				restored++
			}
		}
		if autoProtectMargin && r.Price > 0 && minMarginPct > 0 && minMarginPct < 85 {
			sale := r.CompareAtPrice
			if sale <= 0 {
				sale = r.Price * defaultMarkup
			}
			netMarginPct := 0.0
			if sale > 0 {
				netMarginPct = (sale - r.Price - sale*commissionRate) / sale * 100
			}
			if netMarginPct < minMarginPct {
				// Calcula precio mínimo que garantiza minMarginPct después de comisión, redondeado a $X.990 CLP.
				denom := 1 - commissionRate - minMarginPct/100
				if denom > 0.05 {
					target := r.Price / denom
					if mPrice := r.Price * defaultMarkup; mPrice > target {
						target = mPrice
					}
					psych := roundTo990(target)
					if psych > r.CompareAtPrice {
						updates["compare_at_price"] = psych
						repriced++
					}
				}
			}
		}
		if len(updates) > 0 {
			updates["updated_at"] = time.Now()
			if err = s.db.WithContext(ctx).Model(&productModel{}).Where("id = ?", r.ID).Updates(updates).Error; err != nil {
				return hidden, restored, repriced, err
			}
		}
	}
	return hidden, restored, repriced, nil
}

func roundTo990(v float64) float64 {
	if v <= 990 {
		return 990
	}
	thousands := float64(int(v/1000))
	candidate := thousands*1000 + 990
	if candidate < v {
		candidate += 1000
	}
	return candidate
}

func strPtr(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func strVal(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

func orderToModel(o *domain.Order) *orderModel {
	created := o.CreatedAt
	if created.IsZero() {
		created = time.Now()
	}
	updated := o.UpdatedAt
	if updated.IsZero() {
		updated = created
	}
	return &orderModel{
		ID: o.ID, CustomerID: o.CustomerID, DropiOrderID: strPtr(o.DropiOrderID), ShopOrderID: o.ShopOrderID,
		Status: firstNonEmpty(o.Status, "PENDIENTE"), CustomerJSON: mustJSON(o.Customer),
		ItemsJSON: mustJSON(o.Items), Total: o.Total, CostsJSON: mustJSON(o.Costs),
		Guide: o.Guide, TrackingURL: o.TrackingURL, CarrierID: o.CarrierID, CarrierName: o.CarrierName, CollectionType: o.CollectionType,
		PaymentMethod: firstNonEmpty(o.PaymentMethod, "COD"), PaymentStatus: firstNonEmpty(o.PaymentStatus, "NOT_REQUIRED"),
		PaymentID: o.PaymentID, PaymentURL: o.PaymentURL, ReminderSent: o.ReminderSent,
		IdempotencyKey: strPtr(o.IdempotencyKey), CreatedAt: created, UpdatedAt: updated,
	}
}

func orderFromModel(m orderModel) domain.Order {
	var customer domain.Customer
	var items []domain.OrderItem
	var costs domain.OrderCosts
	_ = json.Unmarshal([]byte(m.CustomerJSON), &customer)
	_ = json.Unmarshal([]byte(m.ItemsJSON), &items)
	_ = json.Unmarshal([]byte(m.CostsJSON), &costs)
	return domain.Order{
		ID: m.ID, CustomerID: m.CustomerID, DropiOrderID: strVal(m.DropiOrderID), ShopOrderID: m.ShopOrderID, Status: m.Status,
		Customer: customer, Items: items, Total: m.Total, Costs: costs, Guide: m.Guide,
		TrackingURL: m.TrackingURL, CarrierID: m.CarrierID, CarrierName: m.CarrierName, CollectionType: m.CollectionType,
		PaymentMethod: firstNonEmpty(m.PaymentMethod, "COD"), PaymentStatus: firstNonEmpty(m.PaymentStatus, "NOT_REQUIRED"),
		PaymentID: m.PaymentID, PaymentURL: m.PaymentURL, ReminderSent: m.ReminderSent,
		IdempotencyKey: strVal(m.IdempotencyKey), CreatedAt: m.CreatedAt, UpdatedAt: m.UpdatedAt,
	}
}

// ── Webhooks y sincronización ─────────────────────────────────────────────

func (s *GormStore) SaveWebhookEvent(ctx context.Context, event *domain.WebhookEvent) (bool, error) {
	row := webhookEventModel{
		ID: event.ID, DropiOrderID: event.DropiOrderID, Status: event.Status,
		PayloadJSON: string(event.Raw), ReceivedAt: event.ReceivedAt,
	}
	res := s.db.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).Create(&row)
	if res.Error != nil {
		return false, res.Error
	}
	return res.RowsAffected > 0, nil
}

func (s *GormStore) ListWebhookEvents(ctx context.Context, limit int) ([]domain.WebhookEvent, error) {
	var rows []webhookEventModel
	if err := s.db.WithContext(ctx).Order("received_at DESC").Limit(clamp(limit, 50, 500)).Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.WebhookEvent, 0, len(rows))
	for _, r := range rows {
		out = append(out, domain.WebhookEvent{
			ID: r.ID, DropiOrderID: r.DropiOrderID, Status: r.Status,
			Raw: []byte(r.PayloadJSON), ReceivedAt: r.ReceivedAt,
		})
	}
	return out, nil
}

func (s *GormStore) LastSync(ctx context.Context, name string) (time.Time, error) {
	var row syncStateModel
	err := s.db.WithContext(ctx).Where("name = ?", name).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return time.Time{}, nil
	}
	return row.LastRun, err
}

func (s *GormStore) SetSync(ctx context.Context, name string, at time.Time) error {
	return s.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "name"}},
		DoUpdates: clause.AssignmentColumns([]string{"last_run"}),
	}).Create(&syncStateModel{Name: name, LastRun: at}).Error
}

func (s *GormStore) GetSetting(ctx context.Context, key string) (string, error) {
	var row settingModel
	err := s.db.WithContext(ctx).Where("setting_key = ?", key).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return "", nil
	}
	return row.Value, err
}

func (s *GormStore) SetSetting(ctx context.Context, key, value string) error {
	return s.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "setting_key"}},
		DoUpdates: clause.AssignmentColumns([]string{"value", "updated_at"}),
	}).Create(&settingModel{Key: key, Value: value, UpdatedAt: time.Now()}).Error
}

func (s *GormStore) ForEachOrder(ctx context.Context, fn func(domain.Order) error) error {
	var batch []orderModel
	return s.db.WithContext(ctx).Order("created_at ASC").FindInBatches(&batch, 500, func(_ *gorm.DB, _ int) error {
		for _, r := range batch {
			if err := fn(orderFromModel(r)); err != nil {
				return err
			}
		}
		return nil
	}).Error
}

func (s *GormStore) DeleteOrder(ctx context.Context, id string) error {
	return s.db.WithContext(ctx).Where("id = ?", id).Delete(&orderModel{}).Error
}

func (s *GormStore) ClearTestData(ctx context.Context) (int64, int64, error) {
	oRes := s.db.WithContext(ctx).Session(&gorm.Session{AllowGlobalUpdate: true}).Delete(&orderModel{})
	if oRes.Error != nil {
		return 0, 0, oRes.Error
	}
	wRes := s.db.WithContext(ctx).Session(&gorm.Session{AllowGlobalUpdate: true}).Delete(&webhookEventModel{})
	if wRes.Error != nil {
		return oRes.RowsAffected, 0, wRes.Error
	}
	return oRes.RowsAffected, wRes.RowsAffected, nil
}

// ── Paquetes / Combos ─────────────────────────────────────────────────────

func (s *GormStore) ListBundles(ctx context.Context, includeInactive bool) ([]domain.Bundle, error) {
	q := s.db.WithContext(ctx).Model(&bundleModel{})
	if !includeInactive {
		q = q.Where("active = ?", true)
	}
	var rows []bundleModel
	if err := q.Order("created_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.Bundle, 0, len(rows))
	for _, r := range rows {
		out = append(out, bundleFromModel(r))
	}
	return out, nil
}

func (s *GormStore) GetBundle(ctx context.Context, id string) (*domain.Bundle, error) {
	var row bundleModel
	err := s.db.WithContext(ctx).Where("id = ?", id).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	b := bundleFromModel(row)
	return &b, nil
}

func (s *GormStore) SaveBundle(ctx context.Context, b *domain.Bundle) error {
	now := time.Now()
	if b.CreatedAt.IsZero() {
		b.CreatedAt = now
	}
	b.UpdatedAt = now
	m := bundleModel{
		ID: b.ID, Name: b.Name, Description: b.Description,
		Price: b.Price, CompareAtPrice: b.CompareAtPrice, Image: b.Image,
		ItemsJSON: mustJSON(b.Items), Active: b.Active, CreatedAt: b.CreatedAt, UpdatedAt: b.UpdatedAt,
	}
	return s.db.WithContext(ctx).Clauses(clause.OnConflict{UpdateAll: true}).Create(&m).Error
}

func (s *GormStore) DeleteBundle(ctx context.Context, id string) error {
	return s.db.WithContext(ctx).Where("id = ?", id).Delete(&bundleModel{}).Error
}

func bundleFromModel(m bundleModel) domain.Bundle {
	var items []domain.BundleItem
	_ = json.Unmarshal([]byte(m.ItemsJSON), &items)
	return domain.Bundle{
		ID: m.ID, Name: m.Name, Description: m.Description, Price: m.Price,
		CompareAtPrice: m.CompareAtPrice, Image: m.Image, Items: items,
		Active: m.Active, CreatedAt: m.CreatedAt, UpdatedAt: m.UpdatedAt,
	}
}

// ── Cupones ───────────────────────────────────────────────────────────────

func (s *GormStore) ListCoupons(ctx context.Context) ([]domain.Coupon, error) {
	var rows []couponModel
	if err := s.db.WithContext(ctx).Order("created_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.Coupon, 0, len(rows))
	for _, r := range rows {
		out = append(out, domain.Coupon{
			Code: r.Code, DiscountPct: r.DiscountPct, MaxUses: r.MaxUses,
			UsedCount: r.UsedCount, ExpiresAt: r.ExpiresAt, Active: r.Active, CreatedAt: r.CreatedAt,
		})
	}
	return out, nil
}

func (s *GormStore) GetCoupon(ctx context.Context, code string) (*domain.Coupon, error) {
	var r couponModel
	err := s.db.WithContext(ctx).Where("code = ?", strings.ToUpper(strings.TrimSpace(code))).First(&r).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &domain.Coupon{
		Code: r.Code, DiscountPct: r.DiscountPct, MaxUses: r.MaxUses,
		UsedCount: r.UsedCount, ExpiresAt: r.ExpiresAt, Active: r.Active, CreatedAt: r.CreatedAt,
	}, nil
}

func (s *GormStore) SaveCoupon(ctx context.Context, c *domain.Coupon) error {
	if c.CreatedAt.IsZero() {
		c.CreatedAt = time.Now()
	}
	m := couponModel{
		Code: strings.ToUpper(strings.TrimSpace(c.Code)), DiscountPct: c.DiscountPct,
		MaxUses: c.MaxUses, UsedCount: c.UsedCount, ExpiresAt: c.ExpiresAt, Active: c.Active, CreatedAt: c.CreatedAt,
	}
	return s.db.WithContext(ctx).Clauses(clause.OnConflict{UpdateAll: true}).Create(&m).Error
}

func (s *GormStore) IncrementCouponUse(ctx context.Context, code string) error {
	return s.db.WithContext(ctx).Model(&couponModel{}).
		Where("code = ?", strings.ToUpper(strings.TrimSpace(code))).
		UpdateColumn("used_count", gorm.Expr("used_count + 1")).Error
}

func (s *GormStore) DeleteCoupon(ctx context.Context, code string) error {
	return s.db.WithContext(ctx).Where("code = ?", strings.ToUpper(strings.TrimSpace(code))).Delete(&couponModel{}).Error
}

func (s *GormStore) BulkUpdateProducts(ctx context.Context, ids []string, action string, defaultMarkup float64) (int64, error) {
	if len(ids) == 0 {
		return 0, nil
	}
	switch strings.ToLower(strings.TrimSpace(action)) {
	case "publish":
		res := s.db.WithContext(ctx).Model(&productModel{}).Where("id IN ?", ids).Updates(map[string]any{"active": true, "custom_edited": true, "updated_at": time.Now()})
		return res.RowsAffected, res.Error
	case "hide":
		res := s.db.WithContext(ctx).Model(&productModel{}).Where("id IN ?", ids).Updates(map[string]any{"active": false, "custom_edited": true, "updated_at": time.Now()})
		return res.RowsAffected, res.Error
	case "round990":
		var rows []productModel
		if err := s.db.WithContext(ctx).Where("id IN ?", ids).Find(&rows).Error; err != nil {
			return 0, err
		}
		var n int64
		for _, r := range rows {
			sale := r.CompareAtPrice
			if sale <= 0 {
				sale = r.Price * defaultMarkup
			}
			rounded := roundTo990(sale)
			if err := s.db.WithContext(ctx).Model(&productModel{}).Where("id = ?", r.ID).
				Updates(map[string]any{"compare_at_price": rounded, "custom_edited": true, "updated_at": time.Now()}).Error; err != nil {
				return n, err
			}
			n++
		}
		return n, nil
	default:
		return 0, fmt.Errorf("acción masiva %q no soportada", action)
	}
}

func (s *GormStore) ListReviews(ctx context.Context, productID string) ([]domain.Review, error) {
	var rows []reviewModel
	if err := s.db.WithContext(ctx).Where("product_id = ?", productID).Order("created_at DESC").Limit(50).Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.Review, 0, len(rows))
	for _, r := range rows {
		out = append(out, domain.Review{
			ID: r.ID, ProductID: r.ProductID, AuthorName: r.AuthorName,
			Rating: r.Rating, Comment: r.Comment, Verified: r.Verified, CreatedAt: r.CreatedAt,
		})
	}
	return out, nil
}

func (s *GormStore) CreateReview(ctx context.Context, r *domain.Review) error {
	if r.CreatedAt.IsZero() {
		r.CreatedAt = time.Now()
	}
	m := reviewModel{
		ID: r.ID, ProductID: r.ProductID, OrderID: r.OrderID,
		AuthorName: r.AuthorName, Rating: r.Rating, Comment: r.Comment, Verified: r.Verified, CreatedAt: r.CreatedAt,
	}
	return s.db.WithContext(ctx).Create(&m).Error
}

func (s *GormStore) HasReviewForOrder(ctx context.Context, orderID, productID string) (bool, error) {
	var count int64
	if err := s.db.WithContext(ctx).Model(&reviewModel{}).Where("order_id = ? AND product_id = ?", orderID, productID).Count(&count).Error; err != nil {
		return false, err
	}
	return count > 0, nil
}

func mustJSON(v any) string {
	b, err := json.Marshal(v)
	if err != nil {
		return "null"
	}
	return string(b)
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}

func clamp(value, min, max int) int {
	if value < min {
		return min
	}
	if value > max {
		return max
	}
	return value
}

// --- Cuentas de clientes -------------------------------------------------

func customerFromModel(m customerModel) domain.CustomerAccount {
	return domain.CustomerAccount{
		ID: m.ID, Name: m.Name, Email: m.Email, Phone: m.Phone, CreatedAt: m.CreatedAt,
	}
}

func (s *GormStore) CreateCustomer(ctx context.Context, account *domain.CustomerAccount, passwordHash string) error {
	created := account.CreatedAt
	if created.IsZero() {
		created = time.Now()
	}
	row := customerModel{
		ID: account.ID, Name: strings.TrimSpace(account.Name),
		Email: strings.ToLower(strings.TrimSpace(account.Email)), Phone: strings.TrimSpace(account.Phone),
		PasswordHash: passwordHash, CreatedAt: created, UpdatedAt: created,
	}
	if err := s.db.WithContext(ctx).Create(&row).Error; err != nil {
		return err
	}
	account.Email = row.Email
	account.CreatedAt = created
	return nil
}

func (s *GormStore) GetCustomer(ctx context.Context, id string) (*domain.CustomerAccount, error) {
	if id == "" {
		return nil, nil
	}
	var row customerModel
	err := s.db.WithContext(ctx).Where("id = ?", id).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	account := customerFromModel(row)
	return &account, nil
}

func (s *GormStore) GetCustomerByEmail(ctx context.Context, email string) (*domain.CustomerAccount, string, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" {
		return nil, "", nil
	}
	var row customerModel
	err := s.db.WithContext(ctx).Where("email = ?", email).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, "", nil
	}
	if err != nil {
		return nil, "", err
	}
	account := customerFromModel(row)
	return &account, row.PasswordHash, nil
}

func (s *GormStore) CreateCustomerSession(ctx context.Context, session *domain.CustomerSession) error {
	row := customerSessionModel{
		TokenHash: session.TokenHash, CustomerID: session.CustomerID,
		ExpiresAt: session.ExpiresAt, CreatedAt: session.CreatedAt,
	}
	return s.db.WithContext(ctx).Create(&row).Error
}

func (s *GormStore) GetCustomerBySession(ctx context.Context, tokenHash string) (*domain.CustomerAccount, error) {
	var session customerSessionModel
	err := s.db.WithContext(ctx).
		Where("token_hash = ? AND expires_at > ?", tokenHash, time.Now()).
		First(&session).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return s.GetCustomer(ctx, session.CustomerID)
}

func (s *GormStore) DeleteCustomerSession(ctx context.Context, tokenHash string) error {
	if tokenHash == "" {
		return nil
	}
	return s.db.WithContext(ctx).Where("token_hash = ?", tokenHash).Delete(&customerSessionModel{}).Error
}

func (s *GormStore) DeleteExpiredCustomerSessions(ctx context.Context) error {
	return s.db.WithContext(ctx).Where("expires_at <= ?", time.Now()).Delete(&customerSessionModel{}).Error
}

func (s *GormStore) ListCustomerFavorites(ctx context.Context, customerID string) ([]string, error) {
	if customerID == "" {
		return []string{}, nil
	}
	var rows []customerFavoriteModel
	if err := s.db.WithContext(ctx).
		Where("customer_id = ?", customerID).
		Order("created_at DESC").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]string, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.ProductID)
	}
	return out, nil
}

func (s *GormStore) ReplaceCustomerFavorites(ctx context.Context, customerID string, productIDs []string) error {
	if customerID == "" {
		return nil
	}
	seen := make(map[string]struct{}, len(productIDs))
	rows := make([]customerFavoriteModel, 0, len(productIDs))
	now := time.Now()
	for _, id := range productIDs {
		id = strings.TrimSpace(id)
		if id == "" {
			continue
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		rows = append(rows, customerFavoriteModel{CustomerID: customerID, ProductID: id, CreatedAt: now})
	}
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("customer_id = ?", customerID).Delete(&customerFavoriteModel{}).Error; err != nil {
			return err
		}
		if len(rows) == 0 {
			return nil
		}
		return tx.Create(&rows).Error
	})
}
