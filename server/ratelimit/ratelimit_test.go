package ratelimit

import (
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

// fakeClock — управляемые часы.
type fakeClock struct {
	mu sync.Mutex
	t  time.Time
}

func newClock() *fakeClock { return &fakeClock{t: time.Date(2026, 12, 4, 12, 0, 0, 0, time.UTC)} }

func (c *fakeClock) now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *fakeClock) advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.t = c.t.Add(d)
}

var perHour = func(n int) Rule { return Rule{Limit: n, Per: time.Hour} }

func TestBucketBurstAndRefill(t *testing.T) {
	clock := newClock()
	l := New(WithClock(clock.now))
	c := Check{Key: "s:a", Rule: perHour(40)}

	for i := 0; i < 40; i++ {
		if ok, _ := l.Allow(c); !ok {
			t.Fatalf("запрос %d отклонён, а лимит 40", i+1)
		}
	}
	ok, wait := l.Allow(c)
	if ok {
		t.Fatal("41-й запрос пропущен")
	}
	// 40 в час — токен раз в 90 секунд.
	if wait <= 89*time.Second || wait > 90*time.Second {
		t.Errorf("retryAfter = %v, want ≈ 90s", wait)
	}

	clock.advance(89 * time.Second)
	if ok, _ := l.Allow(c); ok {
		t.Error("через 89 с токен ещё не должен появиться")
	}
	clock.advance(time.Second)
	if ok, _ := l.Allow(c); !ok {
		t.Error("через 90 с токен должен появиться")
	}
	if ok, _ := l.Allow(c); ok {
		t.Error("появился только один токен, второй запрос должен быть отклонён")
	}

	// За час бакет пополняется до краёв, но не больше.
	clock.advance(5 * time.Hour)
	for i := 0; i < 40; i++ {
		if ok, _ := l.Allow(c); !ok {
			t.Fatalf("после простоя запрос %d отклонён", i+1)
		}
	}
	if ok, _ := l.Allow(c); ok {
		t.Error("после простоя бакет переполнился больше лимита")
	}
}

func TestKeysAreIndependent(t *testing.T) {
	l := New(WithClock(newClock().now))
	a := Check{Key: "s:a", Rule: perHour(1)}
	b := Check{Key: "s:b", Rule: perHour(1)}
	if ok, _ := l.Allow(a); !ok {
		t.Fatal("a отклонён")
	}
	if ok, _ := l.Allow(b); !ok {
		t.Fatal("b отклонён из-за чужого ключа")
	}
}

// Отказ одного бакета не тратит токен другого: иначе исчерпанная сессия съедала бы лимит IP.
func TestAllowIsAtomic(t *testing.T) {
	l := New(WithClock(newClock().now))
	session := Check{Key: "s:a", Rule: perHour(2)}
	ip := Check{Key: "ip:1.2.3.4", Rule: perHour(5)}

	for i := 0; i < 2; i++ {
		if ok, _ := l.Allow(ip, session); !ok {
			t.Fatalf("запрос %d отклонён", i+1)
		}
	}
	for i := 0; i < 10; i++ {
		if ok, _ := l.Allow(ip, session); ok {
			t.Fatal("сессия исчерпана, а запрос пропущен")
		}
	}
	// У IP осталось 3 токена: другая сессия (или запрос без сессии) их получает.
	for i := 0; i < 3; i++ {
		if ok, _ := l.Allow(ip); !ok {
			t.Fatalf("IP-лимит потрачен отклонёнными запросами: запрос %d отклонён", i+1)
		}
	}
	if ok, _ := l.Allow(ip); ok {
		t.Error("IP-лимит 5, а пропущен 6-й")
	}
}

func TestRetryAfterIsMaxOfEmptyBuckets(t *testing.T) {
	l := New(WithClock(newClock().now))
	fast := Check{Key: "a", Rule: Rule{Limit: 1, Per: time.Minute}}
	slow := Check{Key: "b", Rule: Rule{Limit: 1, Per: time.Hour}}
	l.Allow(fast, slow)
	ok, wait := l.Allow(fast, slow)
	if ok || wait != time.Hour {
		t.Errorf("Allow = %v, %v; want false, 1h", ok, wait)
	}
}

func TestSkipsEmptyKeyAndBadRule(t *testing.T) {
	l := New()
	for i := 0; i < 100; i++ {
		if ok, _ := l.Allow(Check{Key: "", Rule: perHour(1)}, Check{Key: "x", Rule: Rule{}}); !ok {
			t.Fatal("пустой ключ и нулевое правило не должны ограничивать")
		}
	}
	if l.Len() != 0 {
		t.Errorf("Len = %d, want 0", l.Len())
	}
}

func TestSweepDropsFullBuckets(t *testing.T) {
	clock := newClock()
	l := New(WithClock(clock.now), WithSweepInterval(10*time.Minute))
	rule := perHour(2) // токен возвращается за 30 минут
	l.Allow(Check{Key: "old", Rule: rule})

	clock.advance(20 * time.Minute) // old ещё не полный — очистка его оставляет
	l.Allow(Check{Key: "new", Rule: rule})
	if l.Len() != 2 {
		t.Fatalf("Len = %d, want 2", l.Len())
	}

	clock.advance(20 * time.Minute) // old: 40 мин — полный, удаляется; new: 20 мин — остаётся
	l.Allow(Check{Key: "other", Rule: rule})
	if l.Len() != 2 { // new и other
		t.Errorf("после очистки Len = %d, want 2", l.Len())
	}
}

func TestConcurrentAllow(t *testing.T) {
	l := New()
	c := Check{Key: "s:a", Rule: perHour(100)}
	var wg sync.WaitGroup
	var mu sync.Mutex
	allowed := 0
	for i := 0; i < 300; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if ok, _ := l.Allow(c); ok {
				mu.Lock()
				allowed++
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	if allowed != 100 {
		t.Errorf("пропущено %d, want 100", allowed)
	}
}

func TestClientIP(t *testing.T) {
	tests := []struct {
		name    string
		remote  string
		xff     []string
		trusted int
		want    string
	}{
		{"без заголовка — адрес соединения", "10.0.0.7:5555", nil, 1, "10.0.0.7"},
		{"один прокси — правый элемент", "10.0.0.1:1", []string{"203.0.113.9"}, 1, "203.0.113.9"},
		{"подделанный левый элемент не учитывается", "10.0.0.1:1", []string{"1.1.1.1, 203.0.113.9"}, 1, "203.0.113.9"},
		{"подделка в отдельном заголовке", "10.0.0.1:1", []string{"6.6.6.6", "203.0.113.9"}, 1, "203.0.113.9"},
		{"два прокси", "10.0.0.2:1", []string{"6.6.6.6, 203.0.113.9, 10.0.0.1"}, 2, "203.0.113.9"},
		{"прокси меньше, чем доверенных", "10.0.0.2:1", []string{"203.0.113.9"}, 2, "203.0.113.9"},
		{"TRUSTED_PROXIES=0 — заголовок игнорируется", "10.0.0.7:5555", []string{"203.0.113.9"}, 0, "10.0.0.7"},
		{"мусор в заголовке — адрес соединения", "10.0.0.7:5555", []string{"1.1.1.1, not-an-ip"}, 1, "10.0.0.7"},
		{"адрес с портом", "10.0.0.1:1", []string{"203.0.113.9:4444"}, 1, "203.0.113.9"},
		{"IPv4 в IPv6", "10.0.0.1:1", []string{"::ffff:203.0.113.9"}, 1, "203.0.113.9"},
		{"IPv6 сводится к /64", "10.0.0.1:1", []string{"2001:db8:1:2:aaaa:bbbb:cccc:dddd"}, 1, "2001:db8:1:2::/64"},
		{"IPv6 в скобках с портом", "10.0.0.1:1", []string{"[2001:db8:1:2::5]:443"}, 1, "2001:db8:1:2::/64"},
		{"IPv6 соединения", "[2001:db8:1:2::5]:5555", nil, 1, "2001:db8:1:2::/64"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := httptest.NewRequest("POST", "/api/ask", nil)
			r.RemoteAddr = tt.remote
			for _, v := range tt.xff {
				r.Header.Add("X-Forwarded-For", v)
			}
			if got := ClientIP(r, tt.trusted); got != tt.want {
				t.Errorf("ClientIP = %q, want %q", got, tt.want)
			}
		})
	}
}

// Один клиент за прокси, меняющий левую часть X-Forwarded-For, не получает новых лимитов.
func TestSpoofedForwardedForDoesNotBypassLimit(t *testing.T) {
	l := New(WithClock(newClock().now))
	allowed := 0
	for i := 0; i < 10; i++ {
		r := httptest.NewRequest("POST", "/api/ask", nil)
		r.RemoteAddr = "10.0.0.1:1"
		r.Header.Set("X-Forwarded-For", "198.51.100."+string(rune('0'+i))+", 203.0.113.9")
		if ok, _ := l.Allow(Check{Key: "ip:" + ClientIP(r, 1), Rule: perHour(3)}); ok {
			allowed++
		}
	}
	if allowed != 3 {
		t.Errorf("пропущено %d, want 3", allowed)
	}
}
