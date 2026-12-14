package notify

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"dropi-api/internal/config"
)

// Alerter envía alertas operativas instantáneas al dueño vía Telegram y/o Webhook (Discord, Slack, n8n, Make).
type Alerter struct {
	http *http.Client
	log  *slog.Logger
}

func NewAlerter(log *slog.Logger) *Alerter {
	return &Alerter{
		http: &http.Client{Timeout: 8 * time.Second},
		log:  log,
	}
}

// Send dispara la alerta en segundo plano hacia todos los canales configurados.
func (a *Alerter) Send(cfg config.Config, title, body string) {
	if !HasAlertChannels(cfg) {
		return
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := a.SendSync(ctx, cfg, title, body); err != nil {
			a.log.Warn("error enviando alerta operativa", "title", title, "error", err)
		}
	}()
}

// SendSync envía de forma síncrona (útil para el botón "Probar alerta" del panel admin).
func (a *Alerter) SendSync(ctx context.Context, cfg config.Config, title, body string) error {
	if !HasAlertChannels(cfg) {
		return fmt.Errorf("configura primero Telegram (Bot Token + Chat ID) o una URL de Webhook")
	}
	var errs []string
	if cfg.TelegramBotToken != "" && cfg.TelegramChatID != "" {
		if err := a.sendTelegram(ctx, cfg.TelegramBotToken, cfg.TelegramChatID, title, body); err != nil {
			errs = append(errs, "telegram: "+err.Error())
		}
	}
	if cfg.AlertWebhookURL != "" {
		if err := a.sendWebhook(ctx, cfg.AlertWebhookURL, cfg.Store.Name, title, body); err != nil {
			errs = append(errs, "webhook: "+err.Error())
		}
	}
	if len(errs) > 0 {
		return fmt.Errorf("%s", strings.Join(errs, "; "))
	}
	return nil
}

func HasAlertChannels(cfg config.Config) bool {
	return (cfg.TelegramBotToken != "" && cfg.TelegramChatID != "") || cfg.AlertWebhookURL != ""
}

func (a *Alerter) sendTelegram(ctx context.Context, token, chatID, title, body string) error {
	endpoint := fmt.Sprintf("https://api.telegram.org/bot%s/sendMessage", strings.TrimSpace(token))
	payload := map[string]any{
		"chat_id":                  strings.TrimSpace(chatID),
		"text":                     fmt.Sprintf("*%s*\n%s", escapeMD(title), body),
		"parse_mode":               "Markdown",
		"disable_web_page_preview": true,
	}
	return a.postJSON(ctx, endpoint, payload)
}

func (a *Alerter) sendWebhook(ctx context.Context, url, storeName, title, body string) error {
	// Compatible con Discord (content), Slack (text) y automatizaciones n8n/Make/Zapier (title/body/store).
	full := fmt.Sprintf("**%s**\n%s", title, body)
	payload := map[string]any{
		"content": full,
		"text":    fmt.Sprintf("*%s*\n%s", title, body),
		"store":   storeName,
		"title":   title,
		"body":    body,
		"sentAt":  time.Now().UTC().Format(time.RFC3339),
	}
	return a.postJSON(ctx, strings.TrimSpace(url), payload)
}

func (a *Alerter) postJSON(ctx context.Context, endpoint string, payload any) error {
	data, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(data))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := a.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	return nil
}

func escapeMD(s string) string {
	r := strings.NewReplacer("*", "", "_", "", "`", "")
	return r.Replace(s)
}
