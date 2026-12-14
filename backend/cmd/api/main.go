package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"dropi-api/internal/config"
	"dropi-api/internal/dropi"
	"dropi-api/internal/handler"
	"dropi-api/internal/service"
	"dropi-api/internal/store"
	"dropi-api/internal/worker"
)

func main() {
	cfg := config.Load()
	log := slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{Level: cfg.LogLevel}))
	slog.SetDefault(log)

	if cfg.DemoMode {
		reason := "sin DROPI_INTEGRATION_KEY"
		if cfg.DropiKey != "" {
			reason = "DROPI_DEMO_MODE=true"
		}
		log.Warn("trabajando en MODO DEMO con datos de ejemplo", "motivo", reason)
	}
	if cfg.WebhookSecret == "" {
		log.Warn("DROPI_WEBHOOK_SECRET vacío: los webhooks no estarán validados")
	}
	if len(cfg.AdminKeys) == 0 && cfg.Env == "prod" {
		log.Error("ADMIN_API_KEYS es obligatorio en producción")
		os.Exit(1)
	}

	st, err := store.Open(cfg)
	if err != nil {
		log.Error("no se pudo iniciar la base de datos", "error", err)
		os.Exit(1)
	}
	defer func() {
		if err := st.Close(); err != nil {
			log.Warn("no se pudo cerrar la base de datos", "error", err)
		}
	}()
	client := dropi.New(cfg)
	svc := service.New(cfg, client, st, log)

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	w := worker.New(cfg, svc, log)
	go w.Run(ctx)

	app := handler.New(cfg, svc, log)
	go func() {
		if err := app.Listen(cfg.AppHost + ":" + cfg.Port); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Error("el servidor HTTP terminó", "error", err)
			stop()
		}
	}()

	log.Info("API y landing listas",
		"port", cfg.Port, "db", cfg.DBDriver, "mode", mode(cfg),
		"webhookURL", cfg.PublicBaseURL+"/api/v1/webhooks/dropi?token=<secreto>",
	)

	<-ctx.Done()
	log.Info("apagando servicio…")
	if err := app.ShutdownWithTimeout(10 * time.Second); err != nil {
		log.Warn("shutdown HTTP", "error", err)
	}
	done := make(chan struct{})
	go func() { w.Wait(); close(done) }()
	select {
	case <-done:
	case <-time.After(5 * time.Second):
	}
}

func mode(cfg config.Config) string {
	if cfg.DemoMode {
		return "demo"
	}
	return "live"
}
