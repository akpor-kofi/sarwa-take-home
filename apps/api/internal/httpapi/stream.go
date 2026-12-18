package httpapi

import (
	"context"
	"net/http"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"

	"sarwa/api/internal/market"
)

type subscription struct {
	Type    string   `json:"type"`
	Symbols []string `json:"symbols"`
}

func (s *server) stream(w http.ResponseWriter, r *http.Request) {
	opts := websocket.AcceptOptions{OriginPatterns: []string{"localhost:*", "127.0.0.1:*"}}
	if allowed := s.webOrigin; allowed != "" {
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
		quotes := s.market.Snapshot()
		batch := make([]market.Quote, 0, len(symbols))
		for _, key := range symbols {
			if q, ok := quotes.Lookup(key); ok && !q.At.Equal(sent[key]) {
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
