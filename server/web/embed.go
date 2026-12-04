// Package web встраивает собранный фронт в бинарь сервера.
//
// Vite (make build-web) кладёт сборку в server/web/dist. В git лежит только
// dist/.gitkeep, поэтому go build работает и без собранного фронта: тогда
// сервер отвечает 503 на запросы страниц.
package web

import (
	"embed"
	"io/fs"
)

// all: — чтобы попали и файлы, начинающиеся с «_» или «.» (Vite так называет некоторые чанки).
//
//go:embed all:dist
var dist embed.FS

// Dist возвращает содержимое dist/ с корнем в самой папке: index.html, assets/…
func Dist() fs.FS {
	sub, err := fs.Sub(dist, "dist")
	if err != nil {
		// fs.Sub ошибается только на некорректном пути, а «dist» корректен.
		panic(err)
	}
	return sub
}
