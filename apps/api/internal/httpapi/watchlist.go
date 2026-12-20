package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"sync"
	"time"

	"sarwa/api/internal/watchlist"
)

type registrationLimit struct {
	mu     sync.Mutex
	window time.Time
	count  int
}

// Cap creation on this single-process demo. Existing installations are unaffected.
func (d *registrationLimit) allowRegistration(now time.Time) bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	if now.Sub(d.window) >= time.Minute {
		d.window = now
		d.count = 0
	}
	if d.count >= 120 {
		return false
	}
	d.count++
	return true
}

func (s *server) register(w http.ResponseWriter, r *http.Request) {
	if !s.registrations.allowRegistration(time.Now()) {
		w.Header().Set("Retry-After", "60")
		reject(w, http.StatusTooManyRequests)
		return
	}

	token, err := watchlist.Register(r.Context(), s.lists)
	if err != nil {
		unavailable(w, "register installation", err)
		return
	}
	reply(w, 201, map[string]string{"token": token})
}

func (s *server) watch(w http.ResponseWriter, r *http.Request) {
	token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	if !ok || len(token) != 64 {
		reject(w, 401)
		return
	}
	key := watchlist.HashToken(token)
	fail := func(err error) {
		if errors.Is(err, watchlist.ErrUnknownInstallation) {
			reject(w, 401)
		} else {
			unavailable(w, "watchlist", err)
		}
	}
	if r.Method == http.MethodGet {
		entries, err := s.lists.List(r.Context(), key)
		if err != nil {
			fail(err)
			return
		}
		reply(w, 200, map[string]any{"items": entries})
		return
	}
	symbol := r.PathValue("symbol")
	quote, ok := s.market.Snapshot().Lookup(symbol)
	if !ok {
		reject(w, 404)
		return
	}
	var body watchlist.Entry
	if json.NewDecoder(r.Body).Decode(&body) != nil {
		reject(w, 400)
		return
	}
	e, err := body.Change(symbol, r.Method == http.MethodPut)
	if err != nil {
		reject(w, 400)
		return
	}
	if e.Active && e.Added.After(quote.At) {
		// A save from the future would have no history to chart.
		e.Added, e.Price = quote.At, quote.Price
	}
	saved, err := s.lists.Save(r.Context(), key, e)
	if err != nil {
		fail(err)
		return
	}
	if saved.ConflictsWith(e) {
		reply(w, 409, saved)
		return
	}
	reply(w, 200, saved)
}
