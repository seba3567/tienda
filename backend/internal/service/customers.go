package service

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"log/slog"
	"net/mail"
	"strings"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"

	"dropi-api/internal/domain"
	"dropi-api/internal/store"
)

const customerSessionTTL = 30 * 24 * time.Hour

// CustomerService gestiona cuentas de clientes, sesiones y datos privados
// (pedidos propios y favoritos) sin exponer hashes ni tokens en claro.
type CustomerService struct {
	store store.Store
	log   *slog.Logger
}

func NewCustomerService(st store.Store, log *slog.Logger) *CustomerService {
	return &CustomerService{store: st, log: log}
}

func normalizeEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

func validEmail(email string) bool {
	if email == "" || len(email) > 255 {
		return false
	}
	addr, err := mail.ParseAddress(email)
	return err == nil && strings.EqualFold(addr.Address, email)
}

func (s *CustomerService) Register(ctx context.Context, req domain.CustomerRegisterRequest) (*domain.CustomerAccount, string, error) {
	name := strings.TrimSpace(req.Name)
	email := normalizeEmail(req.Email)
	password := req.Password

	if len(name) < 2 || len(name) > 160 {
		return nil, "", fmt.Errorf("%w: ingresa tu nombre completo", ErrValidation)
	}
	if !validEmail(email) {
		return nil, "", fmt.Errorf("%w: correo inválido", ErrValidation)
	}
	if len(password) < 8 {
		return nil, "", fmt.Errorf("%w: la contraseña debe tener al menos 8 caracteres", ErrValidation)
	}
	if len(password) > 72 {
		return nil, "", fmt.Errorf("%w: la contraseña es demasiado larga", ErrValidation)
	}

	existing, _, err := s.store.GetCustomerByEmail(ctx, email)
	if err != nil {
		return nil, "", err
	}
	if existing != nil {
		return nil, "", fmt.Errorf("%w: ya existe una cuenta con este correo", ErrValidation)
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, "", err
	}

	account := &domain.CustomerAccount{
		ID:        uuid.NewString(),
		Name:      name,
		Email:     email,
		Phone:     strings.TrimSpace(req.Phone),
		CreatedAt: time.Now(),
	}
	if err := s.store.CreateCustomer(ctx, account, string(hash)); err != nil {
		return nil, "", fmt.Errorf("crear cuenta: %w", err)
	}
	token, err := s.issueSession(ctx, account.ID)
	if err != nil {
		return nil, "", err
	}
	s.log.Info("cuenta de cliente creada", "customer_id", account.ID)
	return account, token, nil
}

func (s *CustomerService) Login(ctx context.Context, req domain.CustomerLoginRequest) (*domain.CustomerAccount, string, error) {
	email := normalizeEmail(req.Email)
	if email == "" || req.Password == "" {
		return nil, "", fmt.Errorf("%w: correo o contraseña incorrectos", ErrUnauthorized)
	}
	account, hash, err := s.store.GetCustomerByEmail(ctx, email)
	if err != nil {
		return nil, "", err
	}
	if account == nil || hash == "" {
		return nil, "", fmt.Errorf("%w: correo o contraseña incorrectos", ErrUnauthorized)
	}
	if err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(req.Password)); err != nil {
		return nil, "", fmt.Errorf("%w: correo o contraseña incorrectos", ErrUnauthorized)
	}
	token, err := s.issueSession(ctx, account.ID)
	if err != nil {
		return nil, "", err
	}
	return account, token, nil
}

func (s *CustomerService) Logout(ctx context.Context, token string) error {
	if strings.TrimSpace(token) == "" {
		return nil
	}
	return s.store.DeleteCustomerSession(ctx, hashToken(token))
}

func (s *CustomerService) Authenticate(ctx context.Context, token string) (*domain.CustomerAccount, error) {
	token = strings.TrimSpace(token)
	if token == "" {
		return nil, ErrUnauthorized
	}
	account, err := s.store.GetCustomerBySession(ctx, hashToken(token))
	if err != nil {
		return nil, err
	}
	if account == nil {
		return nil, ErrUnauthorized
	}
	return account, nil
}

// Optional devuelve la cuenta si la cookie es válida, pero no falla para invitados.
func (s *CustomerService) Optional(ctx context.Context, token string) *domain.CustomerAccount {
	if strings.TrimSpace(token) == "" {
		return nil
	}
	account, err := s.Authenticate(ctx, token)
	if err != nil {
		return nil
	}
	return account
}

func (s *CustomerService) Orders(ctx context.Context, customerID string) ([]domain.Order, error) {
	if customerID == "" {
		return []domain.Order{}, nil
	}
	orders, err := s.store.ListOrders(ctx, domain.OrderFilter{CustomerID: customerID, Limit: 100})
	if err != nil {
		return nil, err
	}
	if orders == nil {
		orders = []domain.Order{}
	}
	return orders, nil
}

func (s *CustomerService) Order(ctx context.Context, customerID, orderID string) (*domain.Order, error) {
	order, err := s.store.GetOrder(ctx, orderID)
	if err != nil {
		return nil, err
	}
	if order == nil || order.CustomerID == "" || order.CustomerID != customerID {
		return nil, ErrNotFound
	}
	return order, nil
}

func (s *CustomerService) Favorites(ctx context.Context, customerID string) ([]string, error) {
	return s.store.ListCustomerFavorites(ctx, customerID)
}

func (s *CustomerService) ReplaceFavorites(ctx context.Context, customerID string, productIDs []string) ([]string, error) {
	if len(productIDs) > 200 {
		productIDs = productIDs[:200]
	}
	if err := s.store.ReplaceCustomerFavorites(ctx, customerID, productIDs); err != nil {
		return nil, err
	}
	return s.store.ListCustomerFavorites(ctx, customerID)
}

func (s *CustomerService) issueSession(ctx context.Context, customerID string) (string, error) {
	token, hash, err := newSessionToken()
	if err != nil {
		return "", err
	}
	now := time.Now()
	session := &domain.CustomerSession{
		TokenHash:  hash,
		CustomerID: customerID,
		ExpiresAt:  now.Add(customerSessionTTL),
		CreatedAt:  now,
	}
	if err := s.store.CreateCustomerSession(ctx, session); err != nil {
		return "", fmt.Errorf("crear sesión: %w", err)
	}
	// Limpieza oportunista de sesiones vencidas.
	_ = s.store.DeleteExpiredCustomerSessions(ctx)
	return token, nil
}

func newSessionToken() (token, hash string, err error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", "", err
	}
	token = base64.RawURLEncoding.EncodeToString(buf)
	return token, hashToken(token), nil
}

func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}
