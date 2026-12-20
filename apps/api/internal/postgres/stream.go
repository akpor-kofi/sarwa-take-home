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

// The server holds an idle read open for about 30 seconds. The rest allows for
// storing a long backlog while its response is read.
var longPollHTTP = &http.Client{Timeout: 5 * time.Minute}

// startOffset reads a stream from its first event.
const startOffset = "-1"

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

// catchUp stores the next events, waiting for some when there are none.
func (d *Store) catchUp(ctx context.Context, stream string) error {
	var offset string
	err := d.pool.QueryRow(ctx, "SELECT COALESCE((SELECT next_offset FROM stream_checkpoint WHERE stream=$1),$2)", stream, startOffset).Scan(&offset)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, stream+"?live=long-poll&offset="+url.QueryEscape(offset), nil)
	if err != nil {
		return err
	}
	resp, err := longPollHTTP.Do(req)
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
	if next < offset {
		// Offsets only grow, so an earlier tail means the log was replaced.
		slog.Warn("history stream replaced, reading from the start")
		return d.persist(ctx, nil, stream, startOffset)
	}
	if next == offset || resp.StatusCode == http.StatusNoContent {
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

func (d *Store) consume(ctx context.Context, stream string) {
	for {
		// Some responses arrive at once without data, such as from a closed stream.
		delay := time.Second
		if err := d.catchUp(ctx, stream); err != nil && ctx.Err() == nil {
			slog.Warn("history consumer", "error", err)
			delay = retryDelay
		}
		if !pause(ctx, delay) {
			return
		}
	}
}

// produce publishes each close after cursor, or stores it directly without a
// stream. Repeats after a crash are safe because the storage key is (symbol,
// interval, timestamp).
func (d *Store) produce(ctx context.Context, m *market.Simulator, stream string, cursor time.Time) {
	created := stream == ""
	for {
		if !created {
			if err := transfer(ctx, "PUT", stream, nil); err != nil {
				slog.Warn("stream creation", "error", err)
				if !pause(ctx, retryDelay) {
					return
				}
				continue
			}
			created = true
		}
		batch := m.NextCloses(cursor)
		if len(batch) == 0 {
			if !pause(ctx, 2*time.Second) {
				return
			}
			continue
		}
		var err error
		if stream == "" {
			err = d.persist(ctx, batch, "", "")
		} else {
			payload, _ := json.Marshal(batch)
			err = transfer(ctx, "POST", stream, payload)
			// The service may have lost its data, so create the stream again.
			created = err == nil
		}
		if err == nil {
			cursor = batch[0].At
			continue
		}
		slog.Warn("history append", "error", err)
		if !pause(ctx, retryDelay) {
			return
		}
	}
}
