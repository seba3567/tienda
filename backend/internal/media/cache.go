// Package media descarga y cachea localmente en disco todas las imágenes
// de productos traídas desde Dropi para que el frontend y el panel admin
// solo consuman assets rápidos desde nuestro propio backend.
package media

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"dropi-api/internal/domain"
)

const (
	PublicPrefix = "/assets/products/cache/"
	maxImageSize = 10 << 20 // 10 MB
)

type Cache struct {
	dir  string
	http *http.Client
	log  *slog.Logger
}

func NewCache(dir string, log *slog.Logger) *Cache {
	if strings.TrimSpace(dir) == "" {
		dir = "./data/media"
	}
	_ = os.MkdirAll(dir, 0o755)
	return &Cache{
		dir:  dir,
		http: &http.Client{Timeout: 12 * time.Second},
		log:  log,
	}
}

func (c *Cache) Dir() string { return c.dir }

// MirrorProducts descarga concurrentemente todas las imágenes externas de un lote
// de productos y reemplaza sus URLs por rutas locales (/assets/products/cache/...).
func (c *Cache) MirrorProducts(ctx context.Context, products []domain.Product) int {
	type job struct {
		pIdx int
		iIdx int
		url  string
	}
	var jobs []job
	for pi := range products {
		for ii, raw := range products[pi].Images {
			if isRemoteURL(raw) {
				jobs = append(jobs, job{pIdx: pi, iIdx: ii, url: raw})
			}
		}
	}
	if len(jobs) == 0 {
		return 0
	}

	const workers = 8
	ch := make(chan job, len(jobs))
	for _, j := range jobs {
		ch <- j
	}
	close(ch)

	var mu sync.Mutex
	mirrored := 0
	var wg sync.WaitGroup
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := range ch {
				localPath, err := c.Ensure(ctx, j.url)
				if err != nil {
					c.log.Debug("no se pudo cachear imagen remota", "url", j.url, "error", err)
					continue
				}
				mu.Lock()
				products[j.pIdx].Images[j.iIdx] = localPath
				mirrored++
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	return mirrored
}

// Ensure garantiza que una URL remota exista en disco y devuelve su ruta pública.
func (c *Cache) Ensure(ctx context.Context, rawURL string) (string, error) {
	if !isRemoteURL(rawURL) {
		return rawURL, nil
	}
	sum := sha256.Sum256([]byte(rawURL))
	hash := hex.EncodeToString(sum[:16])

	// Si ya fue descargada en una sincronización anterior, devolver al instante (0 ms).
	for _, ext := range []string{".avif", ".webp", ".jpg", ".png"} {
		name := hash + ext
		if info, err := os.Stat(filepath.Join(c.dir, name)); err == nil && info.Size() > 0 {
			return PublicPrefix + name, nil
		}
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("User-Agent", "Velkio-MediaSync/1.0")
	resp, err := c.http.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return "", os.ErrNotExist
	}

	ext := extFromResponse(resp.Header.Get("Content-Type"), rawURL)
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxImageSize))
	if err != nil || len(data) == 0 {
		return "", err
	}

	name := hash + ext
	target := filepath.Join(c.dir, name)
	tmp := target + ".tmp"
	if err := os.WriteFile(tmp, data, 0o644); err != nil {
		return "", err
	}
	if err := os.Rename(tmp, target); err != nil {
		_ = os.Remove(tmp)
		return "", err
	}
	return PublicPrefix + name, nil
}

func isRemoteURL(u string) bool {
	return strings.HasPrefix(u, "http://") || strings.HasPrefix(u, "https://")
}

func extFromResponse(ct, rawURL string) string {
	ct = strings.ToLower(ct)
	switch {
	case strings.Contains(ct, "avif"):
		return ".avif"
	case strings.Contains(ct, "webp"):
		return ".webp"
	case strings.Contains(ct, "png"):
		return ".png"
	case strings.Contains(ct, "jpeg"), strings.Contains(ct, "jpg"):
		return ".jpg"
	}
	low := strings.ToLower(rawURL)
	switch {
	case strings.Contains(low, ".avif"):
		return ".avif"
	case strings.Contains(low, ".webp"):
		return ".webp"
	case strings.Contains(low, ".png"):
		return ".png"
	default:
		return ".jpg"
	}
}
