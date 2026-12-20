package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"

	"sarwa/api/internal/market"
	"sarwa/api/internal/watchlist"
)

func testServer() http.Handler {
	now := time.Now()
	m := market.New(8, 42)
	m.Tick(now)
	return New(m, watchlist.NewMemory(), nil, "")
}

type brokenArchive struct{}

func (brokenArchive) Ping(context.Context) error { return errors.New("down") }
func (brokenArchive) ReadCloses(context.Context, *market.History) error {
	return errors.New("down")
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

func TestHTTP(t *testing.T) {
	s := testServer()
	var result struct {
		Items      []market.Quote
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
	for _, since := range []string{"invalid", "0001-01-01T00:00:00Z", "2020-01-01T00:00:00Z", "2030-01-01T00:00:00Z"} {
		request(t, s, "GET", "/v1/stocks/AAPL/history?period=1D&since="+since, "", "", 400, nil)
	}
	request(t, s, "GET", "/v1/stocks/QQQQ", "", "", 404, nil)
	request(t, s, "GET", "/v1/stocks?limit=-1", "", "", 400, nil)
}

func TestHistoryWithoutArchive(t *testing.T) {
	m := market.New(1, 42)
	m.Tick(time.Now())
	s := New(m, watchlist.NewMemory(), brokenArchive{}, "")
	var got market.History
	request(t, s, "GET", "/v1/stocks/AAPL/history?period=1W", "", "", 200, &got)
	if len(got.Points) != 337 {
		t.Fatalf("got %d points", len(got.Points))
	}
	request(t, s, "GET", "/health/ready", "", "", 503, nil)
	request(t, s, "GET", "/health/live", "", "", 200, nil)
}

func TestFutureSaveUsesCurrentQuote(t *testing.T) {
	m := market.New(1, 42)
	m.Tick(time.Now())
	s := New(m, watchlist.NewMemory(), nil, "")
	quote, _ := m.Snapshot().Lookup("AAPL")
	var user struct{ Token string }
	request(t, s, "POST", "/v1/installations", "", "", 201, &user)
	save := func(revision int, added time.Time) watchlist.Entry {
		body, _ := json.Marshal(watchlist.Entry{Revision: int64(revision), Price: 12345, Added: added})
		var saved watchlist.Entry
		request(t, s, "PUT", "/v1/watchlist/AAPL", user.Token, string(body), 200, &saved)
		return saved
	}
	if saved := save(1, quote.At.AddDate(0, 1, 0)); !saved.Added.Equal(quote.At) || saved.Price != quote.Price {
		t.Fatal(saved)
	}
	if saved := save(2, quote.At); saved.Price != 12345 {
		t.Fatal(saved)
	}
}

func TestSocket(t *testing.T) {
	s := httptest.NewServer(testServer())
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
		var msg struct{ Updates []market.Quote }
		if err := wsjson.Read(ctx, ws, &msg); err != nil {
			t.Fatal(err)
		}
		if len(msg.Updates) != 1 || msg.Updates[0].Symbol != symbol {
			t.Fatal(msg)
		}
	}
}

func TestRegistrationLimit(t *testing.T) {
	s := testServer()
	for range 120 {
		request(t, s, "POST", "/v1/installations", "", "", 201, nil)
	}
	request(t, s, "POST", "/v1/installations", "", "", 429, nil)

	var limiter registrationLimit
	now := time.Now()
	for range 120 {
		limiter.allowRegistration(now)
	}
	if limiter.allowRegistration(now) || !limiter.allowRegistration(now.Add(time.Minute)) {
		t.Fatal("registration window did not reset")
	}
}

// The client appends pages directly, so cursors must partition the catalog
// without repeating or skipping symbols as prices change.
func TestFullCatalogPagination(t *testing.T) {
	now := time.Now()
	m := market.New(10000, 42)
	m.Tick(now)
	s := New(m, watchlist.NewMemory(), nil, "")
	ordered, _ := m.Snapshot().Page(0, 10000, "", nil)
	seen := make(map[string]bool)
	cursor := ""
	for offset := 0; offset < 10000; offset += 25 {
		if offset == 5000 {
			m.Tick(now.Add(time.Second))
		}
		var page struct {
			Items      []struct{ Symbol string }
			NextCursor string
		}
		request(t, s, "GET", "/v1/stocks?limit=25&cursor="+cursor, "", "", 200, &page)
		if len(page.Items) != 25 {
			t.Fatalf("offset %d returned %d items", offset, len(page.Items))
		}
		for i, item := range page.Items {
			if seen[item.Symbol] || item.Symbol != ordered[offset+i].Symbol {
				t.Fatalf("unexpected symbol %q at %d", item.Symbol, offset+i)
			}
			seen[item.Symbol] = true
		}
		cursor = page.NextCursor
	}
	if cursor != "" {
		t.Fatalf("unexpected cursor after final page: %q", cursor)
	}
}
