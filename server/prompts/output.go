package prompts

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"
)

// ErrBadOutput — ответ модели не разобрался или не прошёл проверку схемы (→ 502).
var ErrBadOutput = errors.New("prompts: bad model output")

func badOutput(reason string) error {
	return fmt.Errorf("%w: %s", ErrBadOutput, reason)
}

// Критерии interview_eval, в порядке вывода.
var evalCriteria = []string{"Полнота", "Аргументация", "Примеры из опыта", "Уверенность", "Соответствие профессии"}

// EvalScores — оценки по критериям. Поля в порядке evalCriteria, поэтому JSON выходит в том же порядке.
type EvalScores struct {
	Completeness  int `json:"Полнота"`
	Argumentation int `json:"Аргументация"`
	Examples      int `json:"Примеры из опыта"`
	Confidence    int `json:"Уверенность"`
	Fit           int `json:"Соответствие профессии"`
}

// Eval — проверенный ответ interview_eval.
type Eval struct {
	Scores    EvalScores `json:"scores"`
	Strengths []string   `json:"strengths"`
	Improve   []string   `json:"improve"`
	Verdict   string     `json:"verdict"`
}

// PlanStep — шаг плана.
type PlanStep struct {
	Period  string   `json:"period"`
	Title   string   `json:"title"`
	Actions []string `json:"actions"`
}

// Plan — проверенный ответ career_plan.
type Plan struct {
	Steps     []PlanStep `json:"steps"`
	Risks     []string   `json:"risks"`
	FirstStep string     `json:"first_step"`
}

// ParseJSON достаёт JSON-объект из ответа модели и проверяет его по схеме типа.
// Модель может обернуть JSON в ```json … ``` или добавить текст вокруг: берётся кусок
// от первой «{» до последней «}», как в прототипе (askJSON). Возвращает *Eval или *Plan.
func ParseJSON(typ, text string) (any, error) {
	start := strings.Index(text, "{")
	end := strings.LastIndex(text, "}")
	if start < 0 || end < start {
		return nil, badOutput("no JSON object")
	}
	obj := []byte(text[start : end+1])
	switch typ {
	case TypeInterviewEval:
		return parseEval(obj)
	case TypeCareerPlan:
		return parsePlan(obj)
	}
	return nil, fmt.Errorf("prompts: %s is not a JSON type", typ)
}

func parseEval(obj []byte) (*Eval, error) {
	var raw struct {
		Scores    map[string]json.RawMessage `json:"scores"`
		Strengths *[]string                  `json:"strengths"`
		Improve   *[]string                  `json:"improve"`
		Verdict   *string                    `json:"verdict"`
	}
	if err := json.Unmarshal(obj, &raw); err != nil {
		return nil, badOutput("eval: " + err.Error())
	}
	if raw.Scores == nil {
		return nil, badOutput("eval: no scores")
	}
	vals := make([]int, len(evalCriteria))
	for i, name := range evalCriteria {
		v, ok := raw.Scores[name]
		if !ok {
			return nil, badOutput("eval: no score " + name)
		}
		var f float64
		if err := json.Unmarshal(v, &f); err != nil || f != math.Trunc(f) || f < 1 || f > 5 {
			return nil, badOutput("eval: score " + name + " is not an integer 1–5")
		}
		vals[i] = int(f)
	}
	strengths, err := stringList("eval: strengths", raw.Strengths, 0)
	if err != nil {
		return nil, err
	}
	improve, err := stringList("eval: improve", raw.Improve, 0)
	if err != nil {
		return nil, err
	}
	verdict, err := nonEmpty("eval: verdict", raw.Verdict)
	if err != nil {
		return nil, err
	}
	return &Eval{
		Scores: EvalScores{
			Completeness:  vals[0],
			Argumentation: vals[1],
			Examples:      vals[2],
			Confidence:    vals[3],
			Fit:           vals[4],
		},
		Strengths: strengths,
		Improve:   improve,
		Verdict:   verdict,
	}, nil
}

func parsePlan(obj []byte) (*Plan, error) {
	type rawStep struct {
		Period  *string   `json:"period"`
		Title   *string   `json:"title"`
		Actions *[]string `json:"actions"`
	}
	var raw struct {
		Steps     []rawStep `json:"steps"`
		Risks     *[]string `json:"risks"`
		FirstStep *string   `json:"first_step"`
	}
	if err := json.Unmarshal(obj, &raw); err != nil {
		return nil, badOutput("plan: " + err.Error())
	}
	if len(raw.Steps) != 3 {
		return nil, badOutput(fmt.Sprintf("plan: %d steps, want 3", len(raw.Steps)))
	}
	plan := &Plan{Steps: make([]PlanStep, 0, 3)}
	for i, s := range raw.Steps {
		where := fmt.Sprintf("plan: steps[%d]", i)
		period, err := nonEmpty(where+".period", s.Period)
		if err != nil {
			return nil, err
		}
		title, err := nonEmpty(where+".title", s.Title)
		if err != nil {
			return nil, err
		}
		actions, err := stringList(where+".actions", s.Actions, 1)
		if err != nil {
			return nil, err
		}
		plan.Steps = append(plan.Steps, PlanStep{Period: period, Title: title, Actions: actions})
	}
	var err error
	if plan.Risks, err = stringList("plan: risks", raw.Risks, 0); err != nil {
		return nil, err
	}
	if plan.FirstStep, err = nonEmpty("plan: first_step", raw.FirstStep); err != nil {
		return nil, err
	}
	return plan, nil
}

// stringList: поле есть, это массив строк, каждая непустая после обрезки, строк не меньше minLen.
func stringList(where string, v *[]string, minLen int) ([]string, error) {
	if v == nil {
		return nil, badOutput(where + " is missing")
	}
	out := make([]string, 0, len(*v))
	for _, s := range *v {
		s = strings.TrimSpace(s)
		if s == "" {
			return nil, badOutput(where + " has an empty item")
		}
		out = append(out, s)
	}
	if len(out) < minLen {
		return nil, badOutput(where + " is empty")
	}
	return out, nil
}

func nonEmpty(where string, v *string) (string, error) {
	if v == nil || strings.TrimSpace(*v) == "" {
		return "", badOutput(where + " is missing")
	}
	return strings.TrimSpace(*v), nil
}
