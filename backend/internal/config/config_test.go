package config

import (
	"testing"
	"time"
)

func TestLoadBuildsLocalDSNAndDemoMode(t *testing.T) {
	t.Setenv("APP_ENV", "test")
	t.Setenv("DB_DSN", "")
	t.Setenv("DB_HOST", "127.0.0.1")
	t.Setenv("DB_PORT", "3306")
	t.Setenv("DB_USER", "root")
	t.Setenv("DB_PASSWORD", "2001")
	t.Setenv("DB_NAME", "dropi")
	t.Setenv("DROPI_INTEGRATION_KEY", "")
	t.Setenv("DROPI_WEBHOOK_SECRET", "secreto")
	t.Setenv("ADMIN_API_KEYS", "clave-a, clave-b")

	cfg := Load()

	if !cfg.DemoMode {
		t.Fatal("sin DROPI_INTEGRATION_KEY debía activarse el modo demo")
	}
	if len(cfg.AdminKeys) != 2 {
		t.Fatalf("esperaba 2 API keys, got %d", len(cfg.AdminKeys))
	}
	want := "root:2001@tcp(127.0.0.1:3306)/dropi?charset=utf8mb4&parseTime=True&loc=Local&multiStatements=true"
	if cfg.DBDSN != want {
		t.Fatalf("DSN incorrecto:\nwant %s\n got %s", want, cfg.DBDSN)
	}
	if cfg.DBDriver != "mysql" {
		t.Fatalf("esperaba driver mysql, got %q", cfg.DBDriver)
	}
	if cfg.CommissionRate != 0.035 || cfg.DefaultMarkup != 1.5 {
		t.Fatalf("parámetros de negocio incorrectos: commission=%v markup=%v", cfg.CommissionRate, cfg.DefaultMarkup)
	}
}

func TestLoadForcesDemoModeWithKey(t *testing.T) {
	t.Setenv("DROPI_INTEGRATION_KEY", "key-temporal")
	t.Setenv("DROPI_DEMO_MODE", "true")

	cfg := Load()

	if !cfg.DemoMode {
		t.Fatal("DROPI_DEMO_MODE=true debía forzar el modo demo aunque exista key")
	}
}

func TestLoadDetectsSQLiteDSN(t *testing.T) {
	t.Setenv("DB_DSN", "file:prueba.db")
	cfg := Load()
	if cfg.DBDriver != "sqlite" || cfg.DBDSN != "file:prueba.db" {
		t.Fatalf("DSN sqlite mal detectado: driver=%q dsn=%q", cfg.DBDriver, cfg.DBDSN)
	}
}

func TestCampaignApply(t *testing.T) {
	now := time.Date(2026, 11, 28, 12, 0, 0, 0, time.UTC)
	c := Campaign{Name: "Cyber", EndsAt: now.Add(time.Hour), DiscountPct: 20}
	if got := c.Apply(10000, now); got != 8000 {
		t.Errorf("campana activa: esperaba 8000, got %v", got)
	}
	if got := c.Apply(10000, now.Add(2*time.Hour)); got != 10000 {
		t.Errorf("campana vencida no debe descontar, got %v", got)
	}
	if (Campaign{}).Active(now) {
		t.Error("campana vacia no debe estar activa")
	}
}
