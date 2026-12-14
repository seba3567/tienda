package store

import "time"

type productModel struct {
	ID             string    `gorm:"primaryKey;size:64"`
	SKU            string    `gorm:"size:64;index"`
	Name           string    `gorm:"size:255;index"`
	Description    string    `gorm:"type:text"`
	Price          float64   `gorm:"type:decimal(14,2)"`
	CompareAtPrice float64   `gorm:"type:decimal(14,2)"`
	Currency       string    `gorm:"size:10"`
	Stock          int       `gorm:"default:0"`
	ImagesJSON     string    `gorm:"type:text;column:images_json"`
	VideosJSON     string    `gorm:"type:text;column:videos_json"`
	VariantsJSON   string    `gorm:"type:text;column:variants_json"`
	CategoryID     string    `gorm:"size:64;index"`
	CategoryName   string    `gorm:"size:128"`
	Active         bool      `gorm:"not null"`
	Favorite       bool      `gorm:"default:false"`
	CustomEdited   bool      `gorm:"default:false;column:custom_edited"`
	UpdatedAt      time.Time `gorm:"index"`
}

func (productModel) TableName() string { return "products" }

type categoryModel struct {
	ID   string `gorm:"primaryKey;size:64"`
	Name string `gorm:"size:128"`
}

func (categoryModel) TableName() string { return "categories" }

type cityModel struct {
	ID           string `gorm:"primaryKey;size:64"`
	Name         string `gorm:"size:128;index"`
	Department   string `gorm:"size:128"`
	DepartmentID string `gorm:"size:64;index"`
	Code         string `gorm:"size:32"`
}

func (cityModel) TableName() string { return "cities" }

type carrierModel struct {
	ID   string `gorm:"primaryKey;size:64"`
	Name string `gorm:"size:128"`
	Code string `gorm:"size:64"`
}

func (carrierModel) TableName() string { return "carriers" }

type orderModel struct {
	ID             string    `gorm:"primaryKey;size:64"`
	CustomerID     string    `gorm:"size:64;index;column:customer_id"`
	DropiOrderID   *string   `gorm:"uniqueIndex;size:64"`
	ShopOrderID    string    `gorm:"index;size:64"`
	Status         string    `gorm:"size:40;index"`
	CustomerJSON   string    `gorm:"type:text;column:customer_json"`
	ItemsJSON      string    `gorm:"type:text;column:items_json"`
	Total          float64   `gorm:"type:decimal(14,2)"`
	CostsJSON      string    `gorm:"type:text;column:costs_json"`
	Guide          string    `gorm:"size:80;index"`
	TrackingURL    string    `gorm:"type:text;column:tracking_url"`
	CarrierID      string    `gorm:"size:64;column:carrier_id"`
	CarrierName    string    `gorm:"size:128;column:carrier_name"`
	CollectionType string    `gorm:"size:40"`
	PaymentMethod  string    `gorm:"size:32;column:payment_method"`
	PaymentStatus  string    `gorm:"size:32;column:payment_status"`
	PaymentID      string    `gorm:"size:128;column:payment_id"`
	PaymentURL     string    `gorm:"type:text;column:payment_url"`
	ReminderSent   bool      `gorm:"default:false;column:reminder_sent"`
	IdempotencyKey *string   `gorm:"uniqueIndex;size:128"`
	CreatedAt      time.Time `gorm:"index"`
	UpdatedAt      time.Time `gorm:"index"`
}

func (orderModel) TableName() string { return "orders" }

type webhookEventModel struct {
	ID           string    `gorm:"primaryKey;size:64"`
	DropiOrderID string    `gorm:"size:64;index"`
	Status       string    `gorm:"size:40"`
	PayloadJSON  string    `gorm:"type:text;column:payload_json"`
	ReceivedAt   time.Time `gorm:"index"`
}

func (webhookEventModel) TableName() string { return "webhook_events" }

type syncStateModel struct {
	Name    string    `gorm:"primaryKey;size:64"`
	LastRun time.Time `gorm:"column:last_run"`
}

func (syncStateModel) TableName() string { return "sync_state" }

type settingModel struct {
	Key       string    `gorm:"primaryKey;size:64;column:setting_key"`
	Value     string    `gorm:"type:text"`
	UpdatedAt time.Time `gorm:"column:updated_at"`
}

func (settingModel) TableName() string { return "settings" }

type bundleModel struct {
	ID             string    `gorm:"primaryKey;size:64"`
	Name           string    `gorm:"size:255"`
	Description    string    `gorm:"type:text"`
	Price          float64   `gorm:"type:decimal(14,2)"`
	CompareAtPrice float64   `gorm:"type:decimal(14,2)"`
	Image          string    `gorm:"type:text"`
	ItemsJSON      string    `gorm:"type:text;column:items_json"`
	Active         bool      `gorm:"not null"`
	CreatedAt      time.Time `gorm:"index"`
	UpdatedAt      time.Time
}

func (bundleModel) TableName() string { return "bundles" }

type couponModel struct {
	Code        string    `gorm:"primaryKey;size:40"`
	DiscountPct float64   `gorm:"type:decimal(5,2)"`
	MaxUses     int       `gorm:"default:0"`
	UsedCount   int       `gorm:"default:0"`
	ExpiresAt   string    `gorm:"size:32"`
	Active      bool      `gorm:"not null"`
	CreatedAt   time.Time `gorm:"index"`
}

func (couponModel) TableName() string { return "coupons" }

type reviewModel struct {
	ID         string    `gorm:"primaryKey;size:64"`
	ProductID  string    `gorm:"size:64;index"`
	OrderID    string    `gorm:"size:64;index"`
	AuthorName string    `gorm:"size:128"`
	Rating     int       `gorm:"not null"`
	Comment    string    `gorm:"type:text"`
	Verified   bool      `gorm:"default:true"`
	CreatedAt  time.Time `gorm:"index"`
}

func (reviewModel) TableName() string { return "reviews" }

type customerModel struct {
	ID           string    `gorm:"primaryKey;size:64"`
	Name         string    `gorm:"size:160"`
	Email        string    `gorm:"uniqueIndex;size:255"`
	Phone        string    `gorm:"size:40"`
	PasswordHash string    `gorm:"size:255;column:password_hash"`
	CreatedAt    time.Time `gorm:"index"`
	UpdatedAt    time.Time
}

func (customerModel) TableName() string { return "customers" }

type customerSessionModel struct {
	TokenHash  string    `gorm:"primaryKey;size:64;column:token_hash"`
	CustomerID string    `gorm:"size:64;index;column:customer_id"`
	ExpiresAt  time.Time `gorm:"index;column:expires_at"`
	CreatedAt  time.Time `gorm:"column:created_at"`
}

func (customerSessionModel) TableName() string { return "customer_sessions" }

type customerFavoriteModel struct {
	CustomerID string    `gorm:"primaryKey;size:64;column:customer_id"`
	ProductID  string    `gorm:"primaryKey;size:64;column:product_id"`
	CreatedAt  time.Time `gorm:"column:created_at"`
}

func (customerFavoriteModel) TableName() string { return "customer_favorites" }
