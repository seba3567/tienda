package service

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"fmt"
	"log/slog"
	"time"

	"dropi-api/internal/config"
	"dropi-api/internal/domain"
	"dropi-api/internal/dropi"
	"dropi-api/internal/notify"
	"dropi-api/internal/store"
)

// WebhookService recibe cambios de estado de Dropi, los deduplica y actualiza
// la réplica local. Funciona incluso si el pedido fue creado fuera de la web.
type WebhookService struct {
	cfg     config.Config
	store   store.Store
	mailer  *notify.Mailer
	alerter *notify.Alerter
	log     *slog.Logger
}

func NewWebhookService(cfg config.Config, st store.Store, log *slog.Logger) *WebhookService {
	return &WebhookService{cfg: cfg, store: st, mailer: notify.New(cfg, log), alerter: notify.NewAlerter(log), log: log}
}

func (s *WebhookService) Handle(ctx context.Context, payload []byte, token string) error {
	if s.cfg.WebhookSecret != "" {
		expected := []byte(s.cfg.WebhookSecret)
		if subtle.ConstantTimeCompare([]byte(token), expected) != 1 {
			return fmt.Errorf("%w: token de webhook inválido", ErrUnauthorized)
		}
	}
	event, err := dropi.ParseWebhook(payload)
	if err != nil {
		return fmt.Errorf("%w: JSON inválido", ErrValidation)
	}
	sum := sha256.Sum256(payload)
	event.ID = hex.EncodeToString(sum[:])
	event.ReceivedAt = time.Now()

	isNew, err := s.store.SaveWebhookEvent(ctx, &event)
	if err != nil {
		return fmt.Errorf("guardar evento: %w", err)
	}
	if !isNew {
		s.log.Debug("webhook duplicado ignorado", "event", event.ID[:12])
		return nil
	}

	dropiID := event.DropiOrderID
	if dropiID == "" && event.ShopOrderID != "" {
		o, err := s.store.GetOrderByShopID(ctx, event.ShopOrderID)
		if err != nil {
			return err
		}
		if o != nil {
			dropiID = o.DropiOrderID
		}
	}
	if dropiID == "" || event.Status == "" {
		s.log.Warn("webhook sin identificador de orden o estado; queda registrado para reconciliación", "event", event.ID[:12])
		return nil
	}
	changed, err := s.store.UpdateOrderStatus(ctx, dropiID, event.Status, event.Guide, event.TrackingURL)
	if err != nil {
		return err
	}
	if !changed {
		s.log.Warn("webhook para una orden que no existe localmente", "dropi_order_id", dropiID)
	} else if o, err := s.store.GetOrderByDropiID(ctx, dropiID); err == nil && o != nil {
		s.mailer.SendOrderStatus(o)
		if isIncidentStatus(o.Status) {
			eff := loadEffectiveConfig(ctx, s.cfg, s.store)
			s.alerter.Send(eff, "Novedad Dropi: "+o.Status,
				fmt.Sprintf("Pedido #%s · Cliente: %s (%s)\nGuía: %s\nEstado: %s",
					o.ID[:min(8, len(o.ID))], o.Customer.Name, o.Customer.Phone, o.Guide, o.Status))
		}
	}
	return nil
}

func (s *WebhookService) Recent(ctx context.Context, limit int) ([]domain.WebhookEvent, error) {
	return s.store.ListWebhookEvents(ctx, limit)
}
