package ai

import (
	"context"
	"net/http"
	"strings"
)

// openAIProvider — OpenAI Responses API (рекомендован для новых проектов, Chat Completions тоже жив).
//
// Документация (2026-12-04):
//   - https://developers.openai.com/api/reference/resources/responses/methods/create — поля запроса:
//     model, instructions, input, max_output_tokens (включает токены рассуждений), store (по умолчанию true),
//     reasoning.effort (none | minimal | low | medium | high | xhigh | max, набор зависит от модели).
//   - https://developers.openai.com/api/reference/resources/responses — объект ответа: output[] → message →
//     content[] → output_text.text; incomplete_details.reason = max_output_tokens.
//   - https://developers.openai.com/api/docs/guides/reasoning — при нехватке max_output_tokens ответ
//     incomplete «может прийти раньше видимого текста».
//   - https://developers.openai.com/api/docs/guides/migrate-to-responses — store: false отключает хранение.
//   - https://developers.openai.com/api/docs/models/gpt-6-luna — effort none поддерживается, по умолчанию medium.
type openAIProvider struct {
	key, model, effort, url string
	hc                      *http.Client
}

type openAIRequest struct {
	Model           string           `json:"model"`
	Instructions    string           `json:"instructions,omitempty"`
	Input           string           `json:"input"`
	MaxOutputTokens int              `json:"max_output_tokens"`
	Store           bool             `json:"store"` // всегда false: ответы игрока не хранятся у провайдера
	Reasoning       *openAIReasoning `json:"reasoning,omitempty"`
}

type openAIReasoning struct {
	Effort string `json:"effort"`
}

type openAIResponse struct {
	Status            string `json:"status"`
	IncompleteDetails *struct {
		Reason string `json:"reason"`
	} `json:"incomplete_details"`
	Output []struct {
		Type    string `json:"type"`
		Content []struct {
			Type string `json:"type"`
			Text string `json:"text"`
		} `json:"content"`
	} `json:"output"`
}

func (p *openAIProvider) Name() string  { return OpenAI }
func (p *openAIProvider) Model() string { return p.model }

func (p *openAIProvider) Complete(ctx context.Context, req Request) (string, error) {
	body := openAIRequest{
		Model:           p.model,
		Instructions:    req.System,
		Input:           req.User,
		MaxOutputTokens: req.MaxTokens,
		Store:           false,
	}
	if p.effort != "" {
		body.Reasoning = &openAIReasoning{Effort: p.effort}
	}
	header := http.Header{"Authorization": {"Bearer " + p.key}}

	var resp openAIResponse
	if err := postJSON(ctx, p.hc, OpenAI, p.url, header, body, &resp); err != nil {
		return "", err
	}
	switch resp.Status {
	case "incomplete":
		return "", ErrTruncated
	case "failed", "cancelled":
		return "", ErrBadResponse
	}

	var text strings.Builder
	refused := false
	for _, item := range resp.Output {
		if item.Type != "message" {
			continue // например, reasoning
		}
		for _, c := range item.Content {
			switch c.Type {
			case "output_text":
				text.WriteString(c.Text)
			case "refusal":
				refused = true
			}
		}
	}
	out := strings.TrimSpace(text.String())
	switch {
	case out != "":
		return out, nil
	case refused:
		return "", ErrRefused
	default:
		return "", ErrEmpty
	}
}
