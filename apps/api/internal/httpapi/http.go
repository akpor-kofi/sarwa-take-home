package httpapi

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"sarwa/api/internal/market"
	"sarwa/api/internal/watchlist"
)

// The in-memory demo serves generated history without an archive.
type Archive interface {
	Ping(context.Context) error
	ReadCloses(context.Context, *market.History) error
}

type server struct {
	market        *market.Simulator
	lists         watchlist.Repository
	archive       Archive
	registrations registrationLimit
	webOrigin     string
}

func New(m *market.Simulator, lists watchlist.Repository, archive Archive, webOrigin string) http.Handler {
	s := &server{market: m, lists: lists, archive: archive, webOrigin: webOrigin}
	return s.router()
}

func reply(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

func reject(w http.ResponseWriter, status int) {
	reply(w, status, map[string]string{"error": http.StatusText(status)})
}

func unavailable(w http.ResponseWriter, operation string, err error) {
	slog.Error(operation, "error", err)
	reject(w, http.StatusServiceUnavailable)
}

func (s *server) router() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health/live", func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) })
	mux.HandleFunc("GET /health/ready", func(w http.ResponseWriter, r *http.Request) {
		if s.archive != nil {
			if err := s.archive.Ping(r.Context()); err != nil {
				unavailable(w, "readiness", err)
				return
			}
		}
		w.WriteHeader(200)
	})
	mux.HandleFunc("GET /v1/stocks", s.list)
	mux.HandleFunc("GET /v1/stocks/{symbol}", s.detail)
	mux.HandleFunc("GET /v1/stocks/{symbol}/history", s.history)
	mux.HandleFunc("GET /v1/stream", s.stream)
	mux.HandleFunc("POST /v1/installations", s.register)
	mux.HandleFunc("GET /v1/watchlist", s.watch)
	mux.HandleFunc("PUT /v1/watchlist/{symbol}", s.watch)
	mux.HandleFunc("DELETE /v1/watchlist/{symbol}", s.watch)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type,Authorization")
		w.Header().Set("Access-Control-Allow-Methods", "GET,POST,DELETE,PUT,OPTIONS")
		w.Header().Set("Cache-Control", "no-store")
		if r.Method == "OPTIONS" {
			w.WriteHeader(204)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 4096)
		mux.ServeHTTP(w, r)
	})
}

func (s *server) list(w http.ResponseWriter, r *http.Request) {
	params := r.URL.Query()
	limit, err := strconv.Atoi(params.Get("limit"))
	if params.Get("limit") == "" {
		limit = 25
		err = nil
	}
	cursor, err2 := strconv.Atoi(params.Get("cursor"))
	if params.Get("cursor") == "" {
		cursor = 0
		err2 = nil
	}
	snapshot := s.market.Snapshot()
	if err != nil || err2 != nil || limit < 1 || limit > 100 || cursor < 0 || cursor > snapshot.Size() {
		reject(w, 400)
		return
	}
	selected := map[string]bool{}
	if raw := params.Get("symbols"); raw != "" {
		for _, v := range strings.Split(raw, ",") {
			selected[v] = true
		}
	}

	items, offset := snapshot.Page(cursor, limit, params.Get("query"), selected)
	var next *string
	if offset != 0 {
		v := strconv.Itoa(offset)
		next = &v
	}
	reply(w, 200, map[string]any{"items": items, "nextCursor": next})
}

func (s *server) detail(w http.ResponseWriter, r *http.Request) {
	q, ok := s.market.Snapshot().Lookup(r.PathValue("symbol"))
	if !ok {
		reject(w, 404)
		return
	}
	reply(w, 200, q)
}

func (s *server) history(w http.ResponseWriter, r *http.Request) {
	q, ok := s.market.Snapshot().Lookup(r.PathValue("symbol"))
	if !ok {
		reject(w, 404)
		return
	}
	var since time.Time
	if raw := r.URL.Query().Get("since"); raw != "" {
		var err error
		since, err = time.Parse(time.RFC3339, raw)
		// Zero means the query parameter was omitted.
		if err != nil || since.IsZero() {
			reject(w, 400)
			return
		}
	}
	h, err := q.History(r.URL.Query().Get("period"), since)
	if err != nil {
		reject(w, 400)
		return
	}
	if s.archive != nil {
		// Archived closes match the generated ones, so a slow or missing database
		// must not cost the reader their chart.
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if err := s.archive.ReadCloses(ctx, &h); err != nil {
			slog.Warn("serving generated history", "error", err)
		}
	}
	reply(w, 200, h)
}
