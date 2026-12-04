// Сервер карьерной игры: отдаёт собранный фронт и /healthz, позже — POST /api/ask (T-16).
package main

import (
	"context"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"careergame/web"
)

const (
	defaultPort     = "8080"
	shutdownTimeout = 10 * time.Second
)

// config — настройки сервера из окружения. T-16 добавит сюда провайдера ИИ и лимиты.
type config struct {
	Port   string
	Logger *slog.Logger
}

// loadConfig читает настройки через getenv (в main это os.Getenv), чтобы их можно было тестировать.
func loadConfig(getenv func(string) string) config {
	port := getenv("PORT")
	if port == "" {
		port = defaultPort
	}
	return config{Port: port}
}

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	cfg := loadConfig(os.Getenv)
	cfg.Logger = logger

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
