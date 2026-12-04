package ai

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

const testKey = "sk-test-key-123"

func TestNew(t *testing.T) {
	tests := []struct {
		name       string
		cfg        Config
		wantErr    error
		wantName   string
		wantModel  string
		wantEffort string
	}{
		{"без ключа", Config{}, ErrNoKey, "", "", ""},
		{"ключ из пробелов", Config{APIKey: "  "}, ErrNoKey, "", "", ""},
		{"неизвестный провайдер", Config{Provider: "gemini", APIKey: testKey}, ErrUnknownProvider, "", "", ""},
		{"по умолчанию openai", Config{APIKey: testKey}, nil, OpenAI, "gpt-6-luna", "none"},
		{"anthropic, регистр", Config{Provider: " Anthropic ", APIKey: testKey}, nil, Anthropic, "claude-haiku-5-5", "low"},
		{"своя модель", Config{APIKey: testKey, Model: "gpt-6.1-terra"}, nil, OpenAI, "gpt-6.1-terra", "none"},
		{"effort default — не слать", Config{APIKey: testKey, Effort: "default"}, nil, OpenAI, "gpt-6-luna", ""},
		{"effort medium", Config{Provider: Anthropic, APIKey: testKey, Effort: "MEDIUM"}, nil, Anthropic, "claude-haiku-5-5", "medium"},
		{"none у anthropic нет", Config{Provider: Anthropic, APIKey: testKey, Effort: "none"}, ErrBadEffort, "", "", ""},
		{"мусорный effort", Config{APIKey: testKey, Effort: "turbo"}, ErrBadEffort, "", "", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			p, err := New(tt.cfg)
			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("err = %v, want %v", err, tt.wantErr)
			}
			if tt.wantErr != nil {
				return
			}
			if p.Name() != tt.wantName || p.Model() != tt.wantModel {
				t.Errorf("provider = %s/%s, want %s/%s", p.Name(), p.Model(), tt.wantName, tt.wantModel)
			}
			var effort string
			switch v := p.(type) {
			case *openAIProvider:
				effort = v.effort
			case *anthropicProvider:
				effort = v.effort
			}
			if effort != tt.wantEffort {
				t.Errorf("effort = %q, want %q", effort, tt.wantEffort)
			}
		})
	}
}

func TestStatusErrorHidesBody(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = io.WriteString(w, `{"error":{"message":"Incorrect API key provided: sk-test-key-123, prompt: секрет игрока"}}`)
	}))
	defer srv.Close()

	for _, provider := range []string{OpenAI, Anthropic} {
		p, err := New(Config{Provider: provider, APIKey: testKey, BaseURL: srv.URL})
		if err != nil {
			t.Fatal(err)
		}
		_, err = p.Complete(context.Background(), Request{System: "s", User: "u", MaxTokens: 10})
		var se *StatusError
		if !errors.As(err, &se) || se.Status != http.StatusUnauthorized {
			t.Fatalf("%s: err = %v, want StatusError 401", provider, err)
		}
		if msg := err.Error(); strings.Contains(msg, "секрет") || strings.Contains(msg, testKey) {
			t.Errorf("%s: текст ошибки содержит тело ответа: %q", provider, msg)
		}
	}
}

func TestTimeoutIsContextError(t *testing.T) {
	release := make(chan struct{})
	srv := httptest.NewServer(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		select {
		case <-release:
		case <-r.Context().Done():
		}
	}))
	defer srv.Close()
	defer close(release)

	p, err := New(Config{APIKey: testKey, BaseURL: srv.URL})
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	_, err = p.Complete(ctx, Request{System: "s", User: "u", MaxTokens: 10})
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("err = %v, want context.DeadlineExceeded", err)
	}
}

// capture — тестовый провайдер: запоминает запрос и отвечает заданным телом.
type capture struct {
	method, path string
	header       http.Header
	body         map[string]any
}

func mockServer(t *testing.T, status int, response string, got *capture) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got.method, got.path, got.header = r.Method, r.URL.Path, r.Header.Clone()
		if err := json.NewDecoder(r.Body).Decode(&got.body); err != nil {
			t.Errorf("тело запроса не JSON: %v", err)
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		_, _ = io.WriteString(w, response)
	}))
	t.Cleanup(srv.Close)
	return srv
}

func TestOpenAIRequestFormat(t *testing.T) {
	var got capture
	srv := mockServer(t, 200, `{
		"id": "resp_1", "object": "response", "status": "completed",
		"output": [
			{"type": "reasoning", "summary": []},
			{"type": "message", "role": "assistant", "content": [
				{"type": "output_text", "text": "  Привет, "},
				{"type": "output_text", "text": "игрок!  "}
			]}
		]
	}`, &got)

	p, err := New(Config{APIKey: testKey, BaseURL: srv.URL + "/"})
	if err != nil {
		t.Fatal(err)
	}
	text, err := p.Complete(context.Background(), Request{System: "роль", User: "задание", MaxTokens: 400})
	if err != nil {
		t.Fatal(err)
	}
	if text != "Привет, игрок!" {
		t.Errorf("text = %q", text)
	}
	if got.method != http.MethodPost || got.path != "/v1/responses" {
		t.Errorf("запрос = %s %s, want POST /v1/responses", got.method, got.path)
	}
	if h := got.header.Get("Authorization"); h != "Bearer "+testKey {
		t.Errorf("Authorization = %q", h)
	}
	if ct := got.header.Get("Content-Type"); ct != "application/json" {
		t.Errorf("Content-Type = %q", ct)
	}
	want := map[string]any{
		"model":             "gpt-6-luna",
		"instructions":      "роль",
		"input":             "задание",
		"max_output_tokens": float64(400),
		"store":             false,
		"reasoning":         map[string]any{"effort": "none"},
	}
	assertBody(t, got.body, want)
}

func TestOpenAIEffortDefaultOmitsReasoning(t *testing.T) {
	var got capture
	srv := mockServer(t, 200, `{"status":"completed","output":[{"type":"message","content":[{"type":"output_text","text":"ok"}]}]}`, &got)
	p, err := New(Config{APIKey: testKey, BaseURL: srv.URL, Effort: EffortDefault})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := p.Complete(context.Background(), Request{User: "u", MaxTokens: 400}); err != nil {
		t.Fatal(err)
	}
	if _, ok := got.body["reasoning"]; ok {
		t.Errorf("reasoning отправлен при effort=default: %v", got.body["reasoning"])
	}
	if got.body["store"] != false {
		t.Errorf("store = %v, want false", got.body["store"])
	}
}

func TestOpenAIBadResponses(t *testing.T) {
	tests := []struct {
		name    string
		resp    string
		wantErr error
	}{
		{"обрезан по токенам", `{"status":"incomplete","incomplete_details":{"reason":"max_output_tokens"},"output":[{"type":"reasoning"}]}`, ErrTruncated},
		{"нет сообщения", `{"status":"completed","output":[{"type":"reasoning"}]}`, ErrEmpty},
		{"пустой текст", `{"status":"completed","output":[{"type":"message","content":[{"type":"output_text","text":"  "}]}]}`, ErrEmpty},
		{"отказ", `{"status":"completed","output":[{"type":"message","content":[{"type":"refusal","refusal":"нет"}]}]}`, ErrRefused},
		{"failed", `{"status":"failed","output":[]}`, ErrBadResponse},
		{"не JSON", `<html>`, ErrBadResponse},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var got capture
			srv := mockServer(t, 200, tt.resp, &got)
			p, _ := New(Config{APIKey: testKey, BaseURL: srv.URL})
			_, err := p.Complete(context.Background(), Request{User: "u", MaxTokens: 10})
			if !errors.Is(err, tt.wantErr) {
				t.Errorf("err = %v, want %v", err, tt.wantErr)
			}
		})
	}
}

func TestAnthropicRequestFormat(t *testing.T) {
	var got capture
	srv := mockServer(t, 200, `{
		"id": "msg_1", "type": "message", "role": "assistant", "model": "claude-haiku-5-5",
		"content": [{"type": "text", "text": "Привет, "}, {"type": "text", "text": "игрок!"}],
		"stop_reason": "end_turn"
	}`, &got)

	p, err := New(Config{Provider: Anthropic, APIKey: testKey, BaseURL: srv.URL})
	if err != nil {
		t.Fatal(err)
	}
	text, err := p.Complete(context.Background(), Request{System: "роль", User: "задание", MaxTokens: 700})
	if err != nil {
		t.Fatal(err)
	}
	if text != "Привет, игрок!" {
		t.Errorf("text = %q", text)
	}
	if got.method != http.MethodPost || got.path != "/v1/messages" {
		t.Errorf("запрос = %s %s, want POST /v1/messages", got.method, got.path)
	}
	if h := got.header.Get("x-api-key"); h != testKey {
		t.Errorf("x-api-key = %q", h)
	}
	if h := got.header.Get("anthropic-version"); h != "2026-10-21" {
		t.Errorf("anthropic-version = %q", h)
	}
	want := map[string]any{
		"model":         "claude-haiku-5-5",
		"max_tokens":    float64(700),
		"system":        "роль",
		"messages":      []any{map[string]any{"role": "user", "content": "задание"}},
		"output_config": map[string]any{"effort": "low"},
		"thinking":      map[string]any{"type": "disabled"},
	}
	assertBody(t, got.body, want)
}

func TestAnthropicHighEffortKeepsThinking(t *testing.T) {
	var got capture
	srv := mockServer(t, 200, `{"content":[{"type":"text","text":"ok"}],"stop_reason":"end_turn"}`, &got)
	p, _ := New(Config{Provider: Anthropic, APIKey: testKey, BaseURL: srv.URL, Effort: "xhigh"})
	if _, err := p.Complete(context.Background(), Request{User: "u", MaxTokens: 10}); err != nil {
		t.Fatal(err)
	}
	if _, ok := got.body["thinking"]; ok {
		t.Error("thinking disabled отправлен при effort xhigh: это 400 у провайдера")
	}
}

func TestAnthropicBadResponses(t *testing.T) {
	tests := []struct {
		name    string
		resp    string
		wantErr error
	}{
		{"обрезан по токенам", `{"content":[{"type":"text","text":"{\"steps\":["}],"stop_reason":"max_tokens"}`, ErrTruncated},
		{"отказ", `{"content":[],"stop_reason":"refusal"}`, ErrRefused},
		{"только thinking", `{"content":[{"type":"thinking","thinking":""}],"stop_reason":"end_turn"}`, ErrEmpty},
		{"не JSON", `oops`, ErrBadResponse},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var got capture
			srv := mockServer(t, 200, tt.resp, &got)
			p, _ := New(Config{Provider: Anthropic, APIKey: testKey, BaseURL: srv.URL})
			_, err := p.Complete(context.Background(), Request{User: "u", MaxTokens: 10})
			if !errors.Is(err, tt.wantErr) {
				t.Errorf("err = %v, want %v", err, tt.wantErr)
			}
		})
	}
}

// assertBody сравнивает тело запроса с want: те же ключи и значения, ничего лишнего (temperature и т. п.).
func assertBody(t *testing.T, got, want map[string]any) {
	t.Helper()
	gotJSON, _ := json.Marshal(got)
	wantJSON, _ := json.Marshal(want)
	if string(gotJSON) != string(wantJSON) {
		t.Errorf("тело запроса:\n got  %s\n want %s", gotJSON, wantJSON)
	}
}
