package dropi

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"dropi-api/internal/domain"
)

// DemoClient permite desarrollar y probar todo el sistema sin token de Dropi.
// Sustituye las llamadas HTTP por datos deterministas en memoria.
type DemoClient struct {
	mu     sync.Mutex
	orders map[string]domain.Order
}

func NewDemoClient() *DemoClient {
	return &DemoClient{orders: make(map[string]domain.Order)}
}

func demoProducts() []domain.Product {
	base := []struct {
		id, name, category, desc string
		cost, sale               float64
		stock                    int
	}{
		{"1001", "Set de 5 bandas de resistencia con asas", "deporte", "Cinco niveles de resistencia para entrenar en casa: piernas, glúteos, brazos y espalda. Incluye anclaje para puerta y bolso de transporte.", 6990, 12990, 48},
		{"1002", "Botella térmica deportiva 1 litro", "deporte", "Acero inoxidable de doble pared: mantiene el frío 24 h y el calor 12 h. Tapa antiderrames, ideal para gimnasio y trabajo.", 8990, 15990, 36},
		{"1003", "Mat de yoga antideslizante 6 mm", "deporte", "Superficie antideslizante y amortiguación de 6 mm para yoga, pilates y estiramientos. Liviano y fácil de enrollar.", 9990, 17990, 29},
		{"1013", "Cuerda para saltar con contador digital", "deporte", "Cable de acero recubierto con mangos ergonómicos y pantalla LCD que cuenta saltos, tiempo y calorías.", 5990, 11990, 44},
		{"1014", "Rodillo de espuma masajeador muscular", "deporte", "Foam roller de alta densidad con relieve para liberar tensión muscular, mejorar recuperación y flexibilidad.", 10990, 19990, 32},
		{"1021", "Pistola de masaje muscular percusiva", "deporte", "6 niveles de intensidad y 4 cabezales intercambiables para recuperación profunda post-entrenamiento. Batería USB-C silenciosa.", 21990, 39990, 24},

		{"1004", "Compresor de aire portátil 12V digital", "autos", "Infla neumáticos de auto, moto y bicicleta en minutos. Pantalla digital, apagado automático y luz LED. Se conecta al encendedor del auto.", 19990, 34990, 22},
		{"1005", "Aspiradora inalámbrica para auto", "autos", "Potente succión para mantener tu auto limpio. Recargable, con boquillas para rincones y filtro lavable.", 14990, 26990, 31},
		{"1006", "Cámara para auto Full HD con visión nocturna", "autos", "Graba tu trayecto en 1080p con visión nocturna, sensor de impacto y soporte con ventosa. Protege tu auto ante cualquier incidente.", 24990, 42990, 17},
		{"1015", "Soporte magnético para celular en auto", "autos", "Imán de neodimio ultrapotente con pinza antideslizante para rejilla de ventilación. Giro 360° con una sola mano.", 5490, 10990, 65},
		{"1016", "Arrancador de batería portátil 12V", "autos", "Enciende tu auto en segundos sin depender de otro vehículo. Incluye pinzas inteligentes, linterna LED y salidas USB.", 29990, 54990, 15},
		{"1022", "Organizador plegable para maletero de auto", "autos", "Tela Oxford impermeable con 3 compartimentos reforzados, bolsillos laterales y correas antideslizantes para mantener tu maletero en orden.", 11990, 21990, 42},

		{"1007", "Set de 10 organizadores herméticos de cocina", "menaje", "Contenedores apilables con tapa hermética para ordenar despensa y refrigerador. Libres de BPA y aptos para lavavajillas.", 12990, 22990, 40},
		{"1008", "Licuadora portátil recargable", "menaje", "Prepara batidos donde quieras. Batería USB, 6 aspas de acero inoxidable y vaso de 380 ml sin BPA.", 15990, 27990, 27},
		{"1009", "Freidora de aire digital 4 litros", "menaje", "Cocina con hasta 90% menos aceite. Panel digital, 8 programas y canasta antiadherente fácil de limpiar.", 39990, 69990, 14},
		{"1017", "Báscula digital de cocina 5 kg", "menaje", "Plataforma de acero inoxidable, precisión de 1 gramo, función tara y pantalla retroiluminada para recetas exactas.", 6990, 13990, 51},
		{"1018", "Espumador de leche eléctrico recargable", "menaje", "Prepara café tipo cafetería en 20 segundos. 3 velocidades, batidor de acero inoxidable y carga USB.", 7990, 14990, 38},
		{"1023", "Picador de verduras multifunción 12 en 1", "menaje", "Cuchillas de acero inoxidable intercambiables para cortar en cubos, tiras y rodajas en segundos con contenedor recolector.", 10990, 19990, 46},

		{"1010", "Audífonos bluetooth inalámbricos con estuche", "tecnologia", "Bluetooth 5.3, cancelación de ruido en llamadas y hasta 20 horas de autonomía con el estuche de carga.", 14990, 24990, 52},
		{"1011", "Smartwatch deportivo con monitor cardíaco", "tecnologia", "Pantalla táctil, monitor de ritmo cardíaco y sueño, modos deportivos y notificaciones. Resistente al agua IP67.", 19990, 34990, 33},
		{"1012", "Cargador inalámbrico rápido 15W", "tecnologia", "Carga tu teléfono sin cables. 15 W de potencia, compatible con iPhone y Android con carga inalámbrica Qi.", 9990, 17990, 60},
		{"1019", "Power Bank 20.000 mAh carga rápida", "tecnologia", "Hasta 4 cargas completas para tu smartphone. Salida USB-C PD 22.5W, pantalla porcentual y protección inteligente.", 15990, 28990, 41},
		{"1020", "Parlante Bluetooth resistente al agua IPX6", "tecnologia", "Sonido potente con bajos profundos, 12 horas de batería y diseño resistente a salpicaduras para exterior o ducha.", 13990, 25990, 37},
		{"1024", "Mini proyector portátil HD WiFi", "tecnologia", "Proyecta hasta 120 pulgadas en cualquier muro. Compatible con HDMI, USB y duplicación inalámbrica desde celular o notebook.", 42990, 74990, 12},

		{"1025", "Lámpara de mesa LED táctil recargable", "hogar", "Diseño minimalista metálico con 3 temperaturas de luz regulables por toque y hasta 18 horas de autonomía inalámbrica.", 11990, 21990, 38},
		{"1026", "Humidificador ultrasónico con luz cálida", "hogar", "Mejora la humedad del dormitorio u oficina de forma silenciosa. Depósito de 500 ml, apagado automático y difusor de aromas.", 12990, 23990, 34},
		{"1027", "Set de 2 luces LED con sensor de movimiento", "hogar", "Iluminación automática para clósets, cocina o escaleras. Instalación magnética sin cables y recarga rápida por USB-C.", 7990, 14990, 58},
		{"1028", "Organizador de escritorio giratorio 360°", "hogar", "Compartimentos modulares de alta resistencia para mantener papelería, cables y accesorios siempre ordenados.", 6990, 13990, 49},
		{"1029", "Dispensador automático de jabón con sensor", "hogar", "Espuma instantánea sin contacto para baño o cocina. Recargable por USB, resistente al agua IPX4 y ahorro de jabón.", 10990, 19990, 31},
		{"1030", "Plancha a vapor vertical portátil", "hogar", "Elimina arrugas en 30 segundos sin tabla de planchar. Compacta para viajes, apta para algodón, lino y prendas delicadas.", 18990, 33990, 23},

		{"1031", "Cepillo secador voluminizador 3 en 1", "belleza", "Seca, alisa y da volumen en un solo paso con tecnología iónica anti-frizz y 3 niveles de temperatura.", 15990, 28990, 29},
		{"1032", "Masajeador facial sónico limpiador", "belleza", "Cerdas de silicona médica con vibración sónica para limpieza profunda de poros y absorción de sérums. Resistente al agua.", 8990, 16990, 45},
		{"1033", "Recortadora de barba y cabello inalámbrica", "belleza", "Cuchillas de acero autoafilables en T, 4 peines guía y batería de larga duración con pantalla LED de carga.", 13990, 24990, 36},
		{"1034", "Espejo de maquillaje LED táctil con aumento", "belleza", "Iluminación natural regulable en 3 tonos, base organizadora y giro 180° para rutina diaria perfecta.", 11990, 21990, 33},
		{"1035", "Rizador de pestañas térmico recargable", "belleza", "Calentamiento rápido en 10 segundos con control de temperatura seguro para un rizado duradero sin dañar pestañas.", 7990, 14990, 52},
		{"1036", "Organizador giratorio de cosméticos acrílico", "belleza", "Bandejas ajustables en altura con rotación 360° para ordenar perfumes, cremas y maquillaje en poco espacio.", 10990, 19990, 40},

		{"1037", "Fuente de agua automática para mascotas 2.5L", "mascotas", "Flujo continuo con triple filtro de carbón activado que mantiene el agua fresca y oxigenada todo el día. Bomba ultrasilenciosa.", 16990, 29990, 26},
		{"1038", "Cepillo quitapelo a vapor para perros y gatos", "mascotas", "Suaviza el pelaje y retira pelo muerto sin tirones gracias a su bruma suave de agua. Recargable por USB.", 6990, 13990, 61},
		{"1039", "Cama ortopédica antiestrés lavable", "mascotas", "Bordes acolchados de felpa ultrasuave que brindan soporte cervical y base antideslizante impermeable.", 17990, 32990, 21},
		{"1040", "Correa retráctil reflectante 5 metros", "mascotas", "Sistema de freno con un botón, mango ergonómico antideslizante y cinta reflectante para paseos nocturnos seguros.", 8990, 16990, 47},
		{"1041", "Comedero lento interactivo antiansiedad", "mascotas", "Diseño laberinto que reduce la velocidad al comer hasta 5 veces, evitando indigestión y estimulando la mente.", 5990, 11990, 55},
		{"1042", "Mochila transportadora panorámica para mascotas", "mascotas", "Ventana transparente con 9 respiraderos laterales, correa interior de seguridad y espalda acolchada.", 21990, 38990, 18},

		{"1043", "Destornillador eléctrico recargable con 24 puntas", "herramientas", "Torque preciso con luz LED frontal, giro reversible y estuche rígido magnético para reparaciones en casa.", 16990, 29990, 34},
		{"1044", "Linterna táctica LED recargable zoom 1000 lm", "herramientas", "Cuerpo de aluminio resistente al agua IPX5, 5 modos de luz, foco telescópico y carga rápida por USB-C.", 9990, 18990, 50},
		{"1045", "Multiherramienta plegable 15 en 1 acero inoxidable", "herramientas", "Alicate, navaja, sierra, destornilladores y abrelatas en un solo cuerpo compacto con funda para cinturón.", 11990, 21990, 39},
		{"1046", "Nivel láser autonivelante con trípode", "herramientas", "Proyección de líneas horizontales y verticales de alta precisión para instalar cuadros, repisas y muebles sin errores.", 22990, 39990, 19},
		{"1047", "Cinta métrica digital láser 40 metros", "herramientas", "Mide distancias, áreas y volúmenes con precisión milimétrica en segundos. Pantalla retroiluminada y memoria.", 17990, 31990, 27},
		{"1048", "Foco solar LED exterior con sensor de movimiento", "herramientas", "120 LEDs de alta potencia con panel solar independiente, resistente a lluvia IP65 y control remoto.", 12990, 23990, 43},
	}
	categoryIDs := map[string]string{
		"deporte": "cat-1", "autos": "cat-2", "menaje": "cat-3", "tecnologia": "cat-4",
		"hogar": "cat-5", "belleza": "cat-6", "mascotas": "cat-7", "herramientas": "cat-8",
	}
	out := make([]domain.Product, 0, len(base))
	for i, b := range base {
		out = append(out, domain.Product{
			ID: b.id, SKU: "DM-" + b.id, Name: b.name, Description: b.desc,
			Price: b.cost, CompareAtPrice: b.sale, Currency: "CLP", Stock: b.stock,
			Images:     []string{"/assets/products/" + b.id + ".avif"},
			CategoryID: categoryIDs[b.category], CategoryName: b.category,
			Variants: []domain.Variant{{ID: "v-" + b.id, SKU: "DM-" + b.id, Name: "Única", Price: b.cost, Stock: b.stock}},
			Active:   true, Favorite: i%3 == 0, UpdatedAt: time.Now().Add(-time.Duration(i) * time.Hour),
		})
	}
	return out
}

func (d *DemoClient) ListProducts(_ context.Context, pageSize int) ([]domain.Product, error) {
	return demoProducts(), nil
}

func (d *DemoClient) GetProduct(_ context.Context, id string) (*domain.Product, error) {
	for _, p := range demoProducts() {
		if p.ID == id || p.SKU == id {
			return &p, nil
		}
	}
	return nil, fmt.Errorf("producto demo %q no encontrado", id)
}

func (d *DemoClient) Recommended(_ context.Context, _ map[string]any) ([]domain.Product, error) {
	all := demoProducts()
	return all[:4], nil
}

func (d *DemoClient) Favorites(_ context.Context, _ map[string]any) ([]domain.Product, error) {
	return d.Recommended(context.Background(), nil)
}

func (d *DemoClient) ListCategories(_ context.Context) ([]domain.Category, error) {
	return []domain.Category{
		{ID: "cat-1", Name: "deporte"},
		{ID: "cat-2", Name: "autos"},
		{ID: "cat-3", Name: "menaje"},
		{ID: "cat-4", Name: "tecnologia"},
		{ID: "cat-5", Name: "hogar"},
		{ID: "cat-6", Name: "belleza"},
		{ID: "cat-7", Name: "mascotas"},
		{ID: "cat-8", Name: "herramientas"},
	}, nil
}

func (d *DemoClient) ListDepartments(_ context.Context) ([]domain.Category, error) {
	return []domain.Category{{ID: "13", Name: "Región Metropolitana"}, {ID: "05", Name: "Valparaíso"}, {ID: "08", Name: "Biobío"}, {ID: "04", Name: "Coquimbo"}, {ID: "02", Name: "Antofagasta"}}, nil
}

func (d *DemoClient) ListCities(_ context.Context) ([]domain.City, error) {
	return []domain.City{
		{ID: "1", Name: "Santiago", Department: "Región Metropolitana", DepartmentID: "13", Code: "13101"},
		{ID: "2", Name: "Providencia", Department: "Región Metropolitana", DepartmentID: "13", Code: "13123"},
		{ID: "3", Name: "Las Condes", Department: "Región Metropolitana", DepartmentID: "13", Code: "13114"},
		{ID: "4", Name: "Maipú", Department: "Región Metropolitana", DepartmentID: "13", Code: "13119"},
		{ID: "5", Name: "Puente Alto", Department: "Región Metropolitana", DepartmentID: "13", Code: "13201"},
		{ID: "6", Name: "Valparaíso", Department: "Valparaíso", DepartmentID: "05", Code: "05101"},
		{ID: "7", Name: "Viña del Mar", Department: "Valparaíso", DepartmentID: "05", Code: "05109"},
		{ID: "8", Name: "Concepción", Department: "Biobío", DepartmentID: "08", Code: "08101"},
		{ID: "9", Name: "La Serena", Department: "Coquimbo", DepartmentID: "04", Code: "04101"},
		{ID: "10", Name: "Antofagasta", Department: "Antofagasta", DepartmentID: "02", Code: "02101"},
	}, nil
}

func (d *DemoClient) ListCarriers(_ context.Context) ([]domain.Carrier, error) {
	return []domain.Carrier{{ID: "1", Name: "Chilexpress"}, {ID: "2", Name: "Starken"}, {ID: "3", Name: "Correos de Chile"}}, nil
}

func (d *DemoClient) QuoteFreight(_ context.Context, params map[string]any) ([]domain.FreightQuote, error) {
	city := fmt.Sprint(params["cityId"])
	base := 3990.0
	switch city {
	case "6", "7", "8":
		base = 4990
	case "9", "10":
		base = 6490
	}
	// En Dropi Chile los envíos pagados online (SIN_RECAUDO) tienen flete más bajo.
	if strings.EqualFold(fmt.Sprint(params["rateType"]), "SIN_RECAUDO") || strings.EqualFold(fmt.Sprint(params["rate_type"]), "SIN_RECAUDO") {
		base = float64(int(base*0.85/10) * 10)
	}
	return []domain.FreightQuote{
		{CarrierID: "1", CarrierName: "Chilexpress", Price: base, Currency: "CLP", ETA: "24-48 h"},
		{CarrierID: "2", CarrierName: "Starken", Price: base - 500, Currency: "CLP", ETA: "48-72 h"},
		{CarrierID: "3", CarrierName: "Correos de Chile", Price: base - 700, Currency: "CLP", ETA: "48-96 h"},
	}, nil
}
func (d *DemoClient) CreateOrder(_ context.Context, in CreateOrderInput) (*domain.Order, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	now := time.Now()
	order := domain.Order{
		ID: uuid.NewString(), DropiOrderID: "DR-" + strings.ToUpper(uuid.NewString()[:8]),
		ShopOrderID: in.ShopOrderID, Status: "PENDIENTE", Customer: in.Customer,
		Items: in.Items, CollectionType: in.CollectionType, CreatedAt: now, UpdatedAt: now,
	}
	for _, item := range in.Items {
		order.Total += item.UnitPrice * float64(item.Quantity)
	}
	d.orders[order.DropiOrderID] = order
	return &order, nil
}

func (d *DemoClient) GetOrder(_ context.Context, id string) (*domain.Order, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if order, ok := d.orders[id]; ok {
		return &order, nil
	}
	return nil, fmt.Errorf("orden demo %q no encontrada", id)
}

func (d *DemoClient) GetOrderByGuide(_ context.Context, guide string) (*domain.Order, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	for _, order := range d.orders {
		if strings.EqualFold(order.Guide, guide) {
			return &order, nil
		}
	}
	return nil, fmt.Errorf("guía demo %q no encontrada", guide)
}

func (d *DemoClient) ListOrders(_ context.Context, _ map[string]any) ([]domain.Order, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	out := make([]domain.Order, 0, len(d.orders))
	for _, order := range d.orders {
		out = append(out, order)
	}
	return out, nil
}

func (d *DemoClient) GetLabel(_ context.Context, id string) ([]byte, error) {
	return []byte(demoPDF(fmt.Sprintf("GUÍA DEMO %s", id))), nil
}

func (d *DemoClient) Wallet(_ context.Context, _ map[string]any) ([]byte, error) {
	return json.Marshal(map[string]any{
		"objects": []map[string]any{
			{"id": "W-1", "date": time.Now().AddDate(0, 0, -2).Format("2006-01-02"), "status": "PAGADO", "amount": 184000},
			{"id": "W-2", "date": time.Now().AddDate(0, 0, -5).Format("2006-01-02"), "status": "PENDIENTE", "amount": 96000},
		},
	})
}

func (d *DemoClient) Raw(_ context.Context, method, path string, body any) ([]byte, error) {
	return json.Marshal(map[string]any{"mode": "demo", "method": method, "path": path, "body": body})
}

func demoPDF(title string) string {
	stream := fmt.Sprintf("BT /F1 18 Tf 72 700 Td (%s) Tj ET", title)
	return fmt.Sprintf("%%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"+
		"2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"+
		"3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n"+
		"4 0 obj<</Length %d>>stream\n%s\nendstream endobj\n"+
		"5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\n"+
		"trailer<</Root 1 0 R>>\n%%%%EOF\n", len(stream), stream)
}
