package market

import "time"

const (
	FiveMinutes = 300
	Daily       = 86400
)

// One close per instrument per interval. Quotes go straight to the live gateway
// so a paused history consumer never holds up a subscriber.
type CloseBatch struct {
	At       time.Time      `json:"at"`
	Interval int            `json:"interval"`
	Prices   map[string]int `json:"prices"`
}

func (m *Simulator) closes(at time.Time, interval int) CloseBatch {
	b := CloseBatch{at, interval, make(map[string]int, len(m.symbols))}
	for symbol, a := range m.instruments {
		b.Prices[symbol] = a.price(at)
	}
	return b
}

type Bar struct {
	Symbol   string
	Interval int
	At       time.Time
	Price    int
}

// SeedBars visits past closes for the first hundred instruments.
func (m *Simulator) SeedBars(now time.Time, yield func(Bar)) {
	end := now.Add(time.Second)
	recent := grid(now.AddDate(0, 0, -7), end, FiveMinutes)
	daily := closesBetween(now.AddDate(-1, -1, 0), end)
	for _, symbol := range m.symbols[:min(len(m.symbols), 100)] {
		a := m.instruments[symbol]
		for _, t := range recent {
			yield(Bar{symbol, FiveMinutes, t, a.price(t)})
		}
		for _, t := range daily {
			yield(Bar{symbol, Daily, t, a.price(t)})
		}
	}
}

// NextCloses returns the closes that follow cursor, or nil until the market reaches them.
func (m *Simulator) NextCloses(cursor time.Time) []CloseBatch {
	next := time.Unix((cursor.Unix()/FiveMinutes+1)*FiveMinutes, 0).In(eastern)
	if next.After((*m.latest.Load())[m.symbols[0]].At) {
		return nil
	}
	batch := []CloseBatch{m.closes(next, FiveMinutes)}
	if lastClose(next).Equal(next) {
		batch = append(batch, m.closes(next, Daily))
	}
	return batch
}
