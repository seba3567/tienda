// Package notify envía correos transaccionales opcionales vía SMTP estándar.
package notify

import (
	"fmt"
	"log/slog"
	"net/smtp"
	"strings"

	"dropi-api/internal/config"
	"dropi-api/internal/domain"
)

type Mailer struct {
	host, port, user, pass, from, storeName, storeURL string
	log                                               *slog.Logger
}

func New(cfg config.Config, log *slog.Logger) *Mailer {
	return &Mailer{
		host:      strings.TrimSpace(cfg.SMTPHost),
		port:      strings.TrimSpace(cfg.SMTPPort),
		user:      strings.TrimSpace(cfg.SMTPUser),
		pass:      strings.TrimSpace(cfg.SMTPPass),
		from:      strings.TrimSpace(cfg.SMTPFrom),
		storeName: cfg.Store.Name,
		storeURL:  strings.TrimRight(cfg.StoreBaseURL, "/"),
		log:       log,
	}
}

func (m *Mailer) Enabled() bool { return m.host != "" && m.from != "" }

func (m *Mailer) SendOrderPaid(order *domain.Order) {
	if !m.Enabled() || strings.TrimSpace(order.Customer.Email) == "" {
		return
	}
	subject := fmt.Sprintf("¡Pago confirmado! Tu pedido en %s", m.storeName)
	body := fmt.Sprintf(
		"Hola %s,\n\nRecibimos tu pago correctamente. Tu pedido #%s ya está en proceso de despacho automático.\n\nTotal: $%.0f CLP\nSeguimiento: %s/tracking?order=%s\n\nGracias por comprar en %s.",
		order.Customer.Name, order.ID[:min(8, len(order.ID))], order.Total, m.storeURL, order.ID, m.storeName,
	)
	go m.send(order.Customer.Email, subject, body)
}

func (m *Mailer) SendOrderStatus(order *domain.Order) {
	if !m.Enabled() || strings.TrimSpace(order.Customer.Email) == "" {
		return
	}
	subject := fmt.Sprintf("Actualización de tu pedido en %s: %s", m.storeName, order.Status)
	guideLine := ""
	if order.Guide != "" {
		guideLine = fmt.Sprintf("\nNúmero de guía: %s", order.Guide)
	}
	if order.TrackingURL != "" {
		guideLine += fmt.Sprintf("\nRastreo transportadora: %s", order.TrackingURL)
	}
	body := fmt.Sprintf(
		"Hola %s,\n\nTu pedido #%s cambió a estado: %s.%s\n\nSeguimiento: %s/tracking?order=%s\n\nEquipo %s.",
		order.Customer.Name, order.ID[:min(8, len(order.ID))], order.Status, guideLine, m.storeURL, order.ID, m.storeName,
	)
	go m.send(order.Customer.Email, subject, body)
}

func (m *Mailer) SendAbandonedCheckout(order *domain.Order) bool {
	if !m.Enabled() || strings.TrimSpace(order.Customer.Email) == "" || strings.TrimSpace(order.PaymentURL) == "" {
		return false
	}
	subject := fmt.Sprintf("¿Olvidaste completar tu pedido en %s?", m.storeName)
	body := fmt.Sprintf(
		"Hola %s,\n\nVimos que dejaste tu pedido #%s reservado por $%.0f CLP.\n\nPuedes finalizar tu pago de forma segura en Mercado Pago aquí:\n%s\n\nUna vez confirmado, se despacha automáticamente a tu dirección.\n\nEquipo %s.",
		order.Customer.Name, order.ID[:min(8, len(order.ID))], order.Total, order.PaymentURL, m.storeName,
	)
	go m.send(order.Customer.Email, subject, body)
	return true
}

func (m *Mailer) send(to, subject, body string) {
	port := m.port
	if port == "" {
		port = "587"
	}
	msg := fmt.Sprintf("From: %s\r\nTo: %s\r\nSubject: %s\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n%s",
		m.from, to, subject, body)
	var auth smtp.Auth
	if m.user != "" {
		auth = smtp.PlainAuth("", m.user, m.pass, m.host)
	}
	if err := smtp.SendMail(m.host+":"+port, auth, m.from, []string{to}, []byte(msg)); err != nil {
		m.log.Warn("no se pudo enviar correo al cliente", "to", to, "error", err)
	}
}
