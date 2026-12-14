package handler

import (
	"io"
	"log/slog"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"dropi-api/internal/config"
	"dropi-api/internal/dropi"
	"dropi-api/internal/service"
	"dropi-api/internal/store"
)

func TestAdminRoutesRequireKey(t *testing.T) {
	cfg := config.Config{
		Env:            "dev",
		AdminKeys:      map[string]struct{}{"clave-secreta": {}},
		AllowedOrigins: []string{"*"},
		DBDriver:       "sqlite",
		DBDSN:          "file:" + filepath.ToSlash(filepath.Join(t.TempDir(), "test.db")),
		DemoMode:       true,
		PageSize:       100,
		CommissionRate: 0.035,
		DefaultMarkup:  1.5,
	}
	st, err := store.Open(cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = st.Close() })
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	app := New(cfg, service.New(cfg, dropi.NewDemoClient(), st, log), log)

	resp, err := app.Test(httptest.NewRequest("GET", "/api/v1/admin/overview", nil))
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != 401 {
		t.Fatalf("sin API key esperaba 401, got %d", resp.StatusCode)
	}

	req := httptest.NewRequest("GET", "/api/v1/admin/overview", nil)
	req.Header.Set("X-API-Key", "clave-secreta")
	resp, err = app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != 200 {
		t.Fatalf("con API key esperaba 200, got %d", resp.StatusCode)
	}

	resp, err = app.Test(httptest.NewRequest("GET", "/healthz", nil))
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("healthz: status=%d err=%v", resp.StatusCode, err)
	}
}
