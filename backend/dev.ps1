$ErrorActionPreference = "Stop"

if (-not (Test-Path .env)) {
  Copy-Item .env.example .env
  Write-Host "Creado .env desde .env.example"
}

Write-Host "Preparando MariaDB local..."
go run ./cmd/dbinit

Write-Host "Iniciando API + landing con recarga automática..."
air
