package dropi

import "testing"

func TestDecodeFlexibleEnvelope(t *testing.T) {
	body := []byte(`{"isSuccess":true,"objects":{"data":[{"id":123,"name":"Faja","price":"$45.000","images":[{"url":"https://img.test/1.jpg"}]}]}}`)

	var wrapper struct {
		Data []rawProduct `json:"data"`
	}
	if err := decode(body, &wrapper); err != nil {
		t.Fatal(err)
	}
	if len(wrapper.Data) != 1 {
		t.Fatalf("esperaba 1 producto, got %d", len(wrapper.Data))
	}

	p := mapProduct(wrapper.Data[0])
	if p.ID != "123" {
		t.Errorf("id flexible: esperaba 123, got %q", p.ID)
	}
	if p.Price != 45000 {
		t.Errorf("precio colombiano: esperaba 45000, got %v", p.Price)
	}
	if len(p.Images) != 1 || p.Images[0] != "https://img.test/1.jpg" {
		t.Errorf("imagen desde objeto: got %v", p.Images)
	}
}

func TestDecodeListAcceptsPlainArray(t *testing.T) {
	items, err := decodeList[rawCategory]([]byte(`[{"id":1,"name":"Hogar"},{"id":"2","name":"Salud"}]`))
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 2 || mapCategory(items[0]).Name != "Hogar" || mapCategory(items[1]).ID != "2" {
		t.Fatalf("decodificación inesperada: %+v", items)
	}
}

func TestMapProductSplitsVideos(t *testing.T) {
	body := []byte(`{"id":99,"name":"Demo","price":"$12.990 CLP","gallery":[{"url":"https://cdn.dropi.cl/a.jpg"},{"urlS3":"https://cdn.dropi.cl/demo.mp4"}],"video_url":"https://youtu.be/abc123"}`)
	var raw rawProduct
	if err := decode(body, &raw); err != nil {
		t.Fatal(err)
	}
	p := mapProduct(raw)
	if p.Price != 12990 {
		t.Errorf("esperaba 12990, got %v", p.Price)
	}
	if len(p.Images) != 1 || p.Images[0] != "https://cdn.dropi.cl/a.jpg" {
		t.Errorf("images inesperadas: %v", p.Images)
	}
	if len(p.Videos) != 2 {
		t.Errorf("esperaba 2 videos, got %v", p.Videos)
	}
}
