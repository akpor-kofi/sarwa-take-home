package postgres

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"time"

	"sarwa/api/internal/market"
)

var streamHTTP = &http.Client{Timeout: 8 * time.Second}

func transfer(ctx context.Context, method, endpoint string, data []byte) error {
	req, err := http.NewRequestWithContext(ctx, method, endpoint, bytes.NewReader(data))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := streamHTTP.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode/100 != 2 {
		return fmt.Errorf("stream %s: %s", method, resp.Status)
	}
	return nil
}

func (d *Store) catchUp(ctx context.Context, stream string) error {
	var offset string
	err := d.pool.QueryRow(ctx, "SELECT COALESCE((SELECT next_offset FROM stream_checkpoint WHERE stream=$1),'-1')", stream).Scan(&offset)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, stream+"?offset="+url.QueryEscape(offset), nil)
	if err != nil {
		return err
	}
	resp, err := streamHTTP.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode/100 != 2 {
		return fmt.Errorf("stream read: %s", resp.Status)
	}
	next := resp.Header.Get("Stream-Next-Offset")
	if next == "" {
		return fmt.Errorf("missing stream offset")
	}
	if next == offset {
		return nil
	}

	// Decode one event at a time. Partial chunks are safe to replay, but never
	// move the checkpoint until the entire JSON array has been consumed.
	decoder := json.NewDecoder(resp.Body)
	if token, err := decoder.Token(); err != nil || token != json.Delim('[') {
		return fmt.Errorf("expected stream array")
	}
	events := make([]market.CloseBatch, 0, 16)
	for decoder.More() {
		var event market.CloseBatch
		if err := decoder.Decode(&event); err != nil {
			return err
		}
		events = append(events, event)
		if len(events) == cap(events) {
			if err := d.persist(ctx, events, "", ""); err != nil {
				return err
			}
			events = events[:0]
		}
	}
	if token, err := decoder.Token(); err != nil || token != json.Delim(']') {
		return fmt.Errorf("incomplete stream array")
	}
	return d.persist(ctx, events, stream, next)
}

func (d *Store) Archive(ctx context.Context, m *market.Simulator, stream string) {
	if stream != "" {
		for {
			if err := transfer(ctx, "PUT", stream, nil); err == nil {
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
				if err := d.catchUp(ctx, stream); err != nil {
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
	if err := d.pool.QueryRow(ctx, "SELECT max(stamp) FROM bars WHERE interval_seconds=60").Scan(&cursor); err != nil {
		slog.Error("history cursor", "error", err)
		return
	}

	for {
		batch := m.NextCloses(cursor)
		if len(batch) == 0 {
			select {
			case <-ctx.Done():
				return
			case <-time.After(2 * time.Second):
				continue
			}
		}
		var err error
		if stream == "" {
			err = d.persist(ctx, batch, "", "")
		} else {
			payload, _ := json.Marshal(batch)
			err = transfer(ctx, "POST", stream, payload)
		}
		if err == nil {
			cursor = batch[0].At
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
