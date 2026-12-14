// Package config centraliza toda la configuración del servicio.
// Los secretos nunca se exponen al frontend: solo se leen desde el entorno.
package config

import (
	"fmt"
	"log/slog"
	"math"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

// DropiPaths contiene las rutas relativas de la API de Dropi.
// Se hacen configurables porque Dropi las entrega por cuenta en su panel.
type DropiPaths struct {
	Products     string
	Product      string // formato con %s para el id
	Categories   string
	Departments  string
	Cities       string
	Carriers     string
	Quote        string
	Orders       string
	OrderCreate  string
	Order        string // %s
	OrderByGuide string // %s
	Label        string // %s
	Wallet       string
	Recommended  string
	Favorites    string
}

// Config es la configuración completa del proceso.
type Config struct {
	Env              string
	AppHost          string
	Port             string
	PublicBaseURL    string
	LogLevel         slog.Level
	DBDSN            string
	DBDriver         string // "mysql" o "sqlite" (sqlite solo para tests)
	AdminKeys        map[string]struct{}
	AllowedOrigins   []string
	WebhookSecret    string
	DropiBaseURL     string
	DropiKey         string
	DropiOrigin      string
	DropiHTTPTimeout time.Duration
	DropiMaxRetries  int
	Paths            DropiPaths
	CatalogInterval  time.Duration
	RefInterval      time.Duration
	OrderInterval    time.Duration
	PageSize         int
	CommissionRate   float64
	DefaultMarkup    float64
	Store            StoreInfo
	Campaign         Campaign
	StoreBaseURL     string
	EnableCOD        bool
	FreeShippingMin  float64
	MPAccessToken    string
	MPWebhookSecret  string
	SMTPHost             string
	SMTPPort             string
	SMTPUser             string
	SMTPPass             string
	SMTPFrom             string
	MediaCacheDir        string
	AutoHideOutOfStock   bool
	AutoProtectMargin    bool
	MinMarginPct         float64
	AutoRecoverCarts     bool
	WalletAlertThreshold float64
	TelegramBotToken     string
	TelegramChatID       string
	AlertWebhookURL      string
	DemoMode             bool
}

// StoreInfo es la información pública de la tienda que consume la landing.
type StoreInfo struct {
	Name     string `json:"name"`
	Tagline  string `json:"tagline"`
	WhatsApp string `json:"whatsapp"`
	CityID   string `json:"cityId"`
}

// Load lee .env (si existe) y las variables de entorno.
func Load() Config {
	_ = godotenv.Load() // en producción las variables las inyecta el plataform

	c := Config{
		Env:              env("APP_ENV", "dev"),
		AppHost:          env("APP_HOST", ""),
		Port:             env("APP_PORT", "8080"),
		PublicBaseURL:    env("PUBLIC_BASE_URL", "http://localhost:8080"),
		LogLevel:         parseLevel(env("LOG_LEVEL", "info")),
		AdminKeys:        splitSet(os.Getenv("ADMIN_API_KEYS")),
		AllowedOrigins:   splitList(env("ALLOWED_ORIGINS", "*")),
		WebhookSecret:    os.Getenv("DROPI_WEBHOOK_SECRET"),
		DropiBaseURL:     strings.TrimRight(env("DROPI_BASE_URL", "https://api.dropi.cl/integrations"), "/"),
		DropiKey:         os.Getenv("DROPI_INTEGRATION_KEY"),
		DropiOrigin:      os.Getenv("DROPI_ORIGIN"),
		DropiHTTPTimeout: envDuration("DROPI_HTTP_TIMEOUT", 20*time.Second),
		DropiMaxRetries:  envInt("DROPI_MAX_RETRIES", 3),
		CatalogInterval:  envDuration("CATALOG_SYNC_INTERVAL", 15*time.Minute),
		RefInterval:      envDuration("REFERENCE_SYNC_INTERVAL", 24*time.Hour),
		OrderInterval:    envDuration("ORDER_REFRESH_INTERVAL", 5*time.Minute),
		PageSize:         envInt("CATALOG_PAGE_SIZE", 100),
		CommissionRate:   envFloat("COMMISSION_RATE", 0.035),
		DefaultMarkup:    envFloat("DEFAULT_MARKUP", 1.5),
		Paths: DropiPaths{
			Products:     env("DROPI_PATH_PRODUCTS", "/products/index"),
			Product:      env("DROPI_PATH_PRODUCT", "/products/v2/%s"),
			Categories:   env("DROPI_PATH_CATEGORIES", "/categories"),
			Departments:  env("DROPI_PATH_DEPARTMENTS", "/department"),
			Cities:       env("DROPI_PATH_CITIES", "/cities"),
			Carriers:     env("DROPI_PATH_CARRIERS", "/shipping-companies"),
			Quote:        env("DROPI_PATH_QUOTE", "/shipping/quote"),
			Orders:       env("DROPI_PATH_ORDERS", "/orders"),
			OrderCreate:  env("DROPI_PATH_ORDER_CREATE", "/orders/myorders"),
			Order:        env("DROPI_PATH_ORDER", "/orders/%s"),
			OrderByGuide: env("DROPI_PATH_ORDER_BY_GUIDE", "/orders/guide/%s"),
			Label:        env("DROPI_PATH_LABEL", "/orders/%s/guide/pdf"),
			Wallet:       env("DROPI_PATH_WALLET", "/wallet/history"),
			Recommended:  env("DROPI_PATH_RECOMMENDED", "/products/recommended"),
			Favorites:    env("DROPI_PATH_FAVORITES", "/products/favorites"),
		},
		Store: StoreInfo{
			Name:     env("STORE_NAME", "Velkio"),
			Tagline:  env("STORE_TAGLINE", "Productos seleccionados con entrega contraentrega."),
			WhatsApp: env("STORE_WHATSAPP", "56900000000"),
			CityID:   os.Getenv("STORE_CITY_ID"),
		},
		StoreBaseURL:    env("STORE_BASE_URL", "http://localhost:3000"),
		EnableCOD:       envBool("ENABLE_COD", true),
		FreeShippingMin: envFloat("FREE_SHIPPING_MIN", 39990),
		MPAccessToken:   strings.TrimSpace(os.Getenv("MP_ACCESS_TOKEN")),
		MPWebhookSecret: strings.TrimSpace(os.Getenv("MP_WEBHOOK_SECRET")),
		SMTPHost:             strings.TrimSpace(os.Getenv("SMTP_HOST")),
		SMTPPort:             env("SMTP_PORT", "587"),
		SMTPUser:             strings.TrimSpace(os.Getenv("SMTP_USER")),
		SMTPPass:             strings.TrimSpace(os.Getenv("SMTP_PASS")),
		SMTPFrom:             strings.TrimSpace(os.Getenv("SMTP_FROM")),
		MediaCacheDir:        env("MEDIA_CACHE_DIR", "./data/media"),
		AutoHideOutOfStock:   envBool("AUTO_HIDE_OUT_OF_STOCK", true),
		AutoProtectMargin:    envBool("AUTO_PROTECT_MARGIN", true),
		MinMarginPct:         envFloat("MIN_MARGIN_PCT", 25),
		AutoRecoverCarts:     envBool("AUTO_RECOVER_CARTS", true),
		WalletAlertThreshold: envFloat("WALLET_ALERT_THRESHOLD", 50000),
		TelegramBotToken:     strings.TrimSpace(os.Getenv("TELEGRAM_BOT_TOKEN")),
		TelegramChatID:       strings.TrimSpace(os.Getenv("TELEGRAM_CHAT_ID")),
		AlertWebhookURL:      strings.TrimSpace(os.Getenv("ALERT_WEBHOOK_URL")),
	}

	c.Campaign = loadCampaign()
	c.DemoMode = envBool("DROPI_DEMO_MODE", c.DropiKey == "")
	if dsn := os.Getenv("DB_DSN"); dsn != "" {
		c.DBDSN = dsn
		if strings.HasPrefix(dsn, "file:") {
			c.DBDriver = "sqlite"
		}
	}
	if c.DBDriver == "" {
		c.DBDriver = "mysql"
		c.DBDSN = fmt.Sprintf("%s:%s@tcp(%s:%s)/%s?charset=utf8mb4&parseTime=True&loc=Local&multiStatements=true",
			env("DB_USER", "root"),
			env("DB_PASSWORD", "2001"),
			env("DB_HOST", "127.0.0.1"),
			env("DB_PORT", "3306"),
			env("DB_NAME", "dropi"),
		)
	}
	return c
}

// Campaign es una promoción con fecha de término real. Solo está activa
// mientras EndsAt no haya pasado y exista un descuento o un mensaje.
type Campaign struct {
	Name        string
	Text        string
	EndsAt      time.Time
	DiscountPct float64
}

func (c Campaign) Active(now time.Time) bool {
	return c.Name != "" && !c.EndsAt.IsZero() && now.Before(c.EndsAt)
}

// Apply aplica el descuento de la campaña a un precio, redondeado a peso entero.
func (c Campaign) Apply(price float64, now time.Time) float64 {
	if !c.Active(now) || c.DiscountPct <= 0 || c.DiscountPct >= 100 {
		return price
	}
	return math.Round(price * (1 - c.DiscountPct/100))
}

func loadCampaign() Campaign {
	c := Campaign{
		Name:        strings.TrimSpace(os.Getenv("CAMPAIGN_NAME")),
		Text:        strings.TrimSpace(os.Getenv("CAMPAIGN_TEXT")),
		DiscountPct: envFloat("CAMPAIGN_DISCOUNT_PCT", 0),
	}
	raw := strings.TrimSpace(os.Getenv("CAMPAIGN_ENDS_AT"))
	if raw == "" {
		return c
	}
	if t, err := time.Parse(time.RFC3339, raw); err == nil {
		c.EndsAt = t
	} else if t, err := time.ParseInLocation("2006-01-02", raw, time.Local); err == nil {
		c.EndsAt = t.Add(24*time.Hour - time.Second)
	}
	return c
}

func env(key, def string) string {
	if v, ok := os.LookupEnv(key); ok && v != "" {
		return v
	}
	return def
}

func envDuration(key string, def time.Duration) time.Duration {
	v := os.Getenv(key)
	if v == "" {
		return def
	}
	d, err := time.ParseDuration(v)
	if err != nil || d <= 0 {
		return def
	}
	return d
}

func envInt(key string, def int) int {
	v := os.Getenv(key)
	if v == "" {
		return def
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		return def
	}
	return n
}

func envBool(key string, def bool) bool {
	v := os.Getenv(key)
	if v == "" {
		return def
	}
	b, err := strconv.ParseBool(v)
	if err != nil {
		return def
	}
	return b
}

func envFloat(key string, def float64) float64 {
	v := os.Getenv(key)
	if v == "" {
		return def
	}
	f, err := strconv.ParseFloat(v, 64)
	if err != nil {
		return def
	}
	return f
}

func splitList(raw string) []string {
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	if len(out) == 0 {
		out = []string{"*"}
	}
	return out
}

func splitSet(raw string) map[string]struct{} {
	out := make(map[string]struct{})
	for _, k := range splitList(raw) {
		if k != "*" {
			out[k] = struct{}{}
		}
	}
	return out
}

func parseLevel(v string) slog.Level {
	switch strings.ToLower(v) {
	case "debug":
		return slog.LevelDebug
	case "warn", "warning":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}
