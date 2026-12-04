package main

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
	"time"
)

const (
	testIndex = "<!doctype html><title>игра</title>"
	testJS    = "console.log('ok')"
)

func builtFS() fstest.MapFS {
	return fstest.MapFS{
		"index.html":           {Data: []byte(testIndex)},
		"assets/index-abc1.js": {Data: []byte(testJS)},
		"favicon.ico":          {Data: []byte("ico")},
	}
}

// emptyFS — как dist без сборки фронта: только .gitkeep.
func emptyFS() fstest.MapFS {
	return fstest.MapFS{".gitkeep": {Data: nil}}
}

func discardLogger() *slog.Logger {
	return slog.New(slog.NewJSONHandler(io.Discard, nil))
}

func do(t *testing.T, h http.Handler, method, target string, body io.Reader) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(method, target, body))
	return rec
}

func assertSecurityHeaders(t *testing.T, rec *httptest.ResponseRecorder) {
	t.Helper()
	if got := rec.Header().Get("X-Content-Type-Options"); got != "nosniff" {
		t.Errorf("X-Content-Type-Options = %q, want nosniff", got)
	}
	if got := rec.Header().Get("Referrer-Policy"); got != "strict-origin-when-cross-origin" {
		t.Errorf("Referrer-Policy = %q, want strict-origin-when-cross-origin", got)
	}
}

func TestHealthz(t *testing.T) {
	for _, fsys := range []fstest.MapFS{builtFS(), emptyFS()} {
		h := newServer(config{Logger: discardLogger()}, fsys)
		rec := do(t, h, http.MethodGet, "/healthz", nil)

		if rec.Code != http.StatusOK {
			t.Fatalf("status = %d, want 200", rec.Code)
		}
		if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
			t.Errorf("Content-Type = %q, want application/json", ct)
		}
		if got := strings.TrimSpace(rec.Body.String()); got != `{"status":"ok"}` {
			t.Errorf("body = %q, want {\"status\":\"ok\"}", got)
		}
		assertSecurityHeaders(t, rec)
	}
}

func TestStaticAndSPAFallback(t *testing.T) {
	h := newServer(config{Logger: discardLogger()}, builtFS())

	tests := []struct {
		name      string
		target    string
		wantCode  int
		wantBody  string
		wantCache string
		wantType  string
	}{
		{"корень — index.html", "/", 200, testIndex, "no-cache", "text/html"},
		{"index.html напрямую", "/index.html", 200, testIndex, "no-cache", "text/html"},
		{"неизвестный путь — index.html", "/some/route", 200, testIndex, "no-cache", "text/html"},
		{"файл из assets — длинный кеш", "/assets/index-abc1.js", 200, testJS, "public, max-age=31536000, immutable", "text/javascript"},
		{"файл из корня dist", "/favicon.ico", 200, "ico", "", ""},
		{"нет файла в assets — 404, не index.html", "/assets/missing.js", 404, "", "", ""},
		{"каталог assets — 404", "/assets/", 404, "", "", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := do(t, h, http.MethodGet, tt.target, nil)
			if rec.Code != tt.wantCode {
				t.Fatalf("status = %d, want %d", rec.Code, tt.wantCode)
			}
			if tt.wantBody != "" && rec.Body.String() != tt.wantBody {
				t.Errorf("body = %q, want %q", rec.Body.String(), tt.wantBody)
			}
			if tt.wantCode == http.StatusNotFound && strings.Contains(rec.Body.String(), testIndex) {
				t.Errorf("404 вернул index.html")
			}
			if got := rec.Header().Get("Cache-Control"); got != tt.wantCache {
				t.Errorf("Cache-Control = %q, want %q", got, tt.wantCache)
			}
			if tt.wantType != "" && !strings.HasPrefix(rec.Header().Get("Content-Type"), tt.wantType) {
				t.Errorf("Content-Type = %q, want %s…", rec.Header().Get("Content-Type"), tt.wantType)
			}
			assertSecurityHeaders(t, rec)
		})
	}
}

func TestStaticHead(t *testing.T) {
	h := newServer(config{Logger: discardLogger()}, builtFS())
	rec := do(t, h, http.MethodHead, "/", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if rec.Body.Len() != 0 {
		t.Errorf("HEAD вернул тело %q", rec.Body.String())
	}
}

func TestStaticMethodNotAllowed(t *testing.T) {
	h := newServer(config{Logger: discardLogger()}, builtFS())
	for _, target := range []string{"/", "/some/route", "/healthz"} {
		rec := do(t, h, http.MethodPost, target, strings.NewReader("x"))
		if rec.Code != http.StatusMethodNotAllowed {
			t.Errorf("POST %s: status = %d, want 405", target, rec.Code)
		}
		if got := rec.Header().Get("Allow"); got != "GET, HEAD" {
			t.Errorf("POST %s: Allow = %q, want \"GET, HEAD\"", target, got)
		}
	}
}

func TestUnknownAPI(t *testing.T) {
	h := newServer(config{Logger: discardLogger()}, builtFS())
	for _, method := range []string{http.MethodGet, http.MethodPost} {
		for _, target := range []string{"/api/x", "/api/ask/x", "/api/"} {
			rec := do(t, h, method, target, strings.NewReader(`{"type":"hint"}`))
			if rec.Code != http.StatusNotFound {
				t.Fatalf("%s %s: status = %d, want 404", method, target, rec.Code)
			}
			if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
				t.Errorf("%s %s: Content-Type = %q, want application/json", method, target, ct)
			}
			var body map[string]string
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
				t.Fatalf("%s %s: тело не JSON: %v", method, target, err)
			}
			if body["error"] != "not_found" {
				t.Errorf("%s %s: error = %q, want not_found", method, target, body["error"])
			}
			assertSecurityHeaders(t, rec)
		}
	}
}

func TestFrontNotBuilt(t *testing.T) {
	h := newServer(config{Logger: discardLogger()}, emptyFS())
	for _, target := range []string{"/", "/some/route", "/index.html"} {
		rec := do(t, h, http.MethodGet, target, nil)
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("%s: status = %d, want 503", target, rec.Code)
		}
		if got := strings.TrimSpace(rec.Body.String()); got != frontNotBuiltMsg {
			t.Errorf("%s: body = %q, want %q", target, got, frontNotBuiltMsg)
		}
		if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "text/plain") {
			t.Errorf("%s: Content-Type = %q, want text/plain", target, ct)
		}
		assertSecurityHeaders(t, rec)
	}
}

func TestRequestLogHasNoBodyOrQuery(t *testing.T) {
	var buf bytes.Buffer
	h := newServer(config{Logger: slog.New(slog.NewJSONHandler(&buf, nil))}, builtFS())

	do(t, h, http.MethodPost, "/api/x?answer=query-secret", strings.NewReader(`{"answer":"body-secret"}`))

	var entry map[string]any
	if err := json.Unmarshal(buf.Bytes(), &entry); err != nil {
		t.Fatalf("лог не JSON: %v; %s", err, buf.String())
	}
	want := map[string]any{"msg": "request", "method": "POST", "path": "/api/x", "status": float64(404)}
	for k, v := range want {
		if entry[k] != v {
			t.Errorf("лог[%s] = %v, want %v", k, entry[k], v)
		}
	}
	if _, ok := entry["duration_ms"].(float64); !ok {
		t.Errorf("в логе нет duration_ms: %v", entry)
	}
	for _, secret := range []string{"body-secret", "query-secret", "not_found"} {
		if strings.Contains(buf.String(), secret) {
			t.Errorf("в лог попало %q: %s", secret, buf.String())
		}
	}
}

func TestLoadConfig(t *testing.T) {
	env := func(m map[string]string) func(string) string {
		return func(k string) string { return m[k] }
	}
	if got := loadConfig(env(nil)).Port; got != "8080" {
		t.Errorf("порт по умолчанию = %q, want 8080", got)
	}
	if got := loadConfig(env(map[string]string{"PORT": "9000"})).Port; got != "9000" {
		t.Errorf("PORT=9000: порт = %q, want 9000", got)
	}

	def := loadConfig(env(nil))
	if def.RateLimitSession != 40 || def.RateLimitIP != 300 || def.TrustedProxies != 1 || len(def.Warnings) != 0 {
		t.Errorf("по умолчанию: %+v", def)
	}

	cfg := loadConfig(env(map[string]string{
		"AI_PROVIDER": "anthropic", "AI_API_KEY": "sk-secret", "AI_MODEL": "claude-haiku-5-5", "AI_REASONING_EFFORT": "low",
		"RATE_LIMIT_SESSION": "10", "RATE_LIMIT_IP_PER_HOUR": "50", "TRUSTED_PROXIES": "0",
	}))
	if cfg.AI.Provider != "anthropic" || cfg.AI.APIKey != "sk-secret" || cfg.AI.Model != "claude-haiku-5-5" || cfg.AI.Effort != "low" {
		t.Errorf("AI = %+v", cfg.AI)
	}
	if cfg.RateLimitSession != 10 || cfg.RateLimitIP != 50 || cfg.TrustedProxies != 0 {
		t.Errorf("лимиты: %+v", cfg)
	}

	bad := loadConfig(env(map[string]string{"RATE_LIMIT_SESSION": "0", "RATE_LIMIT_IP_PER_HOUR": "много", "TRUSTED_PROXIES": "-1"}))
	if bad.RateLimitSession != 40 || bad.RateLimitIP != 300 || bad.TrustedProxies != 1 || len(bad.Warnings) != 3 {
		t.Errorf("мусор в окружении: %+v", bad)
	}
	for _, w := range bad.Warnings {
		if strings.Contains(w, "много") {
			t.Errorf("значение переменной попало в предупреждение: %q", w)
		}
	}
}

func TestEmbeddedContentLoads(t *testing.T) {
	if _, err := defaultPrompts(); err != nil {
		t.Fatalf("встроенные данные server/content не загрузились: %v", err)
	}
}

// TestServeGracefulShutdown: после отмены контекста начатый запрос дорабатывает, serve возвращает nil.
func TestServeGracefulShutdown(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}

	started := make(chan struct{})
	release := make(chan struct{})
	h := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		close(started)
		<-release
		_, _ = io.WriteString(w, "done")
	})

	ctx, cancel := context.WithCancel(context.Background())
	serveErr := make(chan error, 1)
	go func() { serveErr <- serve(ctx, ln, h, discardLogger()) }()

	type result struct {
		body string
		err  error
	}
	resCh := make(chan result, 1)
	go func() {
		resp, err := http.Get("http://" + ln.Addr().String() + "/")
		if err != nil {
			resCh <- result{err: err}
			return
		}
		defer resp.Body.Close()
		b, err := io.ReadAll(resp.Body)
		resCh <- result{body: string(b), err: err}
	}()

	<-started
	cancel()
	time.Sleep(50 * time.Millisecond) // даём Shutdown закрыть listener
	close(release)

	select {
	case res := <-resCh:
		if res.err != nil || res.body != "done" {
			t.Errorf("начатый запрос: body = %q, err = %v; want \"done\", nil", res.body, res.err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("начатый запрос не завершился")
	}
	select {
	case err := <-serveErr:
		if err != nil {
			t.Errorf("serve вернул %v, want nil", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("serve не завершился после отмены контекста")
	}

	if _, err := net.DialTimeout("tcp", ln.Addr().String(), time.Second); err == nil {
		t.Error("после завершения listener всё ещё принимает соединения")
	}
}
