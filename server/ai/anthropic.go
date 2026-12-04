package ai

import (
	"context"
	"net/http"
	"strings"
)

// anthropicVersion — актуальная версия API на 2026-12-04. В ней убраны temperature, top_p и top_k:
// запрос с ними получает 400 на любой модели, поэтому мы их не шлём.
const anthropicVersion = "2026-10-21"

// anthropicProvider — Anthropic Messages API.
//
// Документация (2026-12-04):
//   - https://platform.claude.com/docs/en/api/messages — поля model, max_tokens, system, messages,
//     output_config.effort; ответ content[] → type text; stop_reason (end_turn, max_tokens, refusal, …).
//   - https://platform.claude.com/docs/en/api/overview — заголовки x-api-key, anthropic-version, content-type.
//   - https://platform.claude.com/docs/en/api/versioning — версия 2026-10-21 и её изменения.
//   - https://platform.claude.com/docs/en/build-with-claude/thinking — у Haiku 5.5 без поля thinking
//     рассуждения адаптивные и входят в max_tokens; thinking {type: disabled} допустим при effort ≤ high.
//   - https://platform.claude.com/docs/en/build-with-claude/effort — для коротких массовых задач effort low.
//   - https://platform.claude.com/docs/en/api/errors — коды ошибок (429, 500, 529 overloaded, …).
type anthropicProvider struct {
	key, model, effort, url string
	hc                      *http.Client
}

type anthropicRequest struct {
	Model        string                 `json:"model"`
	MaxTokens    int                    `json:"max_tokens"`
	System       string                 `json:"system,omitempty"`
	Messages     []anthropicMessage     `json:"messages"`
	OutputConfig *anthropicOutputConfig `json:"output_config,omitempty"`
	Thinking     *anthropicThinking     `json:"thinking,omitempty"`
}

type anthropicMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type anthropicOutputConfig struct {
	Effort string `json:"effort"`
}

type anthropicThinking struct {
	Type string `json:"type"`
}

type anthropicResponse struct {
	StopReason string `json:"stop_reason"`
	Content    []struct {
		Type string `json:"type"`
		Text string `json:"text"`
	} `json:"content"`
}

func (p *anthropicProvider) Name() string  { return Anthropic }
func (p *anthropicProvider) Model() string { return p.model }

func (p *anthropicProvider) Complete(ctx context.Context, req Request) (string, error) {
	body := anthropicRequest{
		Model:     p.model,
		MaxTokens: req.MaxTokens,
		System:    req.System,
		Messages:  []anthropicMessage{{Role: "user", Content: req.User}},
	}
	if p.effort != "" {
		body.OutputConfig = &anthropicOutputConfig{Effort: p.effort}
		// Отключать рассуждения можно только при effort ≤ high, на xhigh и max это 400.
		if p.effort == "low" || p.effort == "medium" || p.effort == "high" {
			body.Thinking = &anthropicThinking{Type: "disabled"}
		}
	}
	header := http.Header{
		"X-Api-Key":         {p.key},
		"Anthropic-Version": {anthropicVersion},
	}

	var resp anthropicResponse
	if err := postJSON(ctx, p.hc, Anthropic, p.url, header, body, &resp); err != nil {
		return "", err
	}
	switch resp.StopReason {
	case "max_tokens", "model_context_window_exceeded":
		return "", ErrTruncated
	case "refusal":
		return "", ErrRefused
	}

	var text strings.Builder
	for _, c := range resp.Content {
		if c.Type == "text" {
			text.WriteString(c.Text)
		}
	}
	out := strings.TrimSpace(text.String())
	if out == "" {
		return "", ErrEmpty
	}
	return out, nil
}
