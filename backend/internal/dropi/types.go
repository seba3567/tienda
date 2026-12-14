package dropi

import (
	"encoding/json"
	"strings"
	"time"

	"dropi-api/internal/domain"
)

type rawProduct struct {
	ID           flexString   `json:"id"`
	SKU          flexString   `json:"sku"`
	Name         flexString   `json:"name"`
	Description  flexString   `json:"description"`
	Price        flexFloat    `json:"price"`
	SalePrice    flexFloat    `json:"sale_price"`
	ComparePrice flexFloat    `json:"compare_at_price"`
	Stock        flexInt      `json:"stock"`
	Images       flexStrings  `json:"images"`
	Gallery      flexStrings  `json:"gallery"`
	Videos       flexStrings  `json:"videos"`
	Video        flexString   `json:"video"`
	VideoURL     flexString   `json:"video_url"`
	Category     flexCategory `json:"category"`
	CategoryName flexString   `json:"category_name"`
	Variants     []rawVariant `json:"variants"`
	UpdatedAt    flexString   `json:"updated_at"`
	Favorite     bool         `json:"favorite"`
}

type rawVariant struct {
	ID    flexString `json:"id"`
	VarID flexString `json:"variation_id"`
	SKU   flexString `json:"sku"`
	Name  flexString `json:"name"`
	Price flexFloat  `json:"price"`
	Stock flexInt    `json:"stock"`
}

type rawCategory struct {
	ID   flexString `json:"id"`
	Name flexString `json:"name"`
}

type rawCity struct {
	ID           flexString `json:"id"`
	CityID       flexString `json:"city_id"`
	Name         flexString `json:"name"`
	City         flexString `json:"city"`
	Department   flexString `json:"department"`
	State        flexString `json:"state"`
	DepartmentID flexString `json:"department_id"`
	Code         flexString `json:"code"`
	Dane         flexString `json:"dane_code"`
}

type rawCarrier struct {
	ID   flexString `json:"id"`
	Name flexString `json:"name"`
	Code flexString `json:"code"`
}

type rawQuote struct {
	CarrierID   flexString `json:"carrier_id"`
	CarrierName flexString `json:"carrier_name"`
	Name        flexString `json:"name"`
	Price       flexFloat  `json:"price"`
	Cost        flexFloat  `json:"cost"`
	ETA         flexString `json:"eta"`
	Delivery    flexString `json:"delivery_time"`
	Currency    flexString `json:"currency"`
}

type rawOrderDetail struct {
	Quantity flexInt         `json:"quantity"`
	Price    flexFloat       `json:"price"`
	Product  json.RawMessage `json:"product"`
	SKU      flexString      `json:"sku"`
}

type rawOrder struct {
	ID          flexString       `json:"id"`
	OrderID     flexString       `json:"order_id"`
	ShopOrderID flexString       `json:"shop_order_id"`
	Status      flexString       `json:"status"`
	Guide       flexString       `json:"guide"`
	NumGuide    flexString       `json:"num_guide"`
	TrackingURL flexString       `json:"tracking_url"`
	Tracking    flexString       `json:"tracking"`
	Collection  flexString       `json:"type"`
	Customer    json.RawMessage  `json:"customer"`
	Name        flexString       `json:"name"`
	Surname     flexString       `json:"surname"`
	Phone       flexString       `json:"phone"`
	Email       flexString       `json:"client_email"`
	ClientEmail flexString       `json:"email"`
	Address     flexString       `json:"dir"`
	Direction   flexString       `json:"direction"`
	City        flexString       `json:"city"`
	State       flexString       `json:"state"`
	DNI         flexString       `json:"dni"`
	DNIType     flexString       `json:"dni_type"`
	Details     []rawOrderDetail `json:"orderdetails"`
	Products    []rawOrderDetail `json:"products"`
	CreatedAt   flexString       `json:"created_at"`
}

func mapProduct(r rawProduct) domain.Product {
	rawMedia := []string(r.Images)
	if len(rawMedia) == 0 {
		rawMedia = []string(r.Gallery)
	}
	images, videos := splitMedia(rawMedia, append([]string(r.Videos), r.Video.String(), r.VideoURL.String()))
	price := r.Price.Float64()
	if price == 0 {
		price = r.SalePrice.Float64()
	}
	compare := r.ComparePrice.Float64()
	if compare == 0 {
		compare = r.SalePrice.Float64()
	}
	name := r.Name.String()
	sku := r.SKU.String()
	if sku == "" {
		sku = r.ID.String()
	}
	variants := make([]domain.Variant, 0, len(r.Variants))
	for _, v := range r.Variants {
		id := v.VarID.String()
		if id == "" {
			id = v.ID.String()
		}
		variants = append(variants, domain.Variant{
			ID: id, SKU: v.SKU.String(), Name: v.Name.String(),
			Price: v.Price.Float64(), Stock: v.Stock.Int(),
		})
	}
	return domain.Product{
		ID: r.ID.String(), SKU: sku, Name: name, Description: r.Description.String(),
		Price: price, CompareAtPrice: compare, Currency: "CLP", Stock: r.Stock.Int(),
		Images: images, Videos: videos, CategoryID: r.Category.ID.String(), CategoryName: firstNonEmpty(r.Category.Name.String(), r.CategoryName.String()),
		Variants: variants, Active: true, Favorite: r.Favorite, UpdatedAt: parseTime(r.UpdatedAt.String()),
	}
}

func mapCategory(r rawCategory) domain.Category {
	return domain.Category{ID: r.ID.String(), Name: r.Name.String()}
}

func mapCity(r rawCity) domain.City {
	cityID := r.ID.String()
	if cityID == "" {
		cityID = r.CityID.String()
	}
	deptID := r.DepartmentID.String()
	return domain.City{
		ID: cityID, Name: firstNonEmpty(r.Name.String(), r.City.String()),
		Department:   firstNonEmpty(r.Department.String(), r.State.String()),
		DepartmentID: deptID, Code: firstNonEmpty(r.Code.String(), r.Dane.String()),
	}
}

func mapCarrier(r rawCarrier) domain.Carrier {
	return domain.Carrier{ID: r.ID.String(), Name: r.Name.String(), Code: r.Code.String()}
}

func mapQuote(r rawQuote) domain.FreightQuote {
	price := r.Price.Float64()
	if price == 0 {
		price = r.Cost.Float64()
	}
	return domain.FreightQuote{
		CarrierID: r.CarrierID.String(), CarrierName: firstNonEmpty(r.CarrierName.String(), r.Name.String()),
		Price: price, Currency: firstNonEmpty(r.Currency.String(), "CLP"),
		ETA: firstNonEmpty(r.ETA.String(), r.Delivery.String()),
	}
}

func mapOrder(r rawOrder) domain.Order {
	id := r.ID.String()
	if id == "" {
		id = r.OrderID.String()
	}
	customer := domain.Customer{
		Name: r.Name.String(), Surname: r.Surname.String(), Phone: r.Phone.String(),
		Email:   firstNonEmpty(r.Email.String(), r.ClientEmail.String()),
		Address: firstNonEmpty(r.Address.String(), r.Direction.String()),
		City:    r.City.String(), Department: r.State.String(), DNI: r.DNI.String(), DNIType: r.DNIType.String(),
	}
	if len(r.Customer) > 0 && !isNull(r.Customer) {
		var aux struct {
			Name    flexString `json:"name"`
			Surname flexString `json:"surname"`
			Phone   flexString `json:"phone"`
			Email   flexString `json:"email"`
			Address flexString `json:"dir"`
			City    flexString `json:"city"`
		}
		if json.Unmarshal(r.Customer, &aux) == nil {
			customer.Name = firstNonEmpty(customer.Name, aux.Name.String())
			customer.Surname = firstNonEmpty(customer.Surname, aux.Surname.String())
			customer.Phone = firstNonEmpty(customer.Phone, aux.Phone.String())
			customer.Email = firstNonEmpty(customer.Email, aux.Email.String())
			customer.Address = firstNonEmpty(customer.Address, aux.Address.String())
			customer.City = firstNonEmpty(customer.City, aux.City.String())
		}
	}
	details := r.Details
	if len(details) == 0 {
		details = r.Products
	}
	items := make([]domain.OrderItem, 0, len(details))
	var total float64
	for _, d := range details {
		var sku, productID, itemName string
		var prod struct {
			ID   flexString `json:"id"`
			SKU  flexString `json:"sku"`
			Name flexString `json:"name"`
		}
		if json.Unmarshal(d.Product, &prod) == nil {
			productID, sku, itemName = prod.ID.String(), prod.SKU.String(), prod.Name.String()
		}
		if sku == "" {
			sku = d.SKU.String()
		}
		price := d.Price.Float64()
		qty := d.Quantity.Int()
		total += price * float64(qty)
		items = append(items, domain.OrderItem{
			ProductID: productID, SKU: sku, Name: itemName, Quantity: qty, UnitPrice: price, Cost: price,
		})
	}
	return domain.Order{
		DropiOrderID: id, ShopOrderID: r.ShopOrderID.String(), Status: firstNonEmpty(r.Status.String(), "PENDIENTE"),
		Customer: customer, Items: items, Total: total, CollectionType: r.Collection.String(),
		Guide:       firstNonEmpty(r.Guide.String(), r.NumGuide.String()),
		TrackingURL: firstNonEmpty(r.TrackingURL.String(), r.Tracking.String()),
		CreatedAt:   parseTime(r.CreatedAt.String()), UpdatedAt: parseTime(r.CreatedAt.String()),
	}
}

// ParseWebhook convierte la notificación de Dropi en un evento de dominio.
func ParseWebhook(body []byte) (domain.WebhookEvent, error) {
	var w struct {
		ID           flexString `json:"id"`
		OrderID      flexString `json:"order_id"`
		DropiOrderID flexString `json:"dropi_order_id"`
		ShopOrderID  flexString `json:"shop_order_id"`
		ShopID       flexString `json:"shop_id"`
		Status       flexString `json:"status"`
		Guide        flexString `json:"guide"`
		NumGuide     flexString `json:"num_guide"`
		TrackingURL  flexString `json:"tracking_url"`
		Tracking     flexString `json:"tracking"`
	}
	if err := json.Unmarshal(body, &w); err != nil {
		return domain.WebhookEvent{}, err
	}
	return domain.WebhookEvent{
		DropiOrderID: firstNonEmpty(w.DropiOrderID.String(), w.OrderID.String(), w.ID.String()),
		ShopOrderID:  firstNonEmpty(w.ShopOrderID.String(), w.ShopID.String()),
		Status:       w.Status.String(),
		Guide:        firstNonEmpty(w.Guide.String(), w.NumGuide.String()),
		TrackingURL:  firstNonEmpty(w.TrackingURL.String(), w.Tracking.String()),
		Raw:          body,
	}, nil
}

func parseTime(v string) (t time.Time) {
	if strings.TrimSpace(v) == "" {
		return time.Time{}
	}
	for _, layout := range []string{time.RFC3339, "2006-01-02 15:04:05", "2006-01-02"} {
		if parsed, err := time.Parse(layout, v); err == nil {
			return parsed
		}
	}
	return time.Time{}
}

func isVideoURL(u string) bool {
	lower := strings.ToLower(strings.TrimSpace(u))
	base := lower
	if i := strings.IndexAny(base, "?#"); i >= 0 {
		base = base[:i]
	}
	for _, ext := range []string{".mp4", ".webm", ".mov", ".m4v", ".m3u8"} {
		if strings.HasSuffix(base, ext) {
			return true
		}
	}
	for _, host := range []string{"youtube.com/", "youtu.be/", "vimeo.com/"} {
		if strings.Contains(lower, host) {
			return true
		}
	}
	return false
}

func splitMedia(media, extraVideos []string) (images, videos []string) {
	seenImg := make(map[string]struct{})
	seenVid := make(map[string]struct{})
	addVid := func(u string) {
		u = strings.TrimSpace(u)
		if u == "" {
			return
		}
		if _, ok := seenVid[u]; !ok {
			seenVid[u] = struct{}{}
			videos = append(videos, u)
		}
	}
	for _, u := range media {
		u = strings.TrimSpace(u)
		if u == "" {
			continue
		}
		if isVideoURL(u) {
			addVid(u)
			continue
		}
		if _, ok := seenImg[u]; !ok {
			seenImg[u] = struct{}{}
			images = append(images, u)
		}
	}
	for _, u := range extraVideos {
		addVid(u)
	}
	return images, videos
}
