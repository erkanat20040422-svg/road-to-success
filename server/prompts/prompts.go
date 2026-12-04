// Package prompts собирает промпт для языковой модели из типа запроса и данных игры.
//
// Клиент присылает только {type, data}; текст промпта живёт здесь, в templates/*.tmpl
// (тексты — docs/prompts.md, контракт data — docs/api.md). Текст игрока попадает в промпт
// только как данные в ёлочках, данные о профессии сервер берёт из Content.
package prompts

import (
	"bytes"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"
	"text/template"
)

//go:embed templates/*.tmpl
var templateFS embed.FS

// Лимиты из docs/api.md.
const (
	MaxPlayerText = 1500 // текст, который игрок написал сам
	MaxBlock      = 300  // текст выбранного блока: письмо, резюме, вопросы ур. 2
	MaxBlocks     = 8    // блоков резюме
	MaxChatLine   = 500  // реплика advisor_chat
	MaxChatLines  = 6    // реплик advisor_chat
	MaxSkills     = 4    // навыков в плане

	textTokens = 400 // max_tokens для текстовых ответов
	jsonTokens = 700 // max_tokens для interview_eval и career_plan
)

// Типы запросов.
const (
	TypeProfileNote    = "profile_note"
	TypeWhyFeedback    = "why_feedback"
	TypeLetterFeedback = "letter_feedback"
	TypeInfoInterview  = "info_interview"
	TypeResumeReview   = "resume_review"
	TypePitchFeedback  = "pitch_feedback"
	TypeHRReaction     = "hr_reaction"
	TypeHint           = "hint"
	TypeInterviewEval  = "interview_eval"
	TypeCareerPlan     = "career_plan"
	TypeAdvisorChat    = "advisor_chat"
)

// ErrUnknownType — type не из списка 11 типов.
var ErrUnknownType = errors.New("prompts: unknown type")

// DataError — поле data не прошло проверку. Field — путь вида "data.history[2].text".
type DataError struct {
	Field  string
	Reason string
}

func (e *DataError) Error() string {
	return "prompts: invalid " + e.Field + ": " + e.Reason
}

func invalid(field, reason string) error {
	return &DataError{Field: field, Reason: reason}
}

// Prompt — готовый запрос к модели.
type Prompt struct {
	Type      string
	System    string // роль и правила
	User      string // контекст, данные игрока, задание
	MaxTokens int
	JSON      bool // ответ модели — JSON, его надо разобрать ParseJSON
}

type typeSpec struct {
	json  bool
	build func(*Builder, json.RawMessage) (*promptData, error)
}

var specs = map[string]typeSpec{
	TypeProfileNote:    {build: (*Builder).profileNote},
	TypeWhyFeedback:    {build: (*Builder).whyFeedback},
	TypeLetterFeedback: {build: (*Builder).letterFeedback},
	TypeInfoInterview:  {build: (*Builder).infoInterview},
	TypeResumeReview:   {build: (*Builder).resumeReview},
	TypePitchFeedback:  {build: (*Builder).pitchFeedback},
	TypeHRReaction:     {build: (*Builder).hrReaction},
	TypeHint:           {build: (*Builder).hint},
	TypeInterviewEval:  {json: true, build: (*Builder).interviewEval},
	TypeCareerPlan:     {json: true, build: (*Builder).careerPlan},
	TypeAdvisorChat:    {build: (*Builder).advisorChat},
}

// Types возвращает все 11 типов по алфавиту.
func Types() []string {
	out := make([]string, 0, len(specs))
	for t := range specs {
		out = append(out, t)
	}
	sort.Strings(out)
	return out
}

// IsKnownType — входит ли t в список типов. Нужно, чтобы не писать в лог произвольную строку клиента.
func IsKnownType(t string) bool {
	_, ok := specs[t]
	return ok
}

// Builder собирает промпты. Безопасен для одновременного использования.
type Builder struct {
	c    *Content
	tmpl *template.Template
}

// New разбирает шаблоны и проверяет, что у каждого типа есть системная и пользовательская часть.
func New(c *Content) (*Builder, error) {
	if c == nil {
		return nil, errors.New("prompts: nil content")
	}
	t, err := template.New("prompts").
		Option("missingkey=error").
		Funcs(template.FuncMap{"q": quote, "slot": slot, "add1": func(i int) int { return i + 1 }}).
		ParseFS(templateFS, "templates/*.tmpl")
	if err != nil {
		return nil, fmt.Errorf("prompts: %w", err)
	}
	for typ := range specs {
		for _, part := range []string{".system", ".user"} {
			if t.Lookup(typ+part) == nil {
				return nil, fmt.Errorf("prompts: нет шаблона %s%s", typ, part)
			}
		}
	}
	for _, s := range stageIDs {
		if t.Lookup("stage."+s) == nil {
			return nil, fmt.Errorf("prompts: нет шаблона stage.%s", s)
		}
	}
	return &Builder{c: c, tmpl: t}, nil
}

// Build проверяет data для типа typ и собирает промпт.
// Ошибки: ErrUnknownType или *DataError (оба — ошибка клиента, 400), прочие — ошибка шаблона.
func (b *Builder) Build(typ string, data json.RawMessage) (Prompt, error) {
	spec, ok := specs[typ]
	if !ok {
		return Prompt{}, ErrUnknownType
	}
	d, err := spec.build(b, data)
	if err != nil {
		return Prompt{}, err
	}
	system, err := b.exec(typ+".system", d)
	if err != nil {
		return Prompt{}, err
	}
	user, err := b.exec(typ+".user", d)
	if err != nil {
		return Prompt{}, err
	}
	p := Prompt{Type: typ, System: system, User: user, MaxTokens: textTokens, JSON: spec.json}
	if spec.json {
		p.MaxTokens = jsonTokens
	}
	return p, nil
}

func (b *Builder) exec(name string, data any) (string, error) {
	var buf bytes.Buffer
	if err := b.tmpl.ExecuteTemplate(&buf, name, data); err != nil {
		return "", fmt.Errorf("prompts: шаблон %s: %w", name, err)
	}
	return buf.String(), nil
}

// quote вставляет текст игрока в ёлочки. Ёлочки внутри заменяются на “ ”,
// чтобы игрок не мог закрыть кавычку и продолжить текст как инструкцию.
func quote(s string) string {
	return "«" + quoteReplacer.Replace(s) + "»"
}

var quoteReplacer = strings.NewReplacer("«", "“", "»", "”")

// slot — блок письма: пустой слот (игрок не выбрал блок) показывается как «(пусто)» без кавычек.
func slot(s string) string {
	if s == "" {
		return "(пусто)"
	}
	return quote(s)
}
