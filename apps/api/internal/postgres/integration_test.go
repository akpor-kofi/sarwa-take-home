package postgres

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"sarwa/api/internal/httpapi"
	"sarwa/api/internal/market"
	"sarwa/api/internal/watchlist"
)

func openTestStore(t *testing.T, url string) (*Store, time.Time) {
	t.Helper()
	db, start, err := Open(t.Context(), url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(db.Close)
	return db, start
}

func request(t *testing.T, s http.Handler, method, path, token, body string, want int, target any) {
	t.Helper()
	r := httptest.NewRequest(method, path, bytes.NewBufferString(body))
	r.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	s.ServeHTTP(w, r)
	if w.Code != want {
		t.Fatalf("%s %s: status %d (%s), want %d", method, path, w.Code, w.Body, want)
	}
	if target != nil {
		if err := json.Unmarshal(w.Body.Bytes(), target); err != nil {
			t.Fatal(err)
		}
	}
}

func checkWatchlist(t *testing.T, s http.Handler) {
	var user struct{ Token string }
	request(t, s, "POST", "/v1/installations", "", "", 201, &user)
	request(t, s, "GET", "/v1/watchlist", "", "", 401, nil)
	url := "/v1/watchlist/AAPL"
	initial := `{"revision":1,"referencePriceMinor":22462,"addedAt":"2026-12-18T20:30:00Z"}`
	request(t, s, "PUT", url, user.Token, initial, 200, nil)
	request(t, s, "PUT", url, user.Token, initial, 200, nil)
	request(t, s, "DELETE", url, user.Token, `{"revision":2}`, 200, nil)
	request(t, s, "PUT", url, user.Token, initial, 409, nil)
	var entries struct{ Items []watchlist.Entry }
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

func TestWatchlist(t *testing.T) {
	now := time.Now()
	m := market.New(now, 8, 42)
	m.Tick(now)
	checkWatchlist(t, httpapi.New(m, watchlist.NewMemory(), nil, ""))
}

func TestPostgres(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("requires isolated TEST_DATABASE_URL")
	}

	db, start := openTestStore(t, url)
	m := market.New(start, 8, 42)
	m.Tick(start)
	s := httpapi.New(m, db, db, "")
	checkWatchlist(t, s)
	if err := db.Seed(t.Context(), m); err != nil {
		t.Fatal(err)
	}
	var bars int
	if err := db.pool.QueryRow(t.Context(), "SELECT count(*) FROM bars").Scan(&bars); err != nil || bars < 13000 {
		t.Fatal(bars, err)
	}
	request(t, s, "GET", "/v1/stocks/AAPL/history?period=1D", "", "", 200, nil)
	if _, other := openTestStore(t, url); !other.Equal(start) {
		t.Fatal("simulation reset on restart")
	}
}

func TestStreamRecovery(t *testing.T) {
	dsn, base := os.Getenv("TEST_DATABASE_URL"), os.Getenv("TEST_STREAM_URL")
	if dsn == "" || base == "" {
		t.Skip("requires isolated TEST_DATABASE_URL and TEST_STREAM_URL")
	}
	db, _ := openTestStore(t, dsn)
	ctx := t.Context()
	stream := base + "/" + time.Now().UTC().Format("20060102150405.000000000")
	if err := transfer(ctx, "PUT", stream, nil); err != nil {
		t.Fatal(err)
	}
	defer transfer(ctx, "DELETE", stream, nil)
	stamp := time.Now().UTC().Truncate(time.Second)
	for i := range 2 {
		batch := market.CloseBatch{At: stamp.Add(time.Duration(i) * time.Minute), Interval: 60, Prices: map[string]int{"TEST": 1234 + i}}
		events := make([]market.CloseBatch, 18)
		for i := range events {
			events[i] = batch
		}
		payload, _ := json.Marshal(events)
		if err := transfer(ctx, "POST", stream, payload); err != nil {
			t.Fatal(err)
		}
		if err := db.catchUp(ctx, stream); err != nil {
			t.Fatal(err)
		}
		db, _ = openTestStore(t, dsn)
	}
	if err := db.catchUp(ctx, stream); err != nil {
		t.Fatal(err)
	}
	h := market.History{Symbol: "TEST", Points: []market.Point{{Time: stamp, Price: 1}, {Time: stamp.Add(time.Minute), Price: 2}, {Time: stamp.Add(2 * time.Minute), Price: 3}}}
	if err := db.ReadCloses(ctx, &h); err != nil {
		t.Fatal(err)
	}
	if h.Points[0].Price != 1234 || h.Points[1].Price != 1235 || h.Points[2].Price != 3 {
		t.Fatal(h)
	}
}
