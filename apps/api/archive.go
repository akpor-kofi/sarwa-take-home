package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"time"

	"github.com/jackc/pgx/v5"
)

// One close per instrument per minute. Quotes go straight to the live gateway
// so a paused history consumer never holds up a subscriber.
type closeBatch struct {
	At       time.Time      `json:"at"`
	Interval int            `json:"interval"`
	Prices   map[string]int `json:"prices"`
}

func (m *market) closes(day time.Time, sec, interval int) closeBatch {
	b := closeBatch{day.Add(time.Duration(sec) * time.Second), interval, make(map[string]int, len(m.symbols))}
	for symbol, a := range m.instruments {
		b.Prices[symbol] = a.session(day).price(sec)
	}
	return b
}

// Seed only completed observations. COPY and the first checkpoint become
// visible together, including on a process restart during initialization.
func (s *server) seed(ctx context.Context) error {
	return pgx.BeginFunc(ctx, s.db.pool, func(tx pgx.Tx) error {
		var seeded bool
		if err := tx.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM bars)").Scan(&seeded); err != nil || seeded {
			return err
		}
		day, elapsed := s.market.clock(time.Now())
		dates := dailyDates(day, "", day.AddDate(-1, -1, 0))
		var rows [][]any
		for i, d := range dates {
			for _, symbol := range s.market.symbols[:min(len(s.market.symbols), 100)] {
				session := s.market.instruments[symbol].session(d)
				end := session.duration
				if d.Equal(day) {
					end = elapsed
				} else {
					rows = append(rows, []any{symbol, 86400, d.Add(time.Duration(end) * time.Second), session.end})
				}
				if i >= len(dates)-5 {
					for sec := 0; sec <= end; sec += 60 {
						rows = append(rows, []any{symbol, 60, d.Add(time.Duration(sec) * time.Second), session.price(sec)})
					}
				}
			}
		}
		_, err := tx.CopyFrom(ctx, pgx.Identifier{"bars"}, []string{"symbol", "interval_seconds", "stamp", "price_minor"}, pgx.CopyFromRows(rows))
		return err
	})
}

func (d *store) persist(ctx context.Context, batches []closeBatch, stream, offset string) error {
	return pgx.BeginFunc(ctx, d.pool, func(tx pgx.Tx) error {
		for _, b := range batches {
			keys := make([]string, 0, len(b.Prices))
			prices := make([]int32, 0, len(b.Prices))
			for k, p := range b.Prices {
				keys = append(keys, k)
				prices = append(prices, int32(p))
			}
			_, err := tx.Exec(ctx, `INSERT INTO bars(symbol,interval_seconds,stamp,price_minor)
 SELECT symbol,$1,$2,price FROM unnest($3::text[],$4::integer[]) AS t(symbol,price)
 ON CONFLICT DO NOTHING`, b.Interval, b.At, keys, prices)
			if err != nil {
				return err
			}
		}
		if stream == "" {
			return nil
		}
		_, err := tx.Exec(ctx, `INSERT INTO stream_checkpoint VALUES($1,$2)
 ON CONFLICT(stream) DO UPDATE SET next_offset=excluded.next_offset`, stream, offset)
		return err
	})
}

var streamHTTP = &http.Client{Timeout: 8 * time.Second}

func transfer(ctx context.Context, method, endpoint string, data []byte) ([]byte, string, error) {
	req, err := http.NewRequestWithContext(ctx, method, endpoint, bytes.NewReader(data))
	if err != nil {
		return nil, "", err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := streamHTTP.Do(req)
	if err != nil {
		return nil, "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode/100 != 2 {
		return nil, "", fmt.Errorf("stream %s: %s", method, resp.Status)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 16<<20))
	return body, resp.Header.Get("Stream-Next-Offset"), err
}

func (d *store) catchUp(ctx context.Context, stream string) error {
	var offset string
	err := d.pool.QueryRow(ctx, "SELECT COALESCE((SELECT next_offset FROM stream_checkpoint WHERE stream=$1),'-1')", stream).Scan(&offset)
	if err != nil {
		return err
	}
	body, next, err := transfer(ctx, "GET", stream+"?offset="+url.QueryEscape(offset), nil)
	if err != nil || next == offset {
		return err
	}
	if next == "" {
		return fmt.Errorf("missing stream offset")
	}
	var events []closeBatch
	if err = json.Unmarshal(body, &events); err != nil {
		return err
	}
	return d.persist(ctx, events, stream, next)
}

func (s *server) archive(ctx context.Context, stream string) {
	if stream != "" {
		for {
			if _, _, err := transfer(ctx, "PUT", stream, nil); err == nil {
				break
			} else {
				slog.Warn("stream creation", "error", err)
			}
			select {
			case <-ctx.Done():
				return
			case <-time.After(5 * time.Second):
			}
		}
		go func() {
			ticker := time.NewTicker(5 * time.Second)
			defer ticker.Stop()
			for {
				if err := s.db.catchUp(ctx, stream); err != nil {
					slog.Warn("history consumer", "error", err)
				}
				select {
				case <-ctx.Done():
					return
				case <-ticker.C:
				}
			}
		}()
	}
	// Resume from the last materialized minute. Duplicate appends after a crash
	// are safe because the storage key is (symbol, interval, timestamp).
	var cursor time.Time
	if err := s.db.pool.QueryRow(ctx, "SELECT max(stamp) FROM bars WHERE interval_seconds=60").Scan(&cursor); err != nil {
		slog.Error("history cursor", "error", err)
		return
	}
	cursor = cursor.In(eastern)
	for {
		day := time.Date(cursor.Year(), cursor.Month(), cursor.Day(), 9, 30, 0, 0, eastern)
		sec := int(cursor.Sub(day).Seconds()) + 60
		if sec > minutes(day)*60 {
			day = nextDay(day, 1)
			sec = 0
		}
		next := day.Add(time.Duration(sec) * time.Second)
		latest := (*s.market.latest.Load())[s.market.symbols[0]]
		if next.After(latest.At) {
			select {
			case <-ctx.Done():
				return
			case <-time.After(2 * time.Second):
				continue
			}
		}
		batch := []closeBatch{s.market.closes(day, sec, 60)}
		if sec == minutes(day)*60 {
			batch = append(batch, s.market.closes(day, sec, 86400))
		}
		var err error
		if stream == "" {
			err = s.db.persist(ctx, batch, "", "")
		} else {
			payload, _ := json.Marshal(batch)
			_, _, err = transfer(ctx, "POST", stream, payload)
		}
		if err == nil {
			cursor = next
			continue
		}
		slog.Warn("history append", "error", err)
		select {
		case <-ctx.Done():
			return
		case <-time.After(5 * time.Second):
		}
	}
}

// Overlay materialized closes on the deterministic history grid. During a
// consumer outage the simulator supplies gaps and always owns the live tail.
func (d *store) readCloses(ctx context.Context, h *history) error {
	if d.pool == nil || len(h.Points) < 2 {
		return nil
	}
	times := make([]time.Time, len(h.Points)-1)
	index := make(map[int64]int, len(times))
	for i := range times {
		times[i] = h.Points[i].Time
		index[times[i].Unix()] = i
	}
	rows, err := d.pool.Query(ctx, `SELECT stamp,price_minor FROM bars WHERE symbol=$1 AND interval_seconds IN (60,86400) AND stamp=ANY($2::timestamptz[])`, h.Symbol, times)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var at time.Time
		var price int
		if err := rows.Scan(&at, &price); err != nil {
			return err
		}
		h.Points[index[at.Unix()]].Price = price
	}
	return rows.Err()
}
