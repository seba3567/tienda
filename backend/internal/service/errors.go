package service

import "errors"

// Errores de dominio que el handler traduce a códigos HTTP.
var (
	ErrNotFound     = errors.New("no encontrado")
	ErrValidation   = errors.New("datos inválidos")
	ErrUpstream     = errors.New("error con Dropi")
	ErrUnauthorized = errors.New("no autorizado")
)
