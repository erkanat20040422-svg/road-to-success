// Сервер карьерной игры: отдаёт собранный фронт, /healthz и POST /api/ask (docs/api.md).
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"careergame/ai"
	"careergame/prompts"
	"careergame/web"
)

const (
	defaultPort           = "8080"
	shutdownTimeout       = 10 * time.Second
	defaultRateSession    = 40  // запросов в час на сессию
	defaultRateIPPerHour  = 300 // запросов в час на IP
	defaultTrustedProxies = 1   // Railway ставит один прокси
)

// config — настройки сервера.
type config struct {
	Port   string
	Logger *slog.Logger

	// AI — настройки провайдера из окружения; main превращает их в Provider.
	AI ai.Config
	// Provider — языковая модель; nil — ИИ выключен, /api/ask отвечает 503.
	Provider ai.Provider
	// Prompts — сборщик промптов; nil — из встроенных данных server/content.
	Prompts *prompts.Builder
	// AITimeout — сколько ждать провайдера (0 — 20 с).
	AITimeout time.Duration

	RateLimitSession int // 0 — по умолчанию
	RateLimitIP      int // 0 — по умолчанию
	TrustedProxies   int // 0 — X-Forwarded-For не читается

	// Warnings — что в окружении задано неверно и заменено значением по умолчанию. Значения не печатаются.
	Warnings []string
}

// loadConfig читает настройки через getenv (в main это os.Getenv), чтобы их можно было тестировать.
func loadConfig(getenv func(string) string) config {
	cfg := config{
		Port: getenv("PORT"),
		AI: ai.Config{
			Provider: getenv("AI_PROVIDER"),
			APIKey:   getenv("AI_API_KEY"),
			Model:    getenv("AI_MODEL"),
			Effort:   getenv("AI_REASONING_EFFORT"),
		},
	}
	if cfg.Port == "" {
		cfg.Port = defaultPort
	}
	cfg.RateLimitSession = envInt(getenv, "RATE_LIMIT_SESSION", defaultRateSession, 1, &cfg.Warnings)
	cfg.RateLimitIP = envInt(getenv, "RATE_LIMIT_IP_PER_HOUR", defaultRateIPPerHour, 1, &cfg.Warnings)
	cfg.TrustedProxies = envInt(getenv, "TRUSTED_PROXIES", defaultTrustedProxies, 0, &cfg.Warnings)
	return cfg
}

// envInt читает целое ≥ minVal; пусто — def, мусор — def и предупреждение.
func envInt(getenv func(string) string, name string, def, minVal int, warnings *[]string) int {
	raw := strings.TrimSpace(getenv(name))
	if raw == "" {
		return def
	}
	v, err := strconv.Atoi(raw)
	if err != nil || v < minVal {
		*warnings = append(*warnings, fmt.Sprintf("%s: нужно целое число не меньше %d, взято %d", name, minVal, def))
		return def
	}
	return v
}

// aiDisabledReason — почему ИИ выключен, без значений переменных (ключ печатать нельзя).
func aiDisabledReason(err error) string {
	switch {
	case errors.Is(err, ai.ErrNoKey):
		return "AI_API_KEY не задан"
	case errors.Is(err, ai.ErrUnknownProvider):
		return "AI_PROVIDER не openai и не anthropic"
	case errors.Is(err, ai.ErrBadEffort):
		return "AI_REASONING_EFFORT не поддерживается провайдером"
	default:
		return "ошибка настройки"
	}
}

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	cfg := loadConfig(os.Getenv)
	cfg.Logger = logger
	for _, w := range cfg.Warnings {
		logger.Warn("config", "problem", w)
	}
	if p, err := ai.New(cfg.AI); err != nil {
		logger.Warn("ai disabled: /api/ask will answer 503, the game uses fallbacks", "reason", aiDisabledReason(err))
	} else {
		cfg.Provider = p
		logger.Info("ai enabled", "provider", p.Name(), "model", p.Model())
	}
	if _, err := defaultPrompts(); err != nil {
		logger.Error("prompts: embedded content is broken, /api/ask will answer 503", "error", err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	ln, err := net.Listen("tcp", ":"+cfg.Port)
	if err != nil {
		logger.Error("listen failed", "port", cfg.Port, "error", err)
		os.Exit(1)
	}
	logger.Info("listening", "addr", ln.Addr().String())

	if err := serve(ctx, ln, newServer(cfg, web.Dist()), logger); err != nil {
		logger.Error("server failed", "error", err)
		os.Exit(1)
	}
	logger.Info("stopped")
}

// serve обслуживает ln, пока не отменят ctx, затем корректно завершает работу:
// новые соединения не принимаются, начатые запросы дорабатывают до shutdownTimeout.
func serve(ctx context.Context, ln net.Listener, h http.Handler, logger *slog.Logger) error {
	srv := &http.Server{
		Handler:           h,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
		ErrorLog:          slog.NewLogLogger(logger.Handler(), slog.LevelWarn),
	}

	errCh := make(chan error, 1)
	go func() { errCh <- srv.Serve(ln) }()

	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
	}

	logger.Info("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		return err
	}
	if err := <-errCh; !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}
