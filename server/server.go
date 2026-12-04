package main

import (
	"bytes"
	"encoding/json"
	"io"
	"io/fs"
	"log/slog"
	"net/http"
	"path"
	"strings"
	"time"

	"careergame/ratelimit"
)

const frontNotBuiltMsg = "Фронт не собран: выполни make build-web или открой http://localhost:5173"

// newServer собирает все маршруты и middleware. staticFS — корень сборки фронта
// (index.html, assets/…): в main это web.Dist(), в тестах fstest.MapFS.
func newServer(cfg config, staticFS fs.FS) http.Handler {
	logger := cfg.Logger
	if logger == nil {
		logger = slog.Default()
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", handleHealthz)
	mux.Handle("POST /api/ask", newAskHandler(cfg, logger))
	mux.HandleFunc("/api/ask", handleAskMethodNotAllowed) // остальные методы — 405
	mux.HandleFunc("/api/", handleAPINotFound)
	// Не "GET /": такой паттерн конфликтует с "/api/" (у каждого свой более узкий признак),
	// поэтому метод проверяет сам staticHandler.
	mux.Handle("/", staticHandler(staticFS))

	return logRequests(logger, securityHeaders(mux))
}

// newAskHandler собирает обработчик /api/ask, подставляя значения по умолчанию вместо нулей в cfg.
func newAskHandler(cfg config, logger *slog.Logger) *askHandler {
	builder := cfg.Prompts
	if builder == nil {
		builder, _ = defaultPrompts() // ошибку main уже записал в лог; nil → 503
	}
	timeout := cfg.AITimeout
	if timeout <= 0 {
		timeout = defaultAITimeout
	}
	perSession, perIP := cfg.RateLimitSession, cfg.RateLimitIP
	if perSession <= 0 {
		perSession = defaultRateSession
	}
	if perIP <= 0 {
		perIP = defaultRateIPPerHour
	}
	return &askHandler{
		prompts:        builder,
		provider:       cfg.Provider,
		limiter:        ratelimit.New(),
		sessionRule:    ratelimit.Rule{Limit: perSession, Per: time.Hour},
		ipRule:         ratelimit.Rule{Limit: perIP, Per: time.Hour},
		trustedProxies: cfg.TrustedProxies,
		timeout:        timeout,
		logger:         logger,
	}
}

func handleHealthz(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func handleAPINotFound(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// staticHandler отдаёт файл из сборки фронта, а для остальных путей — index.html (SPA-фолбэк).
// Отсутствующий файл в /assets/ — 404, а не index.html: иначе браузер получит HTML вместо JS/CSS.
// Если index.html нет (фронт не собран) — 503 с подсказкой.
func staticHandler(fsys fs.FS) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, http.StatusText(http.StatusMethodNotAllowed), http.StatusMethodNotAllowed)
			return
		}

		name := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
		if name == "" {
			name = "index.html"
		}
		if serveFile(w, r, fsys, name) {
			return
		}
		if name == "assets" || strings.HasPrefix(name, "assets/") {
			http.NotFound(w, r)
			return
		}
		if !serveFile(w, r, fsys, "index.html") {
			http.Error(w, frontNotBuiltMsg, http.StatusServiceUnavailable)
		}
	}
}

// serveFile отдаёт обычный файл name из fsys. false — файла нет (или это каталог), ничего не записано.
func serveFile(w http.ResponseWriter, r *http.Request, fsys fs.FS, name string) bool {
	if !fs.ValidPath(name) {
		return false
	}
	f, err := fsys.Open(name)
	if err != nil {
		return false
	}
	defer f.Close()

	info, err := f.Stat()
	if err != nil || info.IsDir() {
		return false
	}

	content, ok := f.(io.ReadSeeker)
	if !ok {
		data, err := io.ReadAll(f)
		if err != nil {
			return false
		}
		content = bytes.NewReader(data)
	}

	if cc := cacheControl(name); cc != "" {
		w.Header().Set("Cache-Control", cc)
	}
	http.ServeContent(w, r, info.Name(), info.ModTime(), content)
	return true
}

// cacheControl: у файлов из assets/ хеш в имени, их можно кешировать навсегда;
// index.html браузер должен перепроверять, чтобы после деплоя подхватить новые хеши.
func cacheControl(name string) string {
	switch {
	case name == "index.html":
		return "no-cache"
	case strings.HasPrefix(name, "assets/"):
		return "public, max-age=31536000, immutable"
	default:
		return ""
	}
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		next.ServeHTTP(w, r)
	})
}

// logRequests пишет в лог метод, путь, статус и латентность.
// Тела запросов и ответов, query-строка, IP и заголовки не логируются никогда: там могут быть ответы игрока.
func logRequests(logger *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w}
		next.ServeHTTP(rec, r)
		logger.LogAttrs(r.Context(), slog.LevelInfo, "request",
			slog.String("method", r.Method),
			slog.String("path", r.URL.Path),
			slog.Int("status", rec.status()),
			slog.Float64("duration_ms", float64(time.Since(start).Microseconds())/1000),
		)
	})
}

// statusRecorder запоминает код ответа для лога.
type statusRecorder struct {
	http.ResponseWriter
	code int
}

func (r *statusRecorder) WriteHeader(code int) {
	if r.code == 0 && code >= 200 {
		r.code = code
	}
	r.ResponseWriter.WriteHeader(code)
}

func (r *statusRecorder) Write(b []byte) (int, error) {
	if r.code == 0 {
		r.code = http.StatusOK
	}
	return r.ResponseWriter.Write(b)
}

// Unwrap нужен http.ResponseController (Flush и дедлайны).
func (r *statusRecorder) Unwrap() http.ResponseWriter {
	return r.ResponseWriter
}

func (r *statusRecorder) status() int {
	if r.code == 0 {
		return http.StatusOK
	}
	return r.code
}
