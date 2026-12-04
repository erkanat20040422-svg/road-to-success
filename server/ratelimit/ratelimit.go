// Package ratelimit — лимиты запросов к ИИ: token bucket в памяти по произвольным ключам
// (сессия, IP) и определение IP клиента за доверенными прокси.
package ratelimit

import (
	"math"
	"sync"
	"time"
)

// Rule — Limit запросов за Per. Бакет вмещает Limit токенов и пополняется равномерно: Limit за Per.
type Rule struct {
	Limit int
	Per   time.Duration
}

func (r Rule) valid() bool { return r.Limit > 0 && r.Per > 0 }

// rate — токенов в секунду.
func (r Rule) rate() float64 { return float64(r.Limit) / r.Per.Seconds() }

// Check — какой бакет проверить: ключ (например, "ip:1.2.3.4") и правило для него.
type Check struct {
	Key  string
	Rule Rule
}

type bucket struct {
	tokens float64
	last   time.Time
	rule   Rule
}

// level — сколько токенов в бакете к моменту now.
func (b *bucket) level(now time.Time) float64 {
	elapsed := now.Sub(b.last).Seconds()
	if elapsed < 0 {
		elapsed = 0
	}
	return math.Min(float64(b.rule.Limit), b.tokens+elapsed*b.rule.rate())
}

// Limiter хранит бакеты по ключам. Безопасен для одновременного использования.
// Полный бакет ничем не отличается от отсутствующего, поэтому такие ключи периодически удаляются.
type Limiter struct {
	mu         sync.Mutex
	buckets    map[string]*bucket
	now        func() time.Time
	sweepEvery time.Duration
	lastSweep  time.Time
}

// Option настраивает Limiter.
type Option func(*Limiter)

// WithClock подменяет часы (для тестов).
func WithClock(now func() time.Time) Option { return func(l *Limiter) { l.now = now } }

// WithSweepInterval задаёт, как часто удалять полные бакеты (по умолчанию раз в 10 минут).
func WithSweepInterval(d time.Duration) Option { return func(l *Limiter) { l.sweepEvery = d } }

// New создаёт пустой Limiter.
func New(opts ...Option) *Limiter {
	l := &Limiter{buckets: make(map[string]*bucket), now: time.Now, sweepEvery: 10 * time.Minute}
	for _, o := range opts {
		o(l)
	}
	l.lastSweep = l.now()
	return l
}

// Allow пропускает запрос, только если во всех бакетах есть токен, и тогда списывает по токену из каждого.
// Если хоть один пуст, ничего не списывается, а retryAfter — когда появится токен во всех пустых.
// Проверки с пустым ключом или неположительным правилом пропускаются.
func (l *Limiter) Allow(checks ...Check) (ok bool, retryAfter time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := l.now()
	if now.Sub(l.lastSweep) >= l.sweepEvery {
		l.sweep(now)
		l.lastSweep = now
	}

	levels := make([]float64, len(checks))
	denied := false
	for i, c := range checks {
		if c.Key == "" || !c.Rule.valid() {
			continue
		}
		level := float64(c.Rule.Limit) // нового ключа ещё нет — бакет полный
		if b, found := l.buckets[c.Key]; found {
			b.rule = c.Rule
			level = b.level(now)
		}
		levels[i] = level
		if level < 1 {
			denied = true
			wait := time.Duration((1 - level) / c.Rule.rate() * float64(time.Second))
			if wait > retryAfter {
				retryAfter = wait
			}
		}
	}
	if denied {
		if retryAfter <= 0 {
			retryAfter = time.Nanosecond
		}
		return false, retryAfter
	}
	for i, c := range checks {
		if c.Key == "" || !c.Rule.valid() {
			continue
		}
		l.buckets[c.Key] = &bucket{tokens: levels[i] - 1, last: now, rule: c.Rule}
	}
	return true, 0
}

// sweep удаляет бакеты, которые успели пополниться до краёв.
func (l *Limiter) sweep(now time.Time) {
	for k, b := range l.buckets {
		if b.level(now) >= float64(b.rule.Limit) {
			delete(l.buckets, k)
		}
	}
}

// Len — число хранимых ключей (для тестов и метрик).
func (l *Limiter) Len() int {
	l.mu.Lock()
	defer l.mu.Unlock()
	return len(l.buckets)
}
