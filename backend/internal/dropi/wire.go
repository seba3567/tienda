package dropi

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
)

// Las respuestas de Dropi varían entre cuentas: ids numéricos o string,
// precios número o texto, imágenes como array de string u objetos.
// Estos tipos tolerantes evitan que un cambio menor rompa el backend.

type flexString string

func (f *flexString) UnmarshalJSON(b []byte) error {
	if isNull(b) {
		*f = ""
		return nil
	}
	var s string
	if err := json.Unmarshal(b, &s); err == nil {
		*f = flexString(s)
		return nil
	}
	var n json.Number
	if err := json.Unmarshal(b, &n); err == nil {
		*f = flexString(n.String())
		return nil
	}
	var v any
	if err := json.Unmarshal(b, &v); err == nil {
		*f = flexString(fmt.Sprint(v))
		return nil
	}
	*f = ""
	return nil
}

func (f flexString) String() string { return string(f) }

type flexFloat float64

func (f *flexFloat) UnmarshalJSON(b []byte) error {
	if isNull(b) {
		*f = 0
		return nil
	}
	var n json.Number
	if err := json.Unmarshal(b, &n); err == nil {
		if v, err := strconv.ParseFloat(n.String(), 64); err == nil {
			*f = flexFloat(v)
			return nil
		}
	}
	var s string
	if err := json.Unmarshal(b, &s); err == nil {
		s = strings.NewReplacer("$", "", " ", "", "COP", "", "CLP", "").Replace(s)
		s = strings.ReplaceAll(s, ",", "")
		// Dropi suele enviar precios colombianos como "45.000" (miles),
		// pero "45000.50" sí es decimal. Solo quitamos el punto cuando
		// tiene tres cifras después o cuando hay más de un punto.
		parts := strings.Split(s, ".")
		if strings.Count(s, ".") > 1 || (len(parts) == 2 && len(parts[1]) == 3) {
			s = strings.ReplaceAll(s, ".", "")
		}
		if v, err := strconv.ParseFloat(s, 64); err == nil {
			*f = flexFloat(v)
			return nil
		}
	}
	*f = 0
	return nil
}

func (f flexFloat) Float64() float64 { return float64(f) }

type flexInt int64

func (f *flexInt) UnmarshalJSON(b []byte) error {
	if isNull(b) {
		*f = 0
		return nil
	}
	var n json.Number
	if err := json.Unmarshal(b, &n); err == nil {
		if v, err := strconv.ParseFloat(n.String(), 64); err == nil {
			*f = flexInt(v)
			return nil
		}
	}
	var s string
	if err := json.Unmarshal(b, &s); err == nil {
		s = strings.NewReplacer(",", "", " ", "").Replace(s)
		if v, err := strconv.ParseFloat(s, 64); err == nil {
			*f = flexInt(v)
			return nil
		}
	}
	*f = 0
	return nil
}

func (f flexInt) Int() int { return int(f) }

type flexStrings []string

func (f *flexStrings) UnmarshalJSON(b []byte) error {
	if isNull(b) {
		*f = nil
		return nil
	}
	var arr []json.RawMessage
	if err := json.Unmarshal(b, &arr); err == nil {
		out := make([]string, 0, len(arr))
		for _, raw := range arr {
			var s string
			if json.Unmarshal(raw, &s) == nil {
				if s != "" {
					out = append(out, s)
				}
				continue
			}
			var obj map[string]json.RawMessage
			if json.Unmarshal(raw, &obj) == nil {
				for _, key := range []string{"url", "urlS3", "src", "image", "path", "image_url", "video_url"} {
					if v, ok := obj[key]; ok {
						var u string
						if json.Unmarshal(v, &u) == nil && u != "" {
							out = append(out, u)
							break
						}
					}
				}
			}
		}
		*f = out
		return nil
	}
	var s string
	if json.Unmarshal(b, &s) == nil && s != "" {
		*f = []string{s}
	} else {
		*f = nil
	}
	return nil
}

type flexCategory struct {
	ID   flexString
	Name flexString
}

func (c *flexCategory) UnmarshalJSON(b []byte) error {
	var s string
	if json.Unmarshal(b, &s) == nil {
		c.Name = flexString(s)
		return nil
	}
	var aux struct {
		ID   flexString `json:"id"`
		Name flexString `json:"name"`
	}
	if err := json.Unmarshal(b, &aux); err != nil {
		return nil
	}
	c.ID, c.Name = aux.ID, aux.Name
	return nil
}

func isNull(b []byte) bool { return len(b) == 0 || bytes.Equal(bytes.TrimSpace(b), []byte("null")) }

// envelope es la forma habitual de respuesta de Dropi:
// { "isSuccess": true, "status": 200, "objects": ... }
type envelope struct {
	IsSuccess *bool           `json:"isSuccess"`
	Success   *bool           `json:"success"`
	Status    int             `json:"status"`
	Message   string          `json:"message"`
	Objects   json.RawMessage `json:"objects"`
	Data      json.RawMessage `json:"data"`
	Object    json.RawMessage `json:"object"`
	Result    json.RawMessage `json:"result"`
}

func payload(body []byte) ([]byte, error) {
	var e envelope
	if err := json.Unmarshal(body, &e); err != nil {
		return body, nil // respuestas que son directamente un array
	}
	if e.IsSuccess != nil && !*e.IsSuccess {
		return nil, fmt.Errorf("dropi: %s", firstNonEmpty(e.Message, "respuesta fallida"))
	}
	if e.Success != nil && !*e.Success {
		return nil, fmt.Errorf("dropi: %s", firstNonEmpty(e.Message, "respuesta fallida"))
	}
	for _, raw := range []json.RawMessage{e.Objects, e.Data, e.Object, e.Result} {
		if len(raw) > 0 && !isNull(raw) {
			return raw, nil
		}
	}
	return body, nil
}

func decode(body []byte, out any) error {
	p, err := payload(body)
	if err != nil {
		return err
	}
	if err := json.Unmarshal(p, out); err == nil {
		return nil
	}
	return json.Unmarshal(body, out)
}

func decodeList[T any](body []byte) ([]T, error) {
	p, err := payload(body)
	if err != nil {
		return nil, err
	}
	var list []T
	if err := json.Unmarshal(p, &list); err == nil {
		return list, nil
	}
	var wrapper struct {
		Data     []T `json:"data"`
		Items    []T `json:"items"`
		Products []T `json:"products"`
		Objects  []T `json:"objects"`
		Rows     []T `json:"rows"`
	}
	if err := json.Unmarshal(p, &wrapper); err == nil {
		for _, candidate := range [][]T{wrapper.Data, wrapper.Items, wrapper.Products, wrapper.Objects, wrapper.Rows} {
			if len(candidate) > 0 {
				return candidate, nil
			}
		}
	}
	var single T
	if err := json.Unmarshal(p, &single); err == nil {
		return []T{single}, nil
	}
	return nil, fmt.Errorf("dropi: no se pudo decodificar una lista (%s)", truncate(string(p), 120))
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}

func truncate(s string, n int) string {
	s = strings.Join(strings.Fields(s), " ")
	if len(s) > n {
		return s[:n] + "..."
	}
	return s
}
