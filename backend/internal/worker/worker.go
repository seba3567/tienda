// Package worker mantiene el catálogo y los estados de pedidos actualizados.
package worker

import (
	"context"
	"log/slog"
	"time"

	"dropi-api/internal/config"
	"dropi-api/internal/service"
)

// Worker ejecuta sincronizaciones periódicas en segundo plano.
type Worker struct {
	cfg  config.Config
	svc  *service.Services
	log  *slog.Logger
	done chan struct{}
}

func New(cfg config.Config, svc *service.Services, log *slog.Logger) *Worker {
	return &Worker{cfg: cfg, svc: svc, log: log, done: make(chan struct{})}
}

// Run hace una sincronización inicial y luego respeta los intervalos.
// Se ejecuta en su propia goroutine desde main.
func (w *Worker) Run(ctx context.Context) {
	defer close(w.done)
	w.syncOnce(ctx, "inicial")
	tick := time.NewTicker(minInterval(w.cfg.CatalogInterval, w.cfg.OrderInterval, w.cfg.RefInterval))
	defer tick.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
			w.syncOnce(ctx, "periódica")
		}
	}
}

func (w *Worker) syncOnce(ctx context.Context, label string) {
	syncCtx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()

	if err := w.svc.Catalog.SyncIfStale(syncCtx, w.cfg.CatalogInterval); err != nil {
		w.log.Warn("sincronización de catálogo fallida", "tipo", label, "error", err)
	}
	if err := w.svc.Catalog.SyncReference(syncCtx); err != nil {
		w.log.Warn("sincronización de datos de referencia fallida", "tipo", label, "error", err)
	}
	if dispatched, err := w.svc.Orders.DispatchPendingPaid(syncCtx); err != nil {
		w.log.Warn("reintento de despachos pagados fallido", "tipo", label, "error", err)
	} else if dispatched > 0 {
		w.log.Info("pedidos pagados despachados a Dropi", "cantidad", dispatched, "tipo", label)
	}
	if reminded, err := w.svc.Orders.RecoverAbandoned(syncCtx, 30*time.Minute); err != nil {
		w.log.Warn("recordatorios de pago abandonado fallidos", "tipo", label, "error", err)
	} else if reminded > 0 {
		w.log.Info("recordatorios de pago abandonado enviados", "cantidad", reminded, "tipo", label)
	}
	if expired, err := w.svc.Orders.ExpireUnpaid(syncCtx, 24*time.Hour); err != nil {
		w.log.Warn("expiración de pagos abandonados fallida", "tipo", label, "error", err)
	} else if expired > 0 {
		w.log.Info("pagos abandonados expirados", "cantidad", expired, "tipo", label)
	}
	if _, err := w.svc.Admin.CheckWalletThresholdAlert(syncCtx); err != nil {
		w.log.Warn("revisión de umbral de billetera fallida", "tipo", label, "error", err)
	}
	if _, err := w.svc.Admin.SendDailyDigestIfDue(syncCtx); err != nil {
		w.log.Warn("resumen diario fallido", "tipo", label, "error", err)
	}
	updated, err := w.svc.Orders.RefreshPending(syncCtx)
	if err != nil {
		w.log.Warn("actualización de estados fallida", "tipo", label, "error", err)
		return
	}
	if updated > 0 {
		w.log.Info("estados actualizados desde Dropi", "cantidad", updated, "tipo", label)
	}
}

func (w *Worker) Wait() { <-w.done }

func minInterval(values ...time.Duration) time.Duration {
	var min time.Duration
	for _, v := range values {
		if v <= 0 {
			continue
		}
		if min == 0 || v < min {
			min = v
		}
	}
	if min <= 0 {
		return 5 * time.Minute
	}
	return min
}
