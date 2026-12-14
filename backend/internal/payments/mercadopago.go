// Package payments integra pasarelas de pago online (Mercado Pago Checkout Pro).
package payments

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"net/http"
	"strings"
	"time"

	"dropi-api/internal/config"
	"dropi-api/internal/domain"
)

// MercadoPago crea preferencias de Checkout Pro y verifica pagos contra la API oficial.
// Si MP_ACCESS_TOKEN está vacío, opera en modo demo local para probar el flujo completo.
type MercadoPago struct {
	token         string
	webhookSecret string
	storeBaseURL  string
	publicBaseURL string
	http          *http.Client
}

func NewMercadoPago(cfg config.Config) *MercadoPago {
	return &MercadoPago{
		token:         strings.TrimSpace(cfg.MPAccessToken),
		webhookSecret: strings.TrimSpace(cfg.MPWebhookSecret),
		storeBaseURL:  strings.TrimRight(cfg.StoreBaseURL, "/"),
		publicBaseURL: strings.TrimRight(cfg.PublicBaseURL, "/"),
		http:          &http.Client{Timeout: 15 * time.Second},
	}
}

// VerifySignature valida el header x-signature de Mercado Pago si MP_WEBHOOK_SECRET está definido.
func (m *MercadoPago) VerifySignature(sigHeader, requestID, dataID string) bool {
	if m.webhookSecret == "" {
		return true
	}
	var ts, v1 string
	for _, part := range strings.Split(sigHeader, ",") {
		kv := strings.SplitN(strings.TrimSpace(part), "=", 2)
		if len(kv) != 2 {
			continue
		}
		if kv[0] == "ts" {
			ts = kv[1]
		} else if kv[0] == "v1" {
			v1 = kv[1]
		}
	}
	if ts == "" || v1 == "" {
		return false
	}
	manifest := fmt.Sprintf("id:%s;request-id:%s;ts:%s;", strings.ToLower(dataID), requestID, ts)
	mac := hmac.New(sha256.New, []byte(m.webhookSecret))
	mac.Write([]byte(manifest))
	expected := hex.EncodeToString(mac.Sum(nil))
	return subtle.ConstantTimeCompare([]byte(strings.ToLower(v1)), []byte(expected)) == 1
}

func (m *MercadoPago) IsLive() bool { return m.token != "" }

func (m *MercadoPago) Mode() string {
	if m.IsLive() {
		return "live"
	}
	return "demo"
}

// CreatePreference genera la URL de pago en Mercado Pago (o la pantalla demo local).
func (m *MercadoPago) CreatePreference(ctx context.Context, order *domain.Order) (string, error) {
	if !m.IsLive() {
		return fmt.Sprintf("%s/checkout/pay?order=%s", m.storeBaseURL, order.ID), nil
	}

	items := make([]map[string]any, 0, len(order.Items)+1)
	for _, it := range order.Items {
		items = append(items, map[string]any{
			"id":          it.ProductID,
			"title":       it.Name,
			"quantity":    it.Quantity,
			"currency_id": "CLP",
			"unit_price":  math.Round(it.UnitPrice),
		})
	}
	if order.Costs.ShippingCharge > 0 {
		items = append(items, map[string]any{
			"id":          "shipping",
			"title":       "Envío",
			"quantity":    1,
			"currency_id": "CLP",
			"unit_price":  math.Round(order.Costs.ShippingCharge),
		})
	}

	payer := map[string]any{"name": order.Customer.Name}
	if strings.TrimSpace(order.Customer.Email) != "" {
		payer["email"] = strings.TrimSpace(order.Customer.Email)
	}
	payload := map[string]any{
		"items":              items,
		"external_reference": order.ID,
		"payer":              payer,
		"back_urls": map[string]any{
			"success": fmt.Sprintf("%s/tracking?order=%s&payment=approved", m.storeBaseURL, order.ID),
			"pending": fmt.Sprintf("%s/tracking?order=%s&payment=pending", m.storeBaseURL, order.ID),
			"failure": fmt.Sprintf("%s/tracking?order=%s&payment=rejected", m.storeBaseURL, order.ID),
		},
	}
	// Mercado Pago solo permite auto_return con URLs de retorno HTTPS.
	// En desarrollo local (http://localhost) se omite para no romper la preferencia.
	if strings.HasPrefix(m.storeBaseURL, "https://") {
		payload["auto_return"] = "approved"
	}
	if strings.HasPrefix(m.publicBaseURL, "https://") {
		payload["notification_url"] = m.publicBaseURL + "/api/v1/webhooks/mercadopago"
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api.mercadopago.com/checkout/preferences", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+m.token)
	req.Header.Set("Content-Type", "application/json")

	resp, err := m.http.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return "", err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("mercadopago preference %d: %s", resp.StatusCode, string(data))
	}
	var out struct {
		InitPoint        string `json:"init_point"`
		SandboxInitPoint string `json:"sandbox_init_point"`
	}
	if err := json.Unmarshal(data, &out); err != nil {
		return "", err
	}
	if out.InitPoint != "" {
		return out.InitPoint, nil
	}
	return out.SandboxInitPoint, nil
}

// PaymentInfo es la verificación oficial de un pago en Mercado Pago.
type PaymentInfo struct {
	ID                string
	Status            string // "approved", "rejected", "pending", etc.
	ExternalReference string // order.ID
}

// GetPayment consulta el estado real del pago directo en la API de Mercado Pago.
func (m *MercadoPago) GetPayment(ctx context.Context, paymentID string) (*PaymentInfo, error) {
	if !m.IsLive() {
		return nil, fmt.Errorf("mercadopago en modo demo: no hay token configurado")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.mercadopago.com/v1/payments/"+paymentID, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+m.token)
	resp, err := m.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("mercadopago payment %d: %s", resp.StatusCode, string(data))
	}
	var raw struct {
		ID                json.Number `json:"id"`
		Status            string      `json:"status"`
		ExternalReference string      `json:"external_reference"`
	}
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	return &PaymentInfo{
		ID:                raw.ID.String(),
		Status:            strings.ToLower(raw.Status),
		ExternalReference: raw.ExternalReference,
	}, nil
}
