package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"math"
	"mime"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"careergame/ai"
	"careergame/prompts"
	"careergame/ratelimit"
)

// Контракт — docs/api.md.
const (
	maxAskBody       = 16 << 10 // 16 КБ
	defaultAITimeout = 20 * time.Second
)

// Коды ошибок /api/ask (поле "error" ответа и лога).
const (
	errBadRequest     = "bad_request"
	errUnknownType    = "unknown_type"
	errInvalidData    = "invalid_data"
	errMethod         = "method_not_allowed"
	errTooLarge       = "too_large"
	errMediaType      = "unsupported_media_type"
	errRateLimited    = "rate_limited"
	errProvider       = "provider_error"
	errBadModelOutput = "bad_model_output"
	errAIUnavailable  = "ai_unavailable"
	errTimeout        = "timeout"
	errInternal       = "internal"
)

var sessionIDPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// askHandler обслуживает POST /api/ask: проверка {type, data} → лимиты → модель → проверка ответа.
type askHandler struct {
	prompts        *prompts.Builder // nil — данные не загрузились, ИИ недоступен
	provider       ai.Provider      // nil — ИИ не настроен
	limiter        *ratelimit.Limiter
	sessionRule    ratelimit.Rule
	ipRule         ratelimit.Rule
	trustedProxies int
	timeout        time.Duration
	logger         *slog.Logger
}

// askResult — то, что попадает в лог. Никакого текста игрока, промпта или ответа модели.
type askResult struct {
	typ            string
	status         int
	errCode        string
	upstreamStatus int
}

func (h *askHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	w.Header().Set("Cache-Control", "no-store")
	res := h.serve(w, r)

	provider := "none"
	if h.provider != nil {
		provider = h.provider.Name()
	}
	attrs := []slog.Attr{
		slog.String("type", res.typ),
		slog.Int("status", res.status),
		slog.Float64("latency_ms", float64(time.Since(start).Microseconds())/1000),
		slog.String("provider", provider),
	}
	if res.errCode != "" {
		attrs = append(attrs, slog.String("error", res.errCode))
	}
	if res.upstreamStatus != 0 {
		attrs = append(attrs, slog.Int("upstream_status", res.upstreamStatus))
	}
	h.logger.LogAttrs(r.Context(), slog.LevelInfo, "ask", attrs...)
}

func (h *askHandler) serve(w http.ResponseWriter, r *http.Request) askResult {
	res := askResult{typ: "unknown"}
	fail := func(status int, code string, extra ...string) askResult {
		body := map[string]string{"error": code}
		for i := 0; i+1 < len(extra); i += 2 {
			body[extra[i]] = extra[i+1]
		}
		writeJSON(w, status, body)
		res.status, res.errCode = status, code
		return res
	}

	if mt, _, err := mime.ParseMediaType(r.Header.Get("Content-Type")); err != nil || mt != "application/json" {
		return fail(http.StatusUnsupportedMediaType, errMediaType)
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxAskBody))
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			return fail(http.StatusRequestEntityTooLarge, errTooLarge)
		}
		return fail(http.StatusBadRequest, errBadRequest)
	}

	typ, data, ok := parseAskBody(body)
	if !ok {
		return fail(http.StatusBadRequest, errBadRequest)
	}
	if prompts.IsKnownType(typ) {
		res.typ = typ
	}
	if h.prompts == nil {
		return fail(http.StatusServiceUnavailable, errAIUnavailable)
	}
	p, err := h.prompts.Build(typ, data)
	if err != nil {
		var de *prompts.DataError
		switch {
		case errors.Is(err, prompts.ErrUnknownType):
			return fail(http.StatusBadRequest, errUnknownType)
		case errors.As(err, &de):
			return fail(http.StatusBadRequest, errInvalidData, "field", de.Field)
		default: // шаблон не выполнился — ошибка сервера, её ловят тесты
			return fail(http.StatusInternalServerError, errInternal)
		}
	}

	if h.provider == nil {
		return fail(http.StatusServiceUnavailable, errAIUnavailable)
	}

	checks := []ratelimit.Check{{Key: "ip:" + ratelimit.ClientIP(r, h.trustedProxies), Rule: h.ipRule}}
	if sid := r.Header.Get("X-Session-Id"); sessionIDPattern.MatchString(sid) {
		checks = append(checks, ratelimit.Check{Key: "s:" + strings.ToLower(sid), Rule: h.sessionRule})
	}
	if allowed, wait := h.limiter.Allow(checks...); !allowed {
		w.Header().Set("Retry-After", strconv.Itoa(int(math.Max(1, math.Ceil(wait.Seconds())))))
		return fail(http.StatusTooManyRequests, errRateLimited)
	}

	ctx, cancel := context.WithTimeout(r.Context(), h.timeout)
	defer cancel()
	text, err := h.provider.Complete(ctx, ai.Request{System: p.System, User: p.User, MaxTokens: p.MaxTokens})
	if err != nil {
		var se *ai.StatusError
		switch {
		case errors.Is(err, context.DeadlineExceeded), errors.Is(err, context.Canceled), ctx.Err() != nil:
			return fail(http.StatusGatewayTimeout, errTimeout)
		case errors.As(err, &se):
			res.upstreamStatus = se.Status
			return fail(http.StatusBadGateway, errProvider)
		default:
			return fail(http.StatusBadGateway, errProvider)
		}
	}

	if p.JSON {
		v, err := prompts.ParseJSON(p.Type, text)
		if err != nil {
			return fail(http.StatusBadGateway, errBadModelOutput)
		}
		writeJSON(w, http.StatusOK, map[string]any{"json": v})
	} else {
		text = strings.TrimSpace(text)
		if text == "" {
			return fail(http.StatusBadGateway, errProvider)
		}
		writeJSON(w, http.StatusOK, map[string]string{"text": text})
	}
	res.status = http.StatusOK
	return res
}

// parseAskBody разбирает тело строго: ровно {"type": string, "data": object}.
func parseAskBody(body []byte) (typ string, data json.RawMessage, ok bool) {
	var req struct {
		Type *string         `json:"type"`
		Data json.RawMessage `json:"data"`
	}
	dec := json.NewDecoder(bytes.NewReader(body))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		return "", nil, false
	}
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		return "", nil, false
	}
	if req.Type == nil || !bytes.HasPrefix(bytes.TrimSpace(req.Data), []byte("{")) {
		return "", nil, false
	}
	return *req.Type, req.Data, true
}

func handleAskMethodNotAllowed(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Allow", http.MethodPost)
	writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": errMethod})
}
