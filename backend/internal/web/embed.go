// Package web embebe las imágenes de productos demo para servirlas desde la API.
package web

import "embed"

//go:embed products
var Files embed.FS

func Read(name string) ([]byte, error) { return Files.ReadFile(name) }
