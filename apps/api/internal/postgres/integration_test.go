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

func newMarket() *market.Simulator {
	m := market.New(8, 42)
	m.Tick(time.Now())
	return m
}

func openTestStore(t *testing.T, m *market.Simulator) (*Store, time.Time) {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("requires isolated TEST_DATABASE_URL")
	}
	db, err := New(t.Context(), url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(db.Close)
	cursor, err := db.prepare(t.Context(), m)
	if err != nil {
		t.Fatal(err)
	}
	return db, cursor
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
	checkWatchlist(t, httpapi.New(newMarket(), watchlist.NewMemory(), nil, ""))
}

func TestUnpreparedStore(t *testing.T) {
	db, err := New(t.Context(), "postgres://nobody@127.0.0.1:1/none")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	s := httpapi.New(newMarket(), db, db, "")
	request(t, s, "GET", "/health/ready", "", "", 503, nil)
	request(t, s, "POST", "/v1/installations", "", "", 503, nil)
	request(t, s, "GET", "/v1/stocks/AAPL/history?period=1D", "", "", 200, nil)
}

func TestPostgres(t *testing.T) {
	m := newMarket()
	db, _ := openTestStore(t, m)
	if _, err := db.pool.Exec(t.Context(), "DELETE FROM bars"); err != nil {
		t.Fatal(err)
	}
	db, cursor := openTestStore(t, m)
	s := httpapi.New(m, db, db, "")
	checkWatchlist(t, s)
	count := func() (bars int) {
		if err := db.pool.QueryRow(t.Context(), "SELECT count(*) FROM bars").Scan(&bars); err != nil {
			t.Fatal(err)
		}
		return bars
	}
	seeded := count()
	if seeded < 8*(7*288+365) || time.Since(cursor) > 10*time.Minute {
		t.Fatal(seeded, cursor)
	}
	request(t, s, "GET", "/v1/stocks/AAPL/history?period=1D", "", "", 200, nil)
	openTestStore(t, m)
	if again := count(); again != seeded {
		t.Fatalf("restart changed %d bars to %d", seeded, again)
	}
}

func TestStream(t *testing.T) {
	base := os.Getenv("TEST_STREAM_URL")
	if base == "" {
		t.Skip("requires isolated TEST_DATABASE_URL and TEST_STREAM_URL")
	}
	m := newMarket()
	db, _ := openTestStore(t, m)
	ctx := t.Context()
	stream := base + "/" + time.Now().UTC().Format("20060102150405.000000000")
	send := func(method string, events ...market.CloseBatch) {
		t.Helper()
		var payload []byte
		if len(events) > 0 {
			payload, _ = json.Marshal(events)
		}
		if err := transfer(ctx, method, stream, payload); err != nil {
			t.Fatal(err)
		}
	}
	catchUp := func() {
		t.Helper()
		if err := db.catchUp(ctx, stream); err != nil {
			t.Fatal(err)
		}
	}
	offset := func() (next string) {
		t.Helper()
		if err := db.pool.QueryRow(ctx, "SELECT next_offset FROM stream_checkpoint WHERE stream=$1", stream).Scan(&next); err != nil {
			t.Fatal(err)
		}
		return next
	}
	symbol := "T" + stream[len(stream)-9:]
	const interval = market.FiveMinutes * time.Second
	stamp := time.Now().UTC().Truncate(interval).Add(-interval)
	event := func(at time.Time, price int) market.CloseBatch {
		return market.CloseBatch{At: at, Interval: market.FiveMinutes, Prices: map[string]int{symbol: price}}
	}
	// ReadCloses keeps the generated prices, 1 to 3, where nothing is archived.
	expect := func(want ...int) {
		t.Helper()
		h := market.History{Symbol: symbol, Points: []market.Point{
			{Time: stamp, Price: 1}, {Time: stamp.Add(interval), Price: 2}, {Time: stamp.Add(2 * interval), Price: 3}, {}}}
		if err := db.ReadCloses(ctx, &h); err != nil {
			t.Fatal(err)
		}
		for i := range want {
			if h.Points[i].Price != want[i] {
				t.Fatalf("got %v, want %v", h.Points[:3], want)
			}
		}
	}

	send("PUT")
	first := make([]market.CloseBatch, 18)
	for i := range first {
		first[i] = event(stamp, 1234)
	}
	send("POST", first...)
	catchUp()
	expect(1234, 2, 3)

	// A restarted server reads only later events.
	db, _ = openTestStore(t, m)
	before := offset()
	send("POST", event(stamp.Add(interval), 1235))
	catchUp()
	expect(1234, 1235, 3)
	if offset() <= before {
		t.Fatal("checkpoint did not advance")
	}

	// The replacement log ends before the saved offset.
	if _, err := db.pool.Exec(ctx, "DELETE FROM bars WHERE symbol=$1", symbol); err != nil {
		t.Fatal(err)
	}
	send("DELETE")
	send("PUT")
	send("POST", event(stamp, 1300))
	catchUp()
	if offset() != startOffset {
		t.Fatal("kept an offset beyond the tail", offset())
	}
	catchUp()
	expect(1300, 2, 3)
	send("DELETE")
}
