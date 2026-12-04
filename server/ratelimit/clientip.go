package ratelimit

import (
	"net"
	"net/http"
	"net/netip"
	"strings"
)

// ClientIP возвращает ключ клиента для лимита по IP.
//
// trustedProxies — сколько доверенных прокси стоит перед сервером (Railway — 1). Каждый прокси
// дописывает в X-Forwarded-For справа адрес того, кто к нему подключился, поэтому адрес клиента —
// trustedProxies-й элемент справа. Всё левее мог написать сам клиент, это не учитывается.
// Без заголовка или при trustedProxies = 0 берётся адрес соединения.
//
// IPv6 сводится к сети /64: адресов в ней у одного клиента сколько угодно.
// Результат — только ключ лимита, в лог его писать нельзя.
func ClientIP(r *http.Request, trustedProxies int) string {
	if trustedProxies > 0 {
		var hops []string
		for _, h := range r.Header.Values("X-Forwarded-For") {
			for _, p := range strings.Split(h, ",") {
				if p = strings.TrimSpace(p); p != "" {
					hops = append(hops, p)
				}
			}
		}
		if len(hops) > 0 {
			i := len(hops) - trustedProxies
			if i < 0 {
				i = 0 // прокси меньше, чем ожидалось: берём самый дальний известный адрес
			}
			if a, ok := parseAddr(hops[i]); ok {
				return key(a)
			}
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	if a, ok := parseAddr(host); ok {
		return key(a)
	}
	return host
}

// parseAddr понимает «1.2.3.4», «1.2.3.4:5678», «::1», «[::1]», «[::1]:5678».
func parseAddr(s string) (netip.Addr, bool) {
	if a, err := netip.ParseAddr(s); err == nil {
		return a, true
	}
	if ap, err := netip.ParseAddrPort(s); err == nil {
		return ap.Addr(), true
	}
	if a, err := netip.ParseAddr(strings.TrimSuffix(strings.TrimPrefix(s, "["), "]")); err == nil {
		return a, true
	}
	return netip.Addr{}, false
}

func key(a netip.Addr) string {
	a = a.Unmap().WithZone("")
	if a.Is4() {
		return a.String()
	}
	p, err := a.Prefix(64)
	if err != nil {
		return a.String()
	}
	return p.String()
}
