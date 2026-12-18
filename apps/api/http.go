package main

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
)

type server struct {
	market *market
	db     *store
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
		if s.db.pool != nil {
			if err := s.db.pool.Ping(r.Context()); err != nil {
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
	if err != nil || err2 != nil || limit < 1 || limit > 100 || cursor < 0 || cursor > len(s.market.symbols) {
		reject(w, 400)
		return
	}
	filter := strings.ToLower(strings.TrimSpace(params.Get("query")))
	selected := map[string]bool{}
	if raw := params.Get("symbols"); raw != "" {
		for _, v := range strings.Split(raw, ",") {
			selected[v] = true
		}
	}
	quotes := *s.market.latest.Load()
	items := []stock{}
	var next *string
	for i := cursor; i < len(s.market.symbols); i++ {
		key := s.market.symbols[i]
		q := quotes[key]
		if len(selected) > 0 && !selected[key] || !strings.Contains(strings.ToLower(q.Symbol+" "+q.Name), filter) {
			continue
		}
		if len(items) == limit {
			v := strconv.Itoa(i)
			next = &v
			break
		}
		items = append(items, q)
	}
	reply(w, 200, map[string]any{"items": items, "nextCursor": next})
}

func (s *server) detail(w http.ResponseWriter, r *http.Request) {
	q, ok := (*s.market.latest.Load())[r.PathValue("symbol")]
	if !ok {
		reject(w, 404)
		return
	}
	reply(w, 200, q)
}

func (s *server) history(w http.ResponseWriter, r *http.Request) {
	q, ok := (*s.market.latest.Load())[r.PathValue("symbol")]
	if !ok {
		reject(w, 404)
		return
	}
	p := r.URL.Query().Get("period")
	switch p {
	case "1D", "1W", "1M", "YTD", "1Y":
	default:
		reject(w, 400)
		return
	}
	var since time.Time
	if raw := r.URL.Query().Get("since"); raw != "" {
		var err error
		since, err = time.Parse(time.RFC3339, raw)
		if err != nil || since.Before(q.At.AddDate(-1, -1, 0)) || since.After(q.At) {
			reject(w, 400)
			return
		}
	}
	h := q.history(p, since)
	if err := s.db.readCloses(r.Context(), &h); err != nil {
		unavailable(w, "read closes", err)
		return
	}
	reply(w, 200, h)
}

type subscription struct {
	Type    string   `json:"type"`
	Symbols []string `json:"symbols"`
}

func (s *server) stream(w http.ResponseWriter, r *http.Request) {
	opts := websocket.AcceptOptions{OriginPatterns: []string{"localhost:*", "127.0.0.1:*"}}
	if allowed := os.Getenv("WEB_ORIGIN"); allowed != "" {
		opts.OriginPatterns = append(opts.OriginPatterns, allowed)
	}
	conn, err := websocket.Accept(w, r, &opts)
	if err != nil {
		return
	}
	defer conn.CloseNow()
	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	updates := make(chan []string)
	go func() {
		defer cancel()
		for {
			var req subscription
			if wsjson.Read(ctx, conn, &req) != nil {
				return
			}
			if req.Type != "subscribe" || len(req.Symbols) > 250 {
				conn.Close(websocket.StatusPolicyViolation, "expected up to 250 symbols")
				return
			}
			select {
			case updates <- req.Symbols:
			case <-ctx.Done():
				return
			}
		}
	}()
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	var symbols []string

	last := time.Now()
	sent := make(map[string]time.Time)
	for {
		snapshot := false
		select {
		case <-ctx.Done():
			return
		case symbols = <-updates:
			// Every replacement subscription starts with a complete snapshot.
			snapshot = true
			clear(sent)
		case <-ticker.C:
			if symbols == nil {
				continue
			}
		}
		quotes := *s.market.latest.Load()
		batch := make([]stock, 0, len(symbols))
		for _, key := range symbols {
			if q, ok := quotes[key]; ok && !q.At.Equal(sent[key]) {
				sent[key] = q.At
				batch = append(batch, q)
			}
		}
		if !snapshot && len(batch) == 0 && time.Since(last) < 10*time.Second {
			continue
		}
		deadline, stop := context.WithTimeout(ctx, 4*time.Second)
		err = wsjson.Write(deadline, conn, map[string]any{"type": "quotes", "updates": batch})
		stop()
		if err != nil {
			return
		}
		last = time.Now()
	}
}
