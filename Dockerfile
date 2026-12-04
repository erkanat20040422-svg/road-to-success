# syntax=docker/dockerfile:1

# 1. Фронт: Vite собирает в ../server/web/dist (см. web/vite.config.ts).
FROM node:22-alpine AS web
WORKDIR /src
COPY web/package.json web/package-lock.json web/
RUN npm --prefix web ci --no-audit --no-fund
COPY shared shared
COPY web web
RUN mkdir -p server/web/dist && npm --prefix web run build

# 2. Сервер: встраивает фронт и данные из shared/ через go:embed.
FROM golang:1.23-alpine AS server
WORKDIR /src/server
COPY server/go.mod ./
COPY server ./
COPY shared /src/shared
RUN mkdir -p content && cp /src/shared/*.json content/
COPY --from=web /src/server/web/dist ./web/dist
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/server .

# 3. Рантайм: только бинарь, без shell, от непривилегированного пользователя.
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=server /out/server /server
ENV PORT=8080
EXPOSE 8080
USER nonroot:nonroot
ENTRYPOINT ["/server"]
