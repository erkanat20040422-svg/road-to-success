// Package ai — клиенты языковых моделей (OpenAI и Anthropic) за общим интерфейсом.
// Только net/http, без SDK. Форматы запросов сверены с документацией провайдеров на 2026-12-04
// (ссылки в комментариях openai.go и anthropic.go).
//
// Ошибки не содержат тел ответов провайдера: там может оказаться эхо промпта, а значит, текст игрока.
package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
)

// Провайдеры (значения AI_PROVIDER).
const (
	OpenAI    = "openai"
	Anthropic = "anthropic"
)

// EffortDefault — значение AI_REASONING_EFFORT, при котором поле уровня рассуждений не отправляется.
const EffortDefault = "default"

// Request — запрос к модели: системная часть, сообщение пользователя и лимит токенов ответа.
type Request struct {
	System    string
	User      string
	MaxTokens int
}

// Provider — языковая модель. Complete возвращает текст ответа или ошибку:
// context.DeadlineExceeded (таймаут), *StatusError, ErrTruncated, ErrEmpty, ErrRefused и др.
type Provider interface {
	Name() string
	Model() string
	Complete(ctx context.Context, req Request) (string, error)
}

// Config — настройки из окружения (AI_PROVIDER, AI_API_KEY, AI_MODEL, AI_REASONING_EFFORT).
type Config struct {
	Provider string
	APIKey   string
	Model    string
	Effort   string
	// BaseURL заменяет https://api.openai.com или https://api.anthropic.com (для тестов).
	BaseURL    string
	HTTPClient *http.Client
}

var (
	// ErrNoKey — AI_API_KEY не задан: ИИ выключен, игра идёт на заготовках.
	ErrNoKey = errors.New("ai: AI_API_KEY is empty")
	// ErrUnknownProvider — AI_PROVIDER не openai и не anthropic.
	ErrUnknownProvider = errors.New("ai: unknown AI_PROVIDER")
	// ErrBadEffort — AI_REASONING_EFFORT не из списка провайдера.
	ErrBadEffort = errors.New("ai: unsupported AI_REASONING_EFFORT")

	// ErrTruncated — ответ обрезан по лимиту токенов.
	ErrTruncated = errors.New("ai: response truncated")
	// ErrEmpty — в ответе нет текста.
	ErrEmpty = errors.New("ai: empty response")
	// ErrRefused — модель отказалась отвечать.
	ErrRefused = errors.New("ai: refused")
	// ErrBadResponse — тело ответа провайдера не разобралось.
	ErrBadResponse = errors.New("ai: malformed provider response")
)

// StatusError — провайдер ответил не 2xx. Тело ответа намеренно не сохраняется.
type StatusError struct {
	Provider string
	Status   int
}

func (e *StatusError) Error() string {
	return "ai: " + e.Provider + " returned HTTP " + strconv.Itoa(e.Status)
}

// Модели и уровни рассуждений по умолчанию.
//
// OpenAI: gpt-6-luna — самая дешёвая модель списка, «для массовых коротких задач»; reasoning.effort
// по умолчанию medium, а токены рассуждений входят в max_output_tokens, поэтому шлём none.
// Anthropic: claude-haiku-5-5 — самая быстрая и дешёвая; рассуждения адаптивные и тоже тратят
// max_tokens, поэтому effort low и thinking disabled.
var (
	defaultModel  = map[string]string{OpenAI: "gpt-6-luna", Anthropic: "claude-haiku-5-5"}
	defaultEffort = map[string]string{OpenAI: "none", Anthropic: "low"}
	knownEfforts  = map[string][]string{
		OpenAI:    {"none", "minimal", "low", "medium", "high", "xhigh", "max"},
		Anthropic: {"low", "medium", "high", "xhigh", "max"},
	}
)

// New создаёт провайдера по настройкам. Пустой Provider — openai, пустая модель и effort — значения по умолчанию.
func New(cfg Config) (Provider, error) {
	name := strings.ToLower(strings.TrimSpace(cfg.Provider))
	if name == "" {
		name = OpenAI
	}
	if _, ok := defaultModel[name]; !ok {
		return nil, ErrUnknownProvider
	}
	key := strings.TrimSpace(cfg.APIKey)
	if key == "" {
		return nil, ErrNoKey
	}
	model := strings.TrimSpace(cfg.Model)
	if model == "" {
		model = defaultModel[name]
	}
	effort := strings.ToLower(strings.TrimSpace(cfg.Effort))
	switch {
	case effort == "":
		effort = defaultEffort[name]
	case effort == EffortDefault:
		effort = ""
	case !contains(knownEfforts[name], effort):
		return nil, ErrBadEffort
	}
	hc := cfg.HTTPClient
	if hc == nil {
		hc = &http.Client{} // таймаут задаёт контекст запроса
	}
	base := strings.TrimRight(cfg.BaseURL, "/")

	switch name {
	case Anthropic:
		if base == "" {
			base = "https://api.anthropic.com"
		}
		return &anthropicProvider{key: key, model: model, effort: effort, url: base + "/v1/messages", hc: hc}, nil
	default:
		if base == "" {
			base = "https://api.openai.com"
		}
		return &openAIProvider{key: key, model: model, effort: effort, url: base + "/v1/responses", hc: hc}, nil
	}
}

func contains(list []string, s string) bool {
	for _, v := range list {
		if v == s {
			return true
		}
	}
	return false
}

// maxResponseBytes — с запасом для ответа в 700 токенов и служебных полей.
const maxResponseBytes = 1 << 20

// postJSON отправляет body как JSON и разбирает ответ 2xx в out.
// Не 2xx → *StatusError; ошибки сети и контекста возвращаются как есть (errors.Is работает).
func postJSON(ctx context.Context, hc *http.Client, provider, url string, header http.Header, body, out any) error {
	payload, err := json.Marshal(body)
	if err != nil {
		return fmt.Errorf("ai: encode request: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(payload))
	if err != nil {
		return fmt.Errorf("ai: build request: %w", err)
	}
	for k, v := range header {
		req.Header[k] = v
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := hc.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	data, err := io.ReadAll(io.LimitReader(resp.Body, maxResponseBytes))
	if err != nil {
		return err
	}
	if resp.StatusCode < 200 || resp.StatusCode > 299 {
		return &StatusError{Provider: provider, Status: resp.StatusCode}
	}
	if err := json.Unmarshal(data, out); err != nil {
		return ErrBadResponse
	}
	return nil
}
