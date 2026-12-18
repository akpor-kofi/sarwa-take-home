package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http/httptest"
	"os"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
)

func TestMarket(t *testing.T) {
	m := newMarket(epoch, 100, 42)
	m.tick(epoch)
	quotes := *m.latest.Load()
	if len(quotes) != 100 || quotes["AAPL"].Price != 22462 {
		t.Fatal("wrong demo catalog")
	}
	for _, q := range quotes {
		if q.Price != q.Spark[len(q.Spark)-1] || q.High < max(q.Price, q.Open) || q.Low > min(q.Price, q.Open) || q.Low <= 0 {
			t.Fatal(q.Symbol)
		}
		for _, p := range []string{"1D", "1W", "1M", "YTD", "1Y"} {
			h := q.history(p, time.Time{})
			if h.Points[len(h.Points)-1].Price != q.Price {
				t.Fatal(q.Symbol, p)
			}
			for i, pt := range h.Points {
				if pt.Price <= 0 || i > 0 && !pt.Time.After(h.Points[i-1].Time) {
					t.Fatal(q.Symbol, p, i)
				}
			}
		}
	}
	other := newMarket(epoch, 8, 42)
	other.tick(epoch)
	if !reflect.DeepEqual((*other.latest.Load())["AAPL"], quotes["AAPL"]) {
		t.Fatal("symbol count changed history")
	}
	m.tick(epoch.Add(30 * time.Minute))
	q := (*m.latest.Load())["AAPL"]
	if q.Previous != q.close(epoch) || q.At.Weekday() != time.Monday {
		t.Fatal("Friday close did not roll to Monday", q.At)
	}
}

func testServer(t *testing.T, dsn string) *server {
	t.Helper()
	db, start, err := connect(t.Context(), dsn)
	if err != nil {
		t.Fatal(err)
	}
	if db.pool != nil {
		t.Cleanup(db.pool.Close)
	}
	m := newMarket(start, 8, 42)
	m.tick(start)
	return &server{m, db}
}

func request(t *testing.T, s *server, method, path, token, body string, want int, target any) {
	t.Helper()
	r := httptest.NewRequest(method, path, bytes.NewBufferString(body))
	r.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	s.router().ServeHTTP(w, r)
	if w.Code != want {
		t.Fatalf("%s %s: status %d (%s), want %d", method, path, w.Code, w.Body, want)
	}
	if target != nil {
		if err := json.Unmarshal(w.Body.Bytes(), target); err != nil {
			t.Fatal(err)
		}
	}
}

func TestHTTP(t *testing.T) {
	s := testServer(t, "")
	var result struct {
		Items      []stock
		NextCursor string
	}
	request(t, s, "GET", "/v1/stocks?limit=2", "", "", 200, &result)
	if result.NextCursor != "2" || len(result.Items) != 2 || result.Items[0].Symbol != "AAPL" {
		t.Fatal(result)
	}
	request(t, s, "GET", "/v1/stocks?query=apple", "", "", 200, &result)
	if len(result.Items) != 1 {
		t.Fatal(result)
	}
	request(t, s, "GET", "/v1/stocks/AAPL/history?period=1Y", "", "", 200, nil)
	request(t, s, "GET", "/v1/stocks/AAPL/history?period=3M", "", "", 400, nil)
	request(t, s, "GET", "/v1/stocks/QQQQ", "", "", 404, nil)
	request(t, s, "GET", "/v1/stocks?limit=-1", "", "", 400, nil)
}

func checkWatchlist(t *testing.T, s *server) {
	var user struct{ Token string }
	request(t, s, "POST", "/v1/installations", "", "", 201, &user)
	request(t, s, "GET", "/v1/watchlist", "", "", 401, nil)
	url := "/v1/watchlist/AAPL"
	initial := `{"revision":1,"referencePriceMinor":22462,"addedAt":"2026-12-18T20:30:00Z"}`
	request(t, s, "PUT", url, user.Token, initial, 200, nil)
	request(t, s, "PUT", url, user.Token, initial, 200, nil)
	request(t, s, "DELETE", url, user.Token, `{"revision":2}`, 200, nil)
	request(t, s, "PUT", url, user.Token, initial, 409, nil)
	var entries struct{ Items []entry }
	request(t, s, "GET", "/v1/watchlist", user.Token, "", 200, &entries)
	if len(entries.Items) != 1 || entries.Items[0].Active {
		t.Fatal(entries)
	}
	request(t, s, "POST", "/v1/installations", "", "", 201, &user)
	request(t, s, "GET", "/v1/watchlist", user.Token, "", 200, &entries)
	if len(entries.Items) != 0 {
		t.Fatal("cross-installation leak")
	}
}

func TestWatchlist(t *testing.T) { checkWatchlist(t, testServer(t, "")) }
func TestPostgres(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("requires isolated TEST_DATABASE_URL")
	}
	s := testServer(t, url)
	checkWatchlist(t, s)
	if err := s.seed(t.Context()); err != nil {
		t.Fatal(err)
	}
	var bars int
	if err := s.db.pool.QueryRow(t.Context(), "SELECT count(*) FROM bars").Scan(&bars); err != nil || bars < 13000 {
		t.Fatal(bars, err)
	}
	request(t, s, "GET", "/v1/stocks/AAPL/history?period=1D", "", "", 200, nil)
	if other := testServer(t, url); other.market.started != s.market.started {
		t.Fatal("simulation reset on restart")
	}
}

func TestSocket(t *testing.T) {
	s := httptest.NewServer(testServer(t, "").router())
	defer s.Close()
	ctx, cancel := context.WithTimeout(t.Context(), 4*time.Second)
	defer cancel()
	ws, _, err := websocket.Dial(ctx, strings.Replace(s.URL, "http", "ws", 1)+"/v1/stream", nil)
	if err != nil {
		t.Fatal(err)
	}
	defer ws.CloseNow()
	for _, symbol := range []string{"AAPL", "TSLA"} {
		if err := wsjson.Write(ctx, ws, subscription{"subscribe", []string{symbol}}); err != nil {
			t.Fatal(err)
		}
		var msg struct{ Updates []stock }
		if err := wsjson.Read(ctx, ws, &msg); err != nil {
			t.Fatal(err)
		}
		if len(msg.Updates) != 1 || msg.Updates[0].Symbol != symbol {
			t.Fatal(msg)
		}
	}
}

func TestStreamRecovery(t *testing.T) {
	dsn, base := os.Getenv("TEST_DATABASE_URL"), os.Getenv("TEST_STREAM_URL")
	if dsn == "" || base == "" {
		t.Skip("requires isolated TEST_DATABASE_URL and TEST_STREAM_URL")
	}
	s := testServer(t, dsn)
	ctx := t.Context()
	stream := base + "/" + time.Now().UTC().Format("20060102150405.000000000")
	if err := transfer(ctx, "PUT", stream, nil); err != nil {
		t.Fatal(err)
	}
	defer transfer(ctx, "DELETE", stream, nil)
	stamp := time.Now().UTC().Truncate(time.Second)
	for i := range 2 {
		batch := closeBatch{stamp.Add(time.Duration(i) * time.Minute), 60, map[string]int{"TEST": 1234 + i}}
		events := make([]closeBatch, 18)
		for i := range events {
			events[i] = batch
		}
		payload, _ := json.Marshal(events)
		if err := transfer(ctx, "POST", stream, payload); err != nil {
			t.Fatal(err)
		}
		if err := s.db.catchUp(ctx, stream); err != nil {
			t.Fatal(err)
		}
		s = testServer(t, dsn)
	}
	if err := s.db.catchUp(ctx, stream); err != nil {
		t.Fatal(err)
	}
	h := history{Symbol: "TEST", Points: []point{{stamp, 1}, {stamp.Add(time.Minute), 2}, {stamp.Add(2 * time.Minute), 3}}}
	if err := s.db.readCloses(ctx, &h); err != nil {
		t.Fatal(err)
	}
	if h.Points[0].Price != 1234 || h.Points[1].Price != 1235 || h.Points[2].Price != 3 {
		t.Fatal(h)
	}
}

func TestSinceAdded(t *testing.T) {
	m := newMarket(epoch, 1, 42)
	m.tick(epoch.Add(13 * time.Second))
	added := (*m.latest.Load())["AAPL"]
	m.tick(epoch.Add(40 * time.Second))
	current := (*m.latest.Load())["AAPL"]
	h := current.history("1D", added.At)
	if len(h.Points) < 3 || h.Baseline != added.Price || !h.Points[0].Time.Equal(added.At) || h.Points[len(h.Points)-1].Price != current.Price {
		t.Fatal(h)
	}
}

func TestRegistrationLimit(t *testing.T) {
	s := testServer(t, "")
	for range 120 {
		request(t, s, "POST", "/v1/installations", "", "", 201, nil)
	}
	request(t, s, "POST", "/v1/installations", "", "", 429, nil)
	if !s.db.allowRegistration(time.Now().Add(time.Minute)) {
		t.Fatal("registration window did not reopen")
	}
}
