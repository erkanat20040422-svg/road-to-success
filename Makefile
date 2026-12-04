SHELL := /bin/bash
.PHONY: dev dev-web dev-server sync-data build build-web build-server test test-web test-server lint fmt docker

# Фронт (Vite, :5173, проксирует /api на :8080) и сервер (:8080) вместе. Ctrl+C останавливает оба.
dev: sync-data
	@$(MAKE) -j2 dev-server dev-web

dev-web:
	npm --prefix web run dev

dev-server: sync-data
	@set -a; [ -f .env ] && . ./.env; set +a; cd server && go run .

# Канон данных — shared/*.json. Сервер встраивает копию через go:embed (Go не может встроить файлы вне модуля).
sync-data:
	@if ls shared/*.json >/dev/null 2>&1; then mkdir -p server/content && cp shared/*.json server/content/; fi

build: sync-data build-web build-server

# Vite собирает фронт в server/web/dist, оттуда его встраивает сервер.
build-web:
	npm --prefix web ci
	npm --prefix web run build

build-server: sync-data
	cd server && CGO_ENABLED=0 go build -o ../bin/server .

test: test-web test-server

test-web:
	npm --prefix web run test -- --run

test-server: sync-data
	cd server && go test ./...

lint: sync-data
	npm --prefix web run lint
	npm --prefix web run typecheck
	cd server && test -z "$$(gofmt -l .)" && go vet ./...

fmt:
	npm --prefix web run format
	cd server && gofmt -w .

docker:
	docker build -t career-game .
