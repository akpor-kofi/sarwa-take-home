package market

import (
	"math"
	"reflect"
	"slices"
	"testing"
	"time"
)

var periods = []string{"1D", "1W", "1M", "YTD", "1Y"}

func at(value string) time.Time {
	t, err := time.ParseInLocation("2006-01-02 15:04:05", value, eastern)
	if err != nil {
		panic(err)
	}
	return t
}

func quoteAt(size int, t time.Time) Quote {
	m := New(size, 42)
	m.Tick(t)
	return (*m.latest.Load())["AAPL"]
}

func history(t *testing.T, q Quote, period string, since time.Time) History {
	t.Helper()
	h, err := q.History(period, since)
	if err != nil {
		t.Fatal(err)
	}
	return h
}

func TestPriceIsContinuous(t *testing.T) {
	a := New(1, 42).instruments["AAPL"]
	for _, middle := range []string{
		"2026-12-22 16:00:00", "2026-12-23 00:00:00", "2026-12-23 09:30:00",
		"2026-12-26 00:00:00", "2026-12-28 00:00:00", // weekend edges
		"2026-11-01 01:00:00", "2027-03-14 03:00:00", // clock changes
	} {
		start := at(middle).Add(-time.Hour)
		for i := range 7200 {
			now := start.Add(time.Duration(i) * time.Second)
			before, after := a.price(now), a.price(now.Add(time.Second))
			if math.Abs(float64(after-before)) > float64(a.base)*.0005 {
				t.Fatalf("jump from %d to %d at %v", before, after, now)
			}
		}
	}
}

func TestPriceMovement(t *testing.T) {
	m := New(100, 42)
	var total float64
	var days, moved, samples int
	for _, symbol := range m.symbols {
		a := m.instruments[symbol]
		for c := at("2026-01-01 16:00:00"); c.Year() == 2026; c = nextClose(c) {
			change := float64(a.price(nextClose(c)))/float64(a.price(c)) - 1
			if a.price(c) <= 0 || math.Abs(change) > .08 {
				t.Fatal(symbol, c, change)
			}
			total += math.Abs(change)
			days++
		}
		for i := range 60 {
			now := at("2026-12-22 11:00:00").Add(time.Duration(i) * 5 * time.Second)
			if a.price(now) != a.price(now.Add(5*time.Second)) {
				moved++
			}
			samples++
		}
	}
	if average := total / float64(days); average < .005 || average > .02 {
		t.Errorf("average daily move %.2f%%", average*100)
	}
	if share := float64(moved) / float64(samples); share < .75 {
		t.Errorf("only %.0f%% of prices moved within five seconds", share*100)
	}
}

func TestQuotesAreDeterministic(t *testing.T) {
	now := at("2026-12-22 11:00:03")
	if !reflect.DeepEqual(quoteAt(1, now), quoteAt(100, now)) {
		t.Fatal("symbol count changed a quote")
	}
}

func TestHistory(t *testing.T) {
	for _, test := range []struct {
		now              string
		month, ytd, year string
	}{
		{"2026-12-22 11:00:03", "2026-11-22", "2025-12-31", "2025-12-22"},
		{"2026-12-22 11:00:00", "2026-11-22", "2025-12-31", "2025-12-22"},
		{"2026-12-22 16:00:00", "2026-11-23", "2025-12-31", "2025-12-23"},
		{"2026-12-27 05:00:00", "2026-11-27", "2025-12-31", "2025-12-27"}, // Sunday
		{"2026-12-31 15:59:59", "2026-11-30", "2025-12-31", "2025-12-31"},
		{"2026-12-31 16:00:01", "2026-12-01", "2026-12-31", "2026-01-01"},
		{"2026-11-01 12:00:00", "2026-10-01", "2025-12-31", "2025-11-01"}, // clocks go back
		{"2027-03-14 12:00:00", "2027-02-14", "2026-12-31", "2026-03-14"}, // clocks go forward
		{"2027-03-31 12:00:00", "2027-02-28", "2026-12-31", "2026-03-31"},
	} {
		now := at(test.now)
		m := New(8, 42)
		m.Tick(now)
		for _, q := range *m.latest.Load() {
			if q.At.After(now) {
				t.Fatal("future quote", q.At)
			}
			first := map[string]time.Time{
				"1M": at(test.month + " 16:00:00"), "YTD": at(test.ytd + " 16:00:00"), "1Y": at(test.year + " 16:00:00"),
			}
			for _, period := range periods {
				h := history(t, q, period, time.Time{})
				last := h.Points[len(h.Points)-1]
				if !last.Time.Equal(q.At) || last.Price != q.Price {
					t.Fatal(test.now, period, "does not end at the live price")
				}
				for i, p := range h.Points {
					if p.Price != q.price(p.Time) || i > 0 && !p.Time.After(h.Points[i-1].Time) {
						t.Fatal(test.now, period, p)
					}
				}
				start := h.Points[0]
				if want, ok := first[period]; ok && !start.Time.Equal(want) {
					t.Errorf("%s %s starts at %v", test.now, period, start.Time)
				}
				switch {
				case period == "1D":
					if h.Baseline != q.Previous || len(h.Points) != 289 {
						t.Error(test.now, period, h.Baseline, len(h.Points))
					}
				case h.Baseline != start.Price:
					t.Error(test.now, period, "baseline is not the first price")
				case period == "1W" && len(h.Points) != 337:
					t.Error(test.now, period, len(h.Points))
				}
			}
		}
	}
}

func TestPreviousCloseRollsAtFour(t *testing.T) {
	a := New(1, 42).instruments["AAPL"]
	for now, previous := range map[string]string{
		"2026-12-22 15:59:59": "2026-12-21 16:00:00",
		"2026-12-22 16:00:00": "2026-12-22 16:00:00",
		"2026-12-22 23:59:59": "2026-12-22 16:00:00",
		"2026-12-23 00:00:00": "2026-12-22 16:00:00",
		"2026-11-01 15:00:00": "2026-10-31 16:00:00", // 24 hours, across a 25-hour day
	} {
		q := quoteAt(1, at(now))
		if q.Previous != a.price(at(previous)) || q.Open != q.Previous {
			t.Errorf("%s: previous close %d, want %d", now, q.Previous, a.price(at(previous)))
		}
	}
}

func TestSinceAdded(t *testing.T) {
	q := quoteAt(1, at("2026-12-22 16:00:00"))
	for _, test := range []struct {
		span   time.Duration
		points int
	}{
		{0, 1}, {time.Second, 2}, {40 * time.Second, 41}, {24 * time.Hour, 289},
		{24*time.Hour + time.Second, 50}, {7 * 24 * time.Hour, 337}, {8 * 24 * time.Hour, 9},
	} {
		since := q.At.Add(-test.span)
		h := history(t, q, "1D", since)
		if len(h.Points) != test.points || !h.Points[0].Time.Equal(since) || h.Baseline != q.price(since) {
			t.Errorf("%v: %d points from %v", test.span, len(h.Points), h.Points[0].Time)
		}
		for i := 1; i < len(h.Points); i++ {
			if !h.Points[i].Time.After(h.Points[i-1].Time) {
				t.Fatal(test.span, h.Points[i])
			}
		}
	}
	for _, since := range []time.Time{q.At.Add(time.Second), q.At.AddDate(-1, -1, -1)} {
		if _, err := q.History("1D", since); err == nil {
			t.Error("accepted", since)
		}
	}
}

func TestNextCloses(t *testing.T) {
	m := New(1, 42)
	m.Tick(at("2026-12-25 16:04:59"))
	batch := m.NextCloses(at("2026-12-25 15:56:12"))
	four := at("2026-12-25 16:00:00")
	if len(batch) != 2 || !batch[0].At.Equal(four) || batch[0].Interval != FiveMinutes || batch[1].Interval != Daily ||
		!reflect.DeepEqual(batch[0].Prices, batch[1].Prices) {
		t.Fatalf("unexpected closes at 4 PM: %v", batch)
	}
	if m.NextCloses(four) != nil {
		t.Fatal("published a future close")
	}
	m.Tick(at("2026-12-25 16:05:03"))
	if batch = m.NextCloses(four); len(batch) != 1 || !batch[0].At.Equal(four.Add(5*time.Minute)) {
		t.Fatalf("unexpected closes after 4 PM: %v", batch)
	}
}

func TestSeedBars(t *testing.T) {
	now := at("2026-12-25 16:00:00")
	count := map[int]int{}
	New(1, 42).SeedBars(now, func(b Bar) {
		if b.At.After(now) {
			t.Fatal("future bar", b.At)
		}
		count[b.Interval]++
	})
	if count[FiveMinutes] != 7*288+1 || count[Daily] != 396 {
		t.Fatal(count)
	}
}

// Ticks update a quote in place of rescanning the day, including after a gap.
func TestIncrementalQuote(t *testing.T) {
	m := New(8, 42)
	start := at("2026-12-22 15:20:00")
	seen := map[string][]int{}
	var closed time.Time
	for i := range 4000 {
		now := start.Add(time.Duration(i) * time.Second)
		if i > 3000 {
			now = now.Add(5 * time.Hour)
		}
		before := m.latest.Load()
		var sparks []int
		if before != nil {
			sparks = slices.Clone((*before)["AAPL"].Spark)
		}
		m.Tick(now)
		if before != nil && !slices.Equal(sparks, (*before)["AAPL"].Spark) {
			t.Fatal("changed a published sparkline")
		}
		if c := lastClose(now); !c.Equal(closed) {
			clear(seen)
			closed = c
		}
		for symbol, q := range *m.latest.Load() {
			seen[symbol] = append(seen[symbol], q.Price)
			prices := append([]int{q.Previous}, seen[symbol]...)
			for _, c := range grid(lastClose(q.At), q.At, FiveMinutes) {
				prices = append(prices, q.price(c))
			}
			if q.High != slices.Max(prices) || q.Low != slices.Min(prices) {
				t.Fatal(symbol, q.At, q.High, q.Low)
			}
			if fresh := q.quote(q.At, q.Sequence, Quote{}); !slices.Equal(q.Spark, fresh.Spark) || len(q.Spark) != 49 {
				t.Fatal(symbol, q.At, "stale sparkline")
			}
		}
	}
}

func TestSearch(t *testing.T) {
	m := New(100, 42)
	m.Tick(time.Now())
	s := m.Snapshot()
	for _, query := range []string{"apple AAPL", "  AaPL   APPLE ", "app", "apl"} {
		items, _ := s.Page(0, 1, query, nil)
		if len(items) != 1 || items[0].Symbol != "AAPL" {
			t.Errorf("expected AAPL for %q", query)
		}
	}
	for _, query := range []string{"Apple tsla", "%", "_"} {
		if items, _ := s.Page(0, 25, query, nil); len(items) != 0 {
			t.Errorf("unexpected match for %q", query)
		}
	}
}

func BenchmarkTick(b *testing.B) {
	m := New(10000, 42)
	now := at("2026-12-22 15:00:00")
	m.Tick(now)
	b.ReportAllocs()
	for b.Loop() {
		now = now.Add(time.Second)
		m.Tick(now)
	}
}
