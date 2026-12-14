// Package handler define la API REST con Fiber v3 y sirve la landing embebida.
package handler

import (
	"crypto/subtle"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/cors"
	"github.com/gofiber/fiber/v3/middleware/limiter"
	"github.com/gofiber/fiber/v3/middleware/logger"
	"github.com/gofiber/fiber/v3/middleware/recover"
	"github.com/gofiber/fiber/v3/middleware/requestid"

	"dropi-api/internal/config"
	"dropi-api/internal/domain"
	"dropi-api/internal/service"
	"dropi-api/internal/web"
)

// New construye la aplicación Fiber con todas las rutas públicas y de admin.
func New(cfg config.Config, svc *service.Services, log *slog.Logger) *fiber.App {
	app := fiber.New(fiber.Config{
		AppName:      "Dropi API",
		BodyLimit:    2 << 20,
		ErrorHandler: errorHandler(cfg, log),
	})

	app.Use(requestid.New())
	app.Use(logger.New(logger.Config{DisableColors: true}))
	app.Use(recover.New(recover.Config{EnableStackTrace: cfg.Env != "prod"}))
	app.Use(cors.New(cors.Config{
		AllowOrigins: cfg.AllowedOrigins,
		AllowMethods: []string{fiber.MethodGet, fiber.MethodPost, fiber.MethodPut, fiber.MethodPatch, fiber.MethodDelete, fiber.MethodOptions},
		AllowHeaders: []string{"Content-Type", "X-API-Key", "X-Idempotency-Key", "X-Dropi-Token", "Authorization"},
	}))

	registerProductImages(app, cfg)
	registerPublic(app, cfg, svc)
	registerCustomers(app, cfg, svc)
	registerAdmin(app, cfg, svc)
	return app
}

func errorHandler(cfg config.Config, log *slog.Logger) fiber.ErrorHandler {
	return func(c fiber.Ctx, err error) error {
		status, code, message := fiber.StatusInternalServerError, "internal_error", "Error interno del servidor"
		var fe *fiber.Error
		if errors.As(err, &fe) {
			status, message = fe.Code, fe.Message
			code = "http_error"
		}
		switch {
		case errors.Is(err, service.ErrNotFound):
			status, code, message = fiber.StatusNotFound, "not_found", err.Error()
		case errors.Is(err, service.ErrValidation):
			status, code, message = fiber.StatusBadRequest, "validation_error", err.Error()
		case errors.Is(err, service.ErrUnauthorized):
			status, code, message = fiber.StatusUnauthorized, "unauthorized", err.Error()
		case errors.Is(err, service.ErrUpstream):
			status, code, message = fiber.StatusBadGateway, "dropi_error", err.Error()
		}
		if status >= 500 && !errors.Is(err, service.ErrUpstream) {
			log.Error("error no manejado", "path", c.Path(), "error", err)
		}
		return c.Status(status).JSON(fiber.Map{"error": fiber.Map{"code": code, "message": message}})
	}
}

func registerProductImages(app *fiber.App, cfg config.Config) {
	contentType := func(name string) string {
		switch strings.ToLower(filepath.Ext(name)) {
		case ".avif":
			return "image/avif"
		case ".webp":
			return "image/webp"
		case ".png":
			return "image/png"
		default:
			return "image/jpeg"
		}
	}
	// Imágenes de Dropi cacheadas localmente en disco por el backend (inmutables por hash).
	app.Get("/assets/products/cache/:file", func(c fiber.Ctx) error {
		name := filepath.Base(c.Params("file"))
		data, err := os.ReadFile(filepath.Join(cfg.MediaCacheDir, name))
		if err != nil {
			return fiber.ErrNotFound
		}
		c.Set(fiber.HeaderContentType, contentType(name))
		c.Set(fiber.HeaderCacheControl, "public, max-age=604800, immutable")
		return c.Send(data)
	})
	app.Get("/assets/products/:file", func(c fiber.Ctx) error {
		name := filepath.Base(c.Params("file"))
		data, err := web.Read("products/" + name)
		if err != nil {
			return fiber.ErrNotFound
		}
		c.Set(fiber.HeaderContentType, contentType(name))
		c.Set(fiber.HeaderCacheControl, "public, max-age=86400")
		return c.Send(data)
	})
}

func registerPublic(app *fiber.App, cfg config.Config, svc *service.Services) {
	app.Get("/healthz", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"status": "ok", "mode": mode(cfg), "time": time.Now().UTC(),
		})
	})
	app.Get("/api/v1/meta", func(c fiber.Ctx) error {
		eff := svc.Admin.EffectiveConfig(c.Context())
		c.Set(fiber.HeaderCacheControl, "public, max-age=30, stale-while-revalidate=60")
		return c.JSON(fiber.Map{
			"store": eff.Store, "currency": "CLP",
			"freeShippingMin": eff.FreeShippingMin, "campaign": campaignView(eff),
			"payments": fiber.Map{
				"cod":             eff.EnableCOD,
				"mercadopago":     true,
				"mercadopagoMode": svc.Orders.MercadoPagoMode(),
			},
		})
	})

	app.Get("/api/v1/products", func(c fiber.Ctx) error {
		eff := svc.Admin.EffectiveConfig(c.Context())
		f := domain.ProductFilter{
			Query: c.Query("q"), Category: c.Query("category"),
			MinPrice: queryFloat(c, "minPrice", 0), MaxPrice: queryFloat(c, "maxPrice", 0),
			Markup:   eff.DefaultMarkup,
			Favorite: queryBool(c, "favorite"), InStock: queryBool(c, "inStock"), Sort: c.Query("sort"),
			Limit: queryInt(c, "limit", 50), Offset: queryInt(c, "offset", 0),
		}
		if raw := strings.TrimSpace(c.Query("ids")); raw != "" {
			for _, id := range strings.Split(raw, ",") {
				if id = strings.TrimSpace(id); id != "" {
					f.IDs = append(f.IDs, id)
				}
			}
		}
		products, err := svc.Catalog.ListProducts(c.Context(), f)
		if err != nil {
			return err
		}
		pub := make([]domain.Product, 0, len(products))
		for _, p := range products {
			pub = append(pub, toPublicProduct(p, eff.DefaultMarkup))
		}
		total, _ := svc.Catalog.CountProducts(c.Context(), f)
		c.Set(fiber.HeaderCacheControl, "public, max-age=30, stale-while-revalidate=60")
		return c.JSON(fiber.Map{"objects": pub, "count": len(pub), "total": total})
	})
	app.Get("/api/v1/products/:id/reviews", func(c fiber.Ctx) error {
		items, err := svc.Catalog.ListReviews(c.Context(), c.Params("id"))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"objects": items})
	})
	app.Post("/api/v1/products/:id/reviews", limiter.New(limiter.Config{Max: 10, Expiration: time.Minute}), func(c fiber.Ctx) error {
		var body struct {
			OrderID string `json:"orderId"`
			Rating  int    `json:"rating"`
			Comment string `json:"comment"`
		}
		if err := c.Bind().Body(&body); err != nil {
			return c.Error(fiber.StatusBadRequest, "JSON inválido")
		}
		rev, err := svc.Catalog.CreateVerifiedReview(c.Context(), c.Params("id"), body.OrderID, body.Rating, body.Comment)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(rev)
	})
	app.Get("/api/v1/products/:id", func(c fiber.Ctx) error {
		p, err := svc.Catalog.GetProduct(c.Context(), c.Params("id"))
		if err != nil {
			return err
		}
		eff := svc.Admin.EffectiveConfig(c.Context())
		c.Set(fiber.HeaderCacheControl, "public, max-age=30, stale-while-revalidate=60")
		return c.JSON(toPublicProduct(*p, eff.DefaultMarkup))
	})
	app.Get("/api/v1/categories", func(c fiber.Ctx) error {
		items, err := svc.Catalog.ListCategories(c.Context())
		if err != nil {
			return err
		}
		c.Set(fiber.HeaderCacheControl, "public, max-age=60, stale-while-revalidate=120")
		return c.JSON(fiber.Map{"objects": items})
	})
	app.Get("/api/v1/bundles", func(c fiber.Ctx) error {
		items, err := svc.Admin.ListBundles(c.Context(), false)
		if err != nil {
			return err
		}
		pub := make([]domain.Bundle, 0, len(items))
		for _, b := range items {
			pub = append(pub, toPublicBundle(b))
		}
		c.Set(fiber.HeaderCacheControl, "public, max-age=30, stale-while-revalidate=60")
		return c.JSON(fiber.Map{"objects": pub})
	})
	app.Post("/api/v1/coupons/validate", limiter.New(limiter.Config{Max: 20, Expiration: time.Minute}), func(c fiber.Ctx) error {
		var body struct {
			Code string `json:"code"`
		}
		if err := c.Bind().Body(&body); err != nil {
			return c.Error(fiber.StatusBadRequest, "JSON inválido")
		}
		coupon, err := svc.Orders.ValidateCoupon(c.Context(), body.Code)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"code": coupon.Code, "discountPct": coupon.DiscountPct, "active": coupon.Active})
	})
	app.Get("/api/v1/departments", func(c fiber.Ctx) error {
		items, err := svc.Catalog.Departments(c.Context())
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"objects": items})
	})
	app.Get("/api/v1/cities", func(c fiber.Ctx) error {
		items, err := svc.Catalog.ListCities(c.Context())
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"objects": items})
	})
	app.Get("/api/v1/carriers", func(c fiber.Ctx) error {
		items, err := svc.Catalog.ListCarriers(c.Context())
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"objects": items})
	})
	app.Post("/api/v1/freight/quote", limiter.New(limiter.Config{Max: 120, Expiration: time.Minute}), func(c fiber.Ctx) error {
		var body map[string]any
		if err := c.Bind().Body(&body); err != nil {
			return c.Error(fiber.StatusBadRequest, "JSON inválido")
		}
		quotes, err := svc.Catalog.Quote(c.Context(), body)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"objects": quotes})
	})

	app.Post("/api/v1/orders", limiter.New(limiter.Config{Max: 30, Expiration: time.Minute}), func(c fiber.Ctx) error {
		var req domain.CreateOrderRequest
		if err := c.Bind().Body(&req); err != nil {
			return c.Error(fiber.StatusBadRequest, "JSON inválido")
		}
		if req.IdempotencyKey == "" {
			req.IdempotencyKey = c.Get("X-Idempotency-Key")
		}
		if account := svc.Customers.Optional(c.Context(), customerToken(c)); account != nil {
			req.CustomerID = account.ID
		}
		order, reused, err := svc.Orders.Create(c.Context(), req)
		if err != nil {
			return err
		}
		status := fiber.StatusCreated
		if reused {
			status = fiber.StatusOK
		}
		return c.Status(status).JSON(fiber.Map{"order": toPublicOrder(order), "reused": reused})
	})
	app.Get("/api/v1/orders/:id", func(c fiber.Ctx) error {
		o, err := svc.Orders.Get(c.Context(), c.Params("id"))
		if err != nil {
			return err
		}
		return c.JSON(toPublicOrder(o))
	})

	app.Post("/api/v1/webhooks/dropi", func(c fiber.Ctx) error {
		token := firstNonEmpty(c.Query("token"), c.Get("X-Dropi-Token"))
		if token == "" {
			scheme, credentials := c.Authorization()
			if strings.EqualFold(scheme, "Bearer") {
				token = credentials
			}
		}
		if err := svc.Webhooks.Handle(c.Context(), c.Body(), token); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"ok": true})
	})

	app.Post("/api/v1/webhooks/mercadopago", func(c fiber.Ctx) error {
		var body struct {
			Type string `json:"type"`
			Data struct {
				ID string `json:"id"`
			} `json:"data"`
		}
		_ = c.Bind().Body(&body)
		paymentID := firstNonEmpty(body.Data.ID, c.Query("data.id"), c.Query("id"))
		if paymentID == "" {
			return c.JSON(fiber.Map{"ok": true})
		}
		if !svc.Orders.VerifyMPSignature(c.Get("x-signature"), c.Get("x-request-id"), paymentID) {
			return fiber.ErrUnauthorized
		}
		if err := svc.Orders.HandleMercadoPagoWebhook(c.Context(), paymentID); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"ok": true})
	})

	app.Post("/api/v1/payments/demo/confirm", func(c fiber.Ctx) error {
		if svc.Orders.IsMercadoPagoLive() {
			return fiber.ErrNotFound
		}
		var body struct {
			OrderID  string `json:"orderId"`
			Approved bool   `json:"approved"`
		}
		if err := c.Bind().Body(&body); err != nil || strings.TrimSpace(body.OrderID) == "" {
			return c.Error(fiber.StatusBadRequest, "orderId requerido")
		}
		order, err := svc.Orders.ConfirmPayment(c.Context(), body.OrderID, "MP-DEMO-"+body.OrderID[:min(8, len(body.OrderID))], body.Approved)
		if err != nil {
			return err
		}
		return c.JSON(toPublicOrder(order))
	})
}

const customerCookieName = "velkio_customer"

func customerToken(c fiber.Ctx) string {
	if token := strings.TrimSpace(c.Cookies(customerCookieName)); token != "" {
		return token
	}
	if scheme, credentials := c.Authorization(); strings.EqualFold(scheme, "Bearer") {
		return strings.TrimSpace(credentials)
	}
	return ""
}

func setCustomerCookie(c fiber.Ctx, cfg config.Config, token string) {
	c.Cookie(&fiber.Cookie{
		Name:     customerCookieName,
		Value:    token,
		Path:     "/",
		MaxAge:   int((30 * 24 * time.Hour).Seconds()),
		Expires:  time.Now().Add(30 * 24 * time.Hour),
		HTTPOnly: true,
		Secure:   cfg.Env == "prod",
		SameSite: fiber.CookieSameSiteLaxMode,
	})
}

func clearCustomerCookie(c fiber.Ctx, cfg config.Config) {
	c.Cookie(&fiber.Cookie{
		Name:     customerCookieName,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		Expires:  time.Now().Add(-time.Hour),
		HTTPOnly: true,
		Secure:   cfg.Env == "prod",
		SameSite: fiber.CookieSameSiteLaxMode,
	})
}

func customerAuth(svc *service.Services) fiber.Handler {
	return func(c fiber.Ctx) error {
		account, err := svc.Customers.Authenticate(c.Context(), customerToken(c))
		if err != nil {
			return err
		}
		c.SetLocal("customerID", account.ID)
		c.Set(fiber.HeaderCacheControl, "no-store")
		return c.Next()
	}
}

func currentCustomerID(c fiber.Ctx) string {
	if value, ok := c.Locals("customerID").(string); ok {
		return value
	}
	return ""
}

func registerCustomers(app *fiber.App, cfg config.Config, svc *service.Services) {
	auth := app.Group("/api/v1/auth")

	auth.Post("/register", limiter.New(limiter.Config{Max: 10, Expiration: time.Minute}), func(c fiber.Ctx) error {
		c.Set(fiber.HeaderCacheControl, "no-store")
		var body domain.CustomerRegisterRequest
		if err := c.Bind().Body(&body); err != nil {
			return c.Error(fiber.StatusBadRequest, "JSON inválido")
		}
		account, token, err := svc.Customers.Register(c.Context(), body)
		if err != nil {
			return err
		}
		setCustomerCookie(c, cfg, token)
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"customer": account})
	})

	auth.Post("/login", limiter.New(limiter.Config{Max: 15, Expiration: time.Minute}), func(c fiber.Ctx) error {
		c.Set(fiber.HeaderCacheControl, "no-store")
		var body domain.CustomerLoginRequest
		if err := c.Bind().Body(&body); err != nil {
			return c.Error(fiber.StatusBadRequest, "JSON inválido")
		}
		account, token, err := svc.Customers.Login(c.Context(), body)
		if err != nil {
			return err
		}
		setCustomerCookie(c, cfg, token)
		return c.JSON(fiber.Map{"customer": account})
	})

	auth.Post("/logout", func(c fiber.Ctx) error {
		c.Set(fiber.HeaderCacheControl, "no-store")
		_ = svc.Customers.Logout(c.Context(), customerToken(c))
		clearCustomerCookie(c, cfg)
		return c.JSON(fiber.Map{"ok": true})
	})

	auth.Get("/me", func(c fiber.Ctx) error {
		c.Set(fiber.HeaderCacheControl, "no-store")
		account, err := svc.Customers.Authenticate(c.Context(), customerToken(c))
		if err != nil {
			if errors.Is(err, service.ErrUnauthorized) {
				return c.JSON(fiber.Map{"customer": nil})
			}
			return err
		}
		return c.JSON(fiber.Map{"customer": account})
	})

	account := app.Group("/api/v1/account", customerAuth(svc))

	account.Get("/orders", func(c fiber.Ctx) error {
		orders, err := svc.Customers.Orders(c.Context(), currentCustomerID(c))
		if err != nil {
			return err
		}
		objects := make([]publicOrder, 0, len(orders))
		for i := range orders {
			objects = append(objects, toPublicOrder(&orders[i]))
		}
		return c.JSON(fiber.Map{"objects": objects, "count": len(objects)})
	})

	account.Get("/orders/:id", func(c fiber.Ctx) error {
		order, err := svc.Customers.Order(c.Context(), currentCustomerID(c), c.Params("id"))
		if err != nil {
			return err
		}
		return c.JSON(toPublicOrder(order))
	})

	account.Get("/favorites", func(c fiber.Ctx) error {
		ids, err := svc.Customers.Favorites(c.Context(), currentCustomerID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"objects": ids})
	})

	account.Put("/favorites", func(c fiber.Ctx) error {
		var body struct {
			ProductIDs []string `json:"productIds"`
		}
		if err := c.Bind().Body(&body); err != nil {
			return c.Error(fiber.StatusBadRequest, "JSON inválido")
		}
		ids, err := svc.Customers.ReplaceFavorites(c.Context(), currentCustomerID(c), body.ProductIDs)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"objects": ids})
	})
}

func registerAdmin(app *fiber.App, cfg config.Config, svc *service.Services) {
	group := app.Group("/api/v1/admin", adminAuth(cfg))

	group.Get("/settings", func(c fiber.Ctx) error {
		return c.JSON(svc.Admin.Settings(c.Context()))
	})
	group.Put("/settings", func(c fiber.Ctx) error {
		var in domain.StoreSettings
		if err := c.Bind().Body(&in); err != nil {
			return c.Error(fiber.StatusBadRequest, "JSON inválido")
		}
		saved, err := svc.Admin.SaveSettings(c.Context(), in)
		if err != nil {
			return err
		}
		return c.JSON(saved)
	})
	group.Get("/overview", func(c fiber.Ctx) error {
		result, err := svc.Admin.Dashboard(c.Context(), queryInt(c, "days", 0))
		if err != nil {
			return err
		}
		return c.JSON(result)
	})
	group.Post("/reset-test-data", func(c fiber.Ctx) error {
		orders, events, err := svc.Admin.ResetTestData(c.Context())
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"ok": true, "ordersDeleted": orders, "eventsDeleted": events})
	})
	group.Delete("/orders/:id", func(c fiber.Ctx) error {
		if err := svc.Admin.DeleteOrder(c.Context(), c.Params("id")); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"ok": true})
	})
	group.Get("/session", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{"ok": true, "mode": mode(cfg)})
	})
	group.Get("/orders", func(c fiber.Ctx) error {
		orders, err := svc.Orders.List(c.Context(), domain.OrderFilter{
			Status: c.Query("status"), Query: c.Query("q"),
			Limit: queryInt(c, "limit", 100), Offset: queryInt(c, "offset", 0),
		})
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"objects": orders, "count": len(orders)})
	})
	group.Get("/orders/:id", func(c fiber.Ctx) error {
		o, err := svc.Orders.Get(c.Context(), c.Params("id"))
		if err != nil {
			return err
		}
		return c.JSON(o)
	})
	group.Get("/orders/:id/label", func(c fiber.Ctx) error {
		pdf, err := svc.Orders.Label(c.Context(), c.Params("id"))
		if err != nil {
			return err
		}
		c.Set(fiber.HeaderContentType, "application/pdf")
		c.Set(fiber.HeaderContentDisposition, fmt.Sprintf("inline; filename=guia-%s.pdf", c.Params("id")))
		return c.Send(pdf)
	})
	group.Post("/orders/:id/refresh", func(c fiber.Ctx) error {
		o, err := svc.Orders.Refresh(c.Context(), c.Params("id"))
		if err != nil {
			return err
		}
		return c.JSON(o)
	})
	group.Post("/orders/:id/dispatch", func(c fiber.Ctx) error {
		o, err := svc.Orders.DispatchOrder(c.Context(), c.Params("id"))
		if err != nil {
			return err
		}
		return c.JSON(o)
	})
	group.Get("/products", func(c fiber.Ctx) error {
		res, err := svc.Admin.ProductsOverview(c.Context(), domain.ProductFilter{
			Query: c.Query("q"), Category: c.Query("category"), Status: c.Query("status"),
			Limit: queryInt(c, "limit", 500), Offset: queryInt(c, "offset", 0),
		})
		if err != nil {
			return err
		}
		return c.JSON(res)
	})
	group.Patch("/products/:id", func(c fiber.Ctx) error {
		var patch domain.ProductPatch
		if err := c.Bind().Body(&patch); err != nil {
			return c.Error(fiber.StatusBadRequest, "JSON inválido")
		}
		p, err := svc.Admin.UpdateProduct(c.Context(), c.Params("id"), patch)
		if err != nil {
			return err
		}
		return c.JSON(p)
	})
	group.Post("/products/import", func(c fiber.Ctx) error {
		var body struct {
			ID string `json:"id"`
		}
		if err := c.Bind().Body(&body); err != nil {
			return c.Error(fiber.StatusBadRequest, "JSON inválido")
		}
		p, err := svc.Admin.ImportProduct(c.Context(), body.ID)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(p)
	})
	group.Get("/bundles", func(c fiber.Ctx) error {
		items, err := svc.Admin.ListBundles(c.Context(), true)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"objects": items})
	})
	group.Post("/bundles", func(c fiber.Ctx) error {
		var b domain.Bundle
		if err := c.Bind().Body(&b); err != nil {
			return c.Error(fiber.StatusBadRequest, "JSON inválido")
		}
		saved, err := svc.Admin.SaveBundle(c.Context(), b)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(saved)
	})
	group.Delete("/bundles/:id", func(c fiber.Ctx) error {
		if err := svc.Admin.DeleteBundle(c.Context(), c.Params("id")); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"ok": true})
	})
	group.Get("/wallet/reconciliation", func(c fiber.Ctx) error {
		res, err := svc.Admin.WalletReconciliation(c.Context())
		if err != nil {
			return err
		}
		return c.JSON(res)
	})
	group.Post("/wallet/reconcile", func(c fiber.Ctx) error {
		res, err := svc.Admin.MarkWalletReconciled(c.Context())
		if err != nil {
			return err
		}
		return c.JSON(res)
	})
	group.Get("/coupons", func(c fiber.Ctx) error {
		items, err := svc.Admin.ListCoupons(c.Context())
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"objects": items})
	})
	group.Post("/coupons", func(c fiber.Ctx) error {
		var in domain.Coupon
		if err := c.Bind().Body(&in); err != nil {
			return c.Error(fiber.StatusBadRequest, "JSON inválido")
		}
		saved, err := svc.Admin.SaveCoupon(c.Context(), in)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(saved)
	})
	group.Delete("/coupons/:code", func(c fiber.Ctx) error {
		if err := svc.Admin.DeleteCoupon(c.Context(), c.Params("code")); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"ok": true})
	})
	group.Get("/recommendations", func(c fiber.Ctx) error {
		result, err := svc.Admin.Recommendations(c.Context())
		if err != nil {
			return err
		}
		return c.JSON(result)
	})
	group.Get("/operations", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{"objects": svc.Admin.Operations()})
	})
	group.Get("/events", func(c fiber.Ctx) error {
		events, err := svc.Webhooks.Recent(c.Context(), queryInt(c, "limit", 50))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"objects": events})
	})
	group.Post("/sync/catalog", func(c fiber.Ctx) error {
		count, err := svc.Catalog.Sync(c.Context())
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"synced": count})
	})
	group.Post("/products/bulk", func(c fiber.Ctx) error {
		var body struct {
			IDs    []string `json:"ids"`
			Action string   `json:"action"`
		}
		if err := c.Bind().Body(&body); err != nil {
			return c.Error(fiber.StatusBadRequest, "JSON inválido")
		}
		updated, err := svc.Admin.BulkUpdateProducts(c.Context(), body.IDs, body.Action)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"updated": updated})
	})
	group.Get("/feed/products.csv", func(c fiber.Ctx) error {
		data, err := svc.Catalog.ProductsFeedCSV(c.Context())
		if err != nil {
			return err
		}
		c.Set(fiber.HeaderContentType, "text/csv; charset=utf-8")
		c.Set(fiber.HeaderContentDisposition, `attachment; filename="velkio-catalog.csv"`)
		return c.Send(data)
	})
	group.Post("/alerts/test", func(c fiber.Ctx) error {
		if err := svc.Admin.TestAlert(c.Context()); err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": fiber.Map{"code": "alert_error", "message": err.Error()}})
		}
		return c.JSON(fiber.Map{"ok": true})
	})
	group.Post("/automation/run", func(c fiber.Ctx) error {
		return c.JSON(svc.Admin.RunAutomationCycle(c.Context()))
	})
	group.Post("/sync/reference", func(c fiber.Ctx) error {
		var err error
		force, _ := strconv.ParseBool(c.Query("force"))
		if force {
			err = svc.Catalog.ForceSyncReference(c.Context())
		} else {
			err = svc.Catalog.SyncReference(c.Context())
		}
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"ok": true})
	})
	group.Post("/dropi/:operation", func(c fiber.Ctx) error {
		var body map[string]any
		if len(c.Body()) > 0 {
			if err := c.Bind().Body(&body); err != nil {
				return c.Error(fiber.StatusBadRequest, "JSON inválido")
			}
		}
		data, contentType, err := svc.Admin.Call(c.Context(), c.Params("operation"), body)
		if err != nil {
			return err
		}
		c.Set(fiber.HeaderContentType, contentType)
		return c.Send(data)
	})
}

func adminAuth(cfg config.Config) fiber.Handler {
	return func(c fiber.Ctx) error {
		if len(cfg.AdminKeys) == 0 {
			if cfg.Env == "prod" {
				return fiber.ErrServiceUnavailable
			}
			return c.Next()
		}
		key := c.Get("X-API-Key")
		if key == "" {
			scheme, credentials := c.Authorization()
			if strings.EqualFold(scheme, "Bearer") {
				key = credentials
			}
		}
		for expected := range cfg.AdminKeys {
			if subtle.ConstantTimeCompare([]byte(key), []byte(expected)) == 1 {
				return c.Next()
			}
		}
		return fiber.ErrUnauthorized
	}
}

func mode(cfg config.Config) string {
	if cfg.DemoMode {
		return "demo"
	}
	return "live"
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}

func queryInt(c fiber.Ctx, key string, def int) int {
	v := c.Query(key)
	if v == "" {
		return def
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		return def
	}
	return n
}

func queryFloat(c fiber.Ctx, key string, def float64) float64 {
	v := c.Query(key)
	if v == "" {
		return def
	}
	f, err := strconv.ParseFloat(v, 64)
	if err != nil {
		return def
	}
	return f
}

func queryBool(c fiber.Ctx, key string) bool {
	v := strings.ToLower(c.Query(key))
	return v == "1" || v == "true" || v == "yes"
}

// publicOrder es la vista de seguimiento: sin teléfono, dirección ni costos internos.
type publicOrder struct {
	ID            string            `json:"id"`
	Status        string            `json:"status"`
	PaymentMethod string            `json:"paymentMethod"`
	PaymentStatus string            `json:"paymentStatus"`
	PaymentURL    string            `json:"paymentUrl,omitempty"`
	Items         []publicOrderItem `json:"items"`
	Total         float64           `json:"total"`
	Guide         string            `json:"guide,omitempty"`
	TrackingURL   string            `json:"trackingUrl,omitempty"`
	City          string            `json:"city,omitempty"`
	CreatedAt     time.Time         `json:"createdAt"`
	UpdatedAt     time.Time         `json:"updatedAt"`
}

type publicOrderItem struct {
	Name     string  `json:"name"`
	Quantity int     `json:"quantity"`
	Price    float64 `json:"unitPrice"`
}

func toPublicOrder(o *domain.Order) publicOrder {
	items := make([]publicOrderItem, 0, len(o.Items))
	for _, it := range o.Items {
		items = append(items, publicOrderItem{Name: it.Name, Quantity: it.Quantity, Price: it.UnitPrice})
	}
	return publicOrder{
		ID: o.ID, Status: o.Status, PaymentMethod: o.PaymentMethod, PaymentStatus: o.PaymentStatus,
		PaymentURL: o.PaymentURL, Items: items, Total: o.Total, Guide: o.Guide,
		TrackingURL: o.TrackingURL, City: o.Customer.City, CreatedAt: o.CreatedAt, UpdatedAt: o.UpdatedAt,
	}
}

// toPublicProduct elimina el costo de Dropi (Price interno) y expone únicamente el precio de venta público.
func toPublicProduct(p domain.Product, defaultMarkup float64) domain.Product {
	sale := p.CompareAtPrice
	if sale <= 0 {
		sale = math.Round(p.Price * defaultMarkup)
	}
	p.Price = sale
	p.CompareAtPrice = 0
	if len(p.Variants) > 0 {
		variants := make([]domain.Variant, len(p.Variants))
		for i, v := range p.Variants {
			v.Price = sale
			variants[i] = v
		}
		p.Variants = variants
	}
	return p
}

// toPublicBundle elimina costos internos, márgenes y costos unitarios antes de responder a la tienda.
func toPublicBundle(b domain.Bundle) domain.Bundle {
	b.TotalCost = 0
	b.EstProfit = 0
	b.EstMarginPct = 0
	if len(b.Items) > 0 {
		items := make([]domain.BundleItem, len(b.Items))
		for i, it := range b.Items {
			it.Cost = 0
			items[i] = it
		}
		b.Items = items
	}
	return b
}

func campaignView(cfg config.Config) any {
	c := cfg.Campaign
	if !c.Active(time.Now()) {
		return nil
	}
	return fiber.Map{"name": c.Name, "text": c.Text, "endsAt": c.EndsAt, "discountPct": c.DiscountPct}
}
