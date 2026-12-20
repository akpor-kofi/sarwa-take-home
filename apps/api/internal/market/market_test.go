package market

import (
	"reflect"
	"testing"
	"time"
)

func TestMarket(t *testing.T) {
	m := New(epoch, 100, 42)
	m.Tick(epoch)
	quotes := *m.latest.Load()
	if len(quotes) != 100 || quotes["AAPL"].Price != 22462 {
		t.Fatal("wrong demo catalog")
	}
	for _, q := range quotes {
		if q.Price != q.Spark[len(q.Spark)-1] || q.High < max(q.Price, q.Open) || q.Low > min(q.Price, q.Open) || q.Low <= 0 {
			t.Fatal(q.Symbol)
		}
		for _, p := range []string{"1D", "1W", "1M", "YTD", "1Y"} {
			h, err := q.History(p, time.Time{})
			if err != nil {
				t.Fatal(err)
			}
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
	other := New(epoch, 8, 42)
	other.Tick(epoch)
	if !reflect.DeepEqual((*other.latest.Load())["AAPL"], quotes["AAPL"]) {
		t.Fatal("symbol count changed history")
	}
	m.Tick(epoch.Add(30 * time.Minute))
	q := (*m.latest.Load())["AAPL"]
	if q.Previous != q.close(epoch) || q.At.Weekday() != time.Monday {
		t.Fatal("Friday close did not roll to Monday", q.At)
	}
}

func TestSinceAdded(t *testing.T) {
	m := New(epoch, 1, 42)
	m.Tick(epoch.Add(13 * time.Second))
	added := (*m.latest.Load())["AAPL"]
	m.Tick(epoch.Add(40 * time.Second))
	current := (*m.latest.Load())["AAPL"]
	h, err := current.History("1D", added.At)
	if err != nil {
		t.Fatal(err)
	}
	if len(h.Points) < 3 || h.Baseline != added.Price || !h.Points[0].Time.Equal(added.At) || h.Points[len(h.Points)-1].Price != current.Price {
		t.Fatal(h)
	}
}

func TestMonthEndHistory(t *testing.T) {
	// February 28 is a Sunday. The next session is Monday, March 1.
	day := time.Date(2027, time.March, 31, 9, 30, 0, 0, eastern)
	dates := dailyDates(day, "1M", time.Time{})
	want := time.Date(2027, time.March, 1, 9, 30, 0, 0, eastern)
	if len(dates) == 0 || !dates[0].Equal(want) {
		t.Fatalf("expected one-month chart to start on %v, got %v", want, dates)
	}
}

func TestClosesAcrossWeekend(t *testing.T) {
	m := New(epoch, 1, 42)
	m.Tick(epoch.Add(30 * time.Minute))
	friday := epoch.Add(390 * time.Minute)
	batch := m.NextCloses(friday.Add(-time.Minute))
	if len(batch) != 2 || batch[0].Interval != 60 || batch[1].Interval != 86400 || batch[0].Prices["AAPL"] != batch[1].Prices["AAPL"] {
		t.Fatalf("expected matching minute and session closes, got %v", batch)
	}
	monday := m.NextCloses(friday)
	if len(monday) != 1 || !monday[0].At.Equal(epoch.AddDate(0, 0, 3)) {
		t.Fatalf("unexpected next session: %v", monday)
	}
	if len(m.NextCloses(monday[0].At)) != 0 {
		t.Fatal("published a future close")
	}
}

func TestSearch(t *testing.T) {
	m := New(epoch, 100, 42)
	m.Tick(epoch)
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
