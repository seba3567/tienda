// dbinit crea la base de datos si no existe. Útil para el MariaDB local.
// Uso: go run ./cmd/dbinit
package main

import (
	"database/sql"
	"fmt"
	"log"
	"os"
	"regexp"

	_ "github.com/go-sql-driver/mysql"
	"github.com/joho/godotenv"
)

func main() {
	_ = godotenv.Load()
	host := env("DB_HOST", "127.0.0.1")
	port := env("DB_PORT", "3306")
	user := env("DB_USER", "root")
	pass := env("DB_PASSWORD", "2001")
	name := regexp.MustCompile(`[^a-zA-Z0-9_]`).ReplaceAllString(env("DB_NAME", "dropi"), "")

	db, err := sql.Open("mysql", fmt.Sprintf("%s:%s@tcp(%s:%s)/?charset=utf8mb4&parseTime=True", user, pass, host, port))
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec("CREATE DATABASE IF NOT EXISTS `" + name + "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"); err != nil {
		log.Fatalf("no se pudo crear la base %s: %v", name, err)
	}
	log.Printf("base de datos %q lista en %s:%s", name, host, port)
}

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}
