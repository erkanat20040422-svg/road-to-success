package prompts

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"sort"
	"strings"
	"unicode"
	"unicode/utf8"
)

// promptData — всё, что видят шаблоны. Строки игрока уже очищены clean, в шаблоне их оборачивает q.
type promptData struct {
	Stage     string
	Holland   *hollandView
	Prof      *profView
	Goal      string
	Why       string
	Answer    string
	Draft     string
	Pitch     string
	Question  string // текст вопроса собеседования (с сервера)
	HintTask  string // задание для общего варианта hint; пусто — вариант собеседования
	Letter    letterData
	Questions []string
	Resume    []string
	History   []historyLine
	Skills    string
	QA        []qaView
}

type hollandView struct {
	Code      string // «RI»
	CodeNames string // «Реалистический + Исследовательский»
	Scores    string // «Реалистический 2, Исследовательский 1, …»
}

type profView struct {
	Name, Duty, Skills, Type1, Type2, Edu, Where, Grow, InterviewQuestion string
}

type historyLine struct {
	Player bool
	Text   string
}

type qaView struct {
	N        int
	Question string
	Answer   string
}

var stageIDs = []string{"start", "self", "profession", "level1", "level2", "level3", "level4", "level5", "plan", "final"}

var hintSteps = map[string]bool{"interview": true, "pitch": true, "why": true, "goal": true}

// ── поля data по типам (docs/api.md) ──

type profileNoteData struct {
	HollandAnswers []string `json:"hollandAnswers"`
}

type whyFeedbackData struct {
	ProfessionID   string   `json:"professionId"`
	Why            string   `json:"why"`
	HollandAnswers []string `json:"hollandAnswers"`
}

type letterData struct {
	Subject   string `json:"subject"`
	Greeting  string `json:"greeting"`
	About     string `json:"about"`
	Purpose   string `json:"purpose"`
	Signature string `json:"signature"`
}

type letterFeedbackData struct {
	ProfessionID   string          `json:"professionId"`
	Letter         json.RawMessage `json:"letter"`
	HollandAnswers []string        `json:"hollandAnswers"`
}

type infoInterviewData struct {
	ProfessionID string   `json:"professionId"`
	Questions    []string `json:"questions"`
}

type resumeReviewData struct {
	ProfessionID   string   `json:"professionId"`
	Resume         []string `json:"resume"`
	HollandAnswers []string `json:"hollandAnswers"`
}

type pitchFeedbackData struct {
	ProfessionID   string   `json:"professionId"`
	Pitch          string   `json:"pitch"`
	HollandAnswers []string `json:"hollandAnswers"`
}

type hrReactionData struct {
	ProfessionID  string `json:"professionId"`
	QuestionIndex *int   `json:"questionIndex"`
	Answer        string `json:"answer"`
}

type hintData struct {
	Step          string `json:"step"`
	ProfessionID  string `json:"professionId"`
	QuestionIndex *int   `json:"questionIndex"`
	Draft         string `json:"draft"`
}

type interviewEvalData struct {
	ProfessionID     string   `json:"professionId"`
	InterviewAnswers []string `json:"interviewAnswers"`
}

type careerPlanData struct {
	ProfessionID   string   `json:"professionId"`
	Goal           string   `json:"goal"`
	Skills         []string `json:"skills"`
	HollandAnswers []string `json:"hollandAnswers"`
}

type chatLine struct {
	Role string `json:"role"`
	Text string `json:"text"`
}

type advisorChatData struct {
	Stage          string            `json:"stage"`
	History        []json.RawMessage `json:"history"`
	ProfessionID   string            `json:"professionId"`
	HollandAnswers []string          `json:"hollandAnswers"`
	Goal           string            `json:"goal"`
}

// ── сборка данных по типам ──

func (b *Builder) profileNote(raw json.RawMessage) (*promptData, error) {
	var in profileNoteData
	if err := decode("data", raw, &in); err != nil {
		return nil, err
	}
	h, err := b.holland(in.HollandAnswers, true)
	if err != nil {
		return nil, err
	}
	return &promptData{Holland: h}, nil
}

func (b *Builder) whyFeedback(raw json.RawMessage) (*promptData, error) {
	var in whyFeedbackData
	if err := decode("data", raw, &in); err != nil {
		return nil, err
	}
	d, err := b.base("profession", in.ProfessionID, in.HollandAnswers, true)
	if err != nil {
		return nil, err
	}
	if d.Why, err = playerText("data.why", in.Why, MaxPlayerText, true); err != nil {
		return nil, err
	}
	return d, nil
}

func (b *Builder) letterFeedback(raw json.RawMessage) (*promptData, error) {
	var in letterFeedbackData
	if err := decode("data", raw, &in); err != nil {
		return nil, err
	}
	d, err := b.base("level1", in.ProfessionID, in.HollandAnswers, false)
	if err != nil {
		return nil, err
	}
	if !isObject(in.Letter) {
		return nil, invalid("data.letter", "required object")
	}
	var letter letterData
	if err := decode("data.letter", in.Letter, &letter); err != nil {
		return nil, err
	}
	slots := []struct {
		name string
		src  string
		dst  *string
	}{
		{"subject", letter.Subject, &d.Letter.Subject},
		{"greeting", letter.Greeting, &d.Letter.Greeting},
		{"about", letter.About, &d.Letter.About},
		{"purpose", letter.Purpose, &d.Letter.Purpose},
		{"signature", letter.Signature, &d.Letter.Signature},
	}
	filled := false
	for _, s := range slots {
		v, err := playerText("data.letter."+s.name, s.src, MaxBlock, false)
		if err != nil {
			return nil, err
		}
		*s.dst = v
		filled = filled || v != ""
	}
	if !filled {
		return nil, invalid("data.letter", "all slots are empty")
	}
	return d, nil
}

func (b *Builder) infoInterview(raw json.RawMessage) (*promptData, error) {
	var in infoInterviewData
	if err := decode("data", raw, &in); err != nil {
		return nil, err
	}
	p, err := b.profession(in.ProfessionID, true)
	if err != nil {
		return nil, err
	}
	qs, err := blocks("data.questions", in.Questions, 3, 3)
	if err != nil {
		return nil, err
	}
	return &promptData{Prof: p, Questions: qs}, nil
}

func (b *Builder) resumeReview(raw json.RawMessage) (*promptData, error) {
	var in resumeReviewData
	if err := decode("data", raw, &in); err != nil {
		return nil, err
	}
	d, err := b.base("level4", in.ProfessionID, in.HollandAnswers, false)
	if err != nil {
		return nil, err
	}
	if d.Resume, err = blocks("data.resume", in.Resume, 1, MaxBlocks); err != nil {
		return nil, err
	}
	return d, nil
}

func (b *Builder) pitchFeedback(raw json.RawMessage) (*promptData, error) {
	var in pitchFeedbackData
	if err := decode("data", raw, &in); err != nil {
		return nil, err
	}
	d, err := b.base("level5", in.ProfessionID, in.HollandAnswers, false)
	if err != nil {
		return nil, err
	}
	if d.Pitch, err = playerText("data.pitch", in.Pitch, MaxPlayerText, true); err != nil {
		return nil, err
	}
	return d, nil
}

func (b *Builder) hrReaction(raw json.RawMessage) (*promptData, error) {
	var in hrReactionData
	if err := decode("data", raw, &in); err != nil {
		return nil, err
	}
	p, err := b.profession(in.ProfessionID, true)
	if err != nil {
		return nil, err
	}
	q, err := b.question(p, in.QuestionIndex)
	if err != nil {
		return nil, err
	}
	answer, err := playerText("data.answer", in.Answer, MaxPlayerText, true)
	if err != nil {
		return nil, err
	}
	return &promptData{Prof: p, Question: q, Answer: answer}, nil
}

func (b *Builder) hint(raw json.RawMessage) (*promptData, error) {
	var in hintData
	if err := decode("data", raw, &in); err != nil {
		return nil, err
	}
	if !hintSteps[in.Step] {
		return nil, invalid("data.step", "must be interview, pitch, why or goal")
	}
	p, err := b.profession(in.ProfessionID, true)
	if err != nil {
		return nil, err
	}
	d := &promptData{Prof: p}
	if in.Step == "interview" {
		if d.Question, err = b.question(p, in.QuestionIndex); err != nil {
			return nil, err
		}
	} else {
		if in.QuestionIndex != nil {
			return nil, invalid("data.questionIndex", "allowed only for step interview")
		}
		if d.HintTask, err = b.exec("hint.task."+in.Step, nil); err != nil {
			return nil, err
		}
	}
	if d.Draft, err = playerText("data.draft", in.Draft, MaxPlayerText, false); err != nil {
		return nil, err
	}
	return d, nil
}

func (b *Builder) interviewEval(raw json.RawMessage) (*promptData, error) {
	var in interviewEvalData
	if err := decode("data", raw, &in); err != nil {
		return nil, err
	}
	p, err := b.profession(in.ProfessionID, true)
	if err != nil {
		return nil, err
	}
	if len(in.InterviewAnswers) != 3 {
		return nil, invalid("data.interviewAnswers", "must have exactly 3 answers")
	}
	d := &promptData{Prof: p}
	for i, a := range in.InterviewAnswers {
		answer, err := playerText(fmt.Sprintf("data.interviewAnswers[%d]", i), a, MaxPlayerText, true)
		if err != nil {
			return nil, err
		}
		idx := i
		q, err := b.question(p, &idx)
		if err != nil {
			return nil, err
		}
		d.QA = append(d.QA, qaView{N: i + 1, Question: q, Answer: answer})
	}
	return d, nil
}

func (b *Builder) careerPlan(raw json.RawMessage) (*promptData, error) {
	var in careerPlanData
	if err := decode("data", raw, &in); err != nil {
		return nil, err
	}
	d, err := b.base("plan", in.ProfessionID, in.HollandAnswers, false)
	if err != nil {
		return nil, err
	}
	if d.Goal, err = playerText("data.goal", in.Goal, MaxPlayerText, true); err != nil {
		return nil, err
	}
	if len(in.Skills) < 1 || len(in.Skills) > MaxSkills {
		return nil, invalid("data.skills", "must have 1–4 skills")
	}
	prof := b.c.professions[in.ProfessionID]
	seen := make(map[string]bool, len(in.Skills))
	for i, s := range in.Skills {
		field := fmt.Sprintf("data.skills[%d]", i)
		if !b.c.allowedSkill(prof, s) {
			return nil, invalid(field, "not in the list of skills")
		}
		if seen[s] {
			return nil, invalid(field, "duplicate")
		}
		seen[s] = true
	}
	d.Skills = strings.Join(in.Skills, ", ")
	return d, nil
}

func (b *Builder) advisorChat(raw json.RawMessage) (*promptData, error) {
	var in advisorChatData
	if err := decode("data", raw, &in); err != nil {
		return nil, err
	}
	if !validStage(in.Stage) {
		return nil, invalid("data.stage", "unknown stage")
	}
	label, err := b.exec("stage."+in.Stage, nil)
	if err != nil {
		return nil, err
	}
	d, err := b.withContext(label, in.ProfessionID, false, in.HollandAnswers, false)
	if err != nil {
		return nil, err
	}
	if d.Goal, err = playerText("data.goal", in.Goal, MaxPlayerText, false); err != nil {
		return nil, err
	}
	if len(in.History) < 1 || len(in.History) > MaxChatLines {
		return nil, invalid("data.history", "must have 1–6 lines")
	}
	for i, rawLine := range in.History {
		field := fmt.Sprintf("data.history[%d]", i)
		var l chatLine
		if !isObject(rawLine) {
			return nil, invalid(field, "must be an object")
		}
		if err := decode(field, rawLine, &l); err != nil {
			return nil, err
		}
		if l.Role != "player" && l.Role != "advisor" {
			return nil, invalid(field+".role", "must be player or advisor")
		}
		text, err := playerText(field+".text", l.Text, MaxChatLine, true)
		if err != nil {
			return nil, err
		}
		// Реплика — одна строка диалога: переводы строк не дают дописать «Консультант: …» от себя.
		d.History = append(d.History, historyLine{Player: l.Role == "player", Text: strings.Join(strings.Fields(text), " ")})
	}
	if !d.History[len(d.History)-1].Player {
		return nil, invalid("data.history", "last line must be from player")
	}
	return d, nil
}

// ── общие проверки ──

// base — данные для типов с контекстом игры (ctx): этап, профессия, профиль Холланда.
// Профессия обязательна везде, кроме advisor_chat: там её может ещё не быть.
func (b *Builder) base(stage, professionID string, answers []string, hollandRequired bool) (*promptData, error) {
	label, err := b.exec("stage."+stage, nil)
	if err != nil {
		return nil, err
	}
	return b.withContext(label, professionID, true, answers, hollandRequired)
}

func (b *Builder) withContext(label, professionID string, profRequired bool, answers []string, hollandRequired bool) (*promptData, error) {
	p, err := b.profession(professionID, profRequired)
	if err != nil {
		return nil, err
	}
	h, err := b.holland(answers, hollandRequired)
	if err != nil {
		return nil, err
	}
	return &promptData{Stage: label, Prof: p, Holland: h}, nil
}

func (b *Builder) profession(id string, required bool) (*profView, error) {
	if id == "" {
		if required {
			return nil, invalid("data.professionId", "required")
		}
		return nil, nil
	}
	p, ok := b.c.professions[id]
	if !ok {
		return nil, invalid("data.professionId", "unknown profession")
	}
	return &profView{
		Name:              p.Name,
		Duty:              p.Duty,
		Skills:            strings.Join(p.Skills, ", "),
		Type1:             b.c.types[p.Code[0]].Name,
		Type2:             b.c.types[p.Code[1]].Name,
		Edu:               p.Edu,
		Where:             p.Where,
		Grow:              p.Grow,
		InterviewQuestion: p.InterviewQuestion,
	}, nil
}

// question — вопрос собеседования ivQs[i] для профессии.
func (b *Builder) question(p *profView, idx *int) (string, error) {
	if idx == nil {
		return "", invalid("data.questionIndex", "required")
	}
	if *idx < 0 || *idx > 2 {
		return "", invalid("data.questionIndex", "must be 0, 1 or 2")
	}
	return b.exec(fmt.Sprintf("ivq.%d", *idx), p)
}

// holland считает баллы и код по ответам теста, как holland.ts на клиенте и code() в прототипе.
func (b *Builder) holland(answers []string, required bool) (*hollandView, error) {
	if len(answers) == 0 {
		if required {
			return nil, invalid("data.hollandAnswers", "required")
		}
		return nil, nil
	}
	if len(answers) != 6 {
		return nil, invalid("data.hollandAnswers", "must have exactly 6 answers")
	}
	counts := make(map[string]int, 6)
	for i, a := range answers {
		if len(a) != 1 || !strings.Contains(riasec, a) {
			return nil, invalid(fmt.Sprintf("data.hollandAnswers[%d]", i), "must be one of R I A S E C")
		}
		counts[a]++
	}
	keys := strings.Split(riasec, "")
	sort.SliceStable(keys, func(i, j int) bool { return counts[keys[i]] > counts[keys[j]] })
	code := keys[0] + keys[1]

	scores := make([]string, 0, 6)
	for _, k := range strings.Split(riasec, "") {
		scores = append(scores, fmt.Sprintf("%s %d", b.c.types[k].Name, counts[k]))
	}
	return &hollandView{
		Code:      code,
		CodeNames: b.c.types[keys[0]].Name + " + " + b.c.types[keys[1]].Name,
		Scores:    strings.Join(scores, ", "),
	}, nil
}

func validStage(s string) bool {
	for _, id := range stageIDs {
		if s == id {
			return true
		}
	}
	return false
}

// blocks проверяет список текстов (блоков) от min до max штук, каждый непустой и ≤ MaxBlock.
func blocks(field string, in []string, lo, hi int) ([]string, error) {
	if len(in) < lo || len(in) > hi {
		if lo == hi {
			return nil, invalid(field, fmt.Sprintf("must have exactly %d items", lo))
		}
		return nil, invalid(field, fmt.Sprintf("must have %d–%d items", lo, hi))
	}
	out := make([]string, len(in))
	for i, s := range in {
		v, err := playerText(fmt.Sprintf("%s[%d]", field, i), s, MaxBlock, true)
		if err != nil {
			return nil, err
		}
		out[i] = v
	}
	return out, nil
}

// playerText чистит текст игрока и проверяет длину в символах (кодовых точках).
func playerText(field, s string, limit int, required bool) (string, error) {
	v := clean(s)
	if required && v == "" {
		return "", invalid(field, "required")
	}
	if utf8.RuneCountInString(v) > limit {
		return "", invalid(field, fmt.Sprintf("longer than %d characters", limit))
	}
	return v, nil
}

// clean убирает управляющие символы (кроме перевода строки и табуляции) и пробелы по краям.
func clean(s string) string {
	s = strings.ReplaceAll(s, "\r\n", "\n")
	s = strings.Map(func(r rune) rune {
		switch {
		case r == '\n' || r == '\t':
			return r
		case r == '\r':
			return '\n'
		case unicode.IsControl(r):
			return -1
		}
		return r
	}, s)
	return strings.TrimSpace(s)
}

// decode разбирает объект raw строго: лишнее поле или не тот тип — DataError с путём поля.
// prefix — путь самого объекта: "data", "data.letter", "data.history[2]".
func decode(prefix string, raw json.RawMessage, v any) error {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		return jsonDataError(prefix, err)
	}
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		return invalid(prefix, "trailing data")
	}
	return nil
}

func jsonDataError(prefix string, err error) error {
	var te *json.UnmarshalTypeError
	if errors.As(err, &te) {
		if te.Field == "" {
			return invalid(prefix, "must be an object")
		}
		return invalid(prefix+"."+te.Field, "wrong type")
	}
	const unknown = "json: unknown field "
	if msg := err.Error(); strings.HasPrefix(msg, unknown) {
		return invalid(prefix+"."+strings.Trim(strings.TrimPrefix(msg, unknown), `"`), "unknown field")
	}
	return invalid(prefix, "malformed")
}

func isObject(raw json.RawMessage) bool {
	return bytes.HasPrefix(bytes.TrimSpace(raw), []byte("{"))
}
