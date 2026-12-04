package prompts

import (
	"encoding/json"
	"fmt"
	"io/fs"
)

// riasec — порядок типов Холланда: так их перечисляют баллы и так разрешается ничья в коде.
const riasec = "RIASEC"

// Profession — профессия из shared/professions.json.
type Profession struct {
	ID                string    `json:"id"`
	Name              string    `json:"name"`
	Code              [2]string `json:"code"`
	Duty              string    `json:"duty"`
	Skills            []string  `json:"skills"`
	Edu               string    `json:"edu"`
	Where             string    `json:"where"`
	Grow              string    `json:"grow"`
	InterviewQuestion string    `json:"interviewQuestion"`
}

// HollandType — тип Холланда из shared/holland.json.
type HollandType struct {
	Name string `json:"name"`
	Desc string `json:"desc"`
}

// Content — данные игры, которые сервер подставляет в промпты сам, не доверяя клиенту.
type Content struct {
	professions map[string]Profession
	types       map[string]HollandType
	soft        []string
}

// LoadContent читает holland.json, professions.json и skills.json из корня fsys
// (на сервере это server/content/, копия shared/) и проверяет, что их хватает для промптов.
func LoadContent(fsys fs.FS) (*Content, error) {
	var holland struct {
		Types map[string]HollandType `json:"types"`
	}
	var professions []Profession
	var skills struct {
		Soft []string `json:"soft"`
	}
	for name, v := range map[string]any{
		"holland.json":     &holland,
		"professions.json": &professions,
		"skills.json":      &skills,
	} {
		b, err := fs.ReadFile(fsys, name)
		if err != nil {
			return nil, fmt.Errorf("prompts: %w", err)
		}
		if err := json.Unmarshal(b, v); err != nil {
			return nil, fmt.Errorf("prompts: %s: %w", name, err)
		}
	}

	c := &Content{
		professions: make(map[string]Profession, len(professions)),
		types:       holland.Types,
		soft:        skills.Soft,
	}
	for _, k := range riasec {
		if t, ok := c.types[string(k)]; !ok || t.Name == "" {
			return nil, fmt.Errorf("prompts: holland.json: нет типа %c", k)
		}
	}
	if len(professions) == 0 {
		return nil, fmt.Errorf("prompts: professions.json пуст")
	}
	for _, p := range professions {
		if p.ID == "" || p.Name == "" || p.Duty == "" || len(p.Skills) == 0 || p.InterviewQuestion == "" {
			return nil, fmt.Errorf("prompts: professions.json: у профессии %q не заполнены поля", p.ID)
		}
		for _, k := range p.Code {
			if _, ok := c.types[k]; !ok {
				return nil, fmt.Errorf("prompts: professions.json: у профессии %q неизвестный тип %q", p.ID, k)
			}
		}
		if _, dup := c.professions[p.ID]; dup {
			return nil, fmt.Errorf("prompts: professions.json: повтор id %q", p.ID)
		}
		c.professions[p.ID] = p
	}
	return c, nil
}

// allowedSkill — навык из списка для выбора в плане: навыки профессии, затем soft.
func (c *Content) allowedSkill(p Profession, s string) bool {
	for _, list := range [][]string{p.Skills, c.soft} {
		for _, v := range list {
			if v == s {
				return true
			}
		}
	}
	return false
}
