package market

import "time"

// One close per instrument per minute. Quotes go straight to the live gateway
// so a paused history consumer never holds up a subscriber.
type CloseBatch struct {
	At       time.Time      `json:"at"`
	Interval int            `json:"interval"`
	Prices   map[string]int `json:"prices"`
}

func (m *Simulator) closes(day time.Time, sec, interval int) CloseBatch {
	b := CloseBatch{day.Add(time.Duration(sec) * time.Second), interval, make(map[string]int, len(m.symbols))}
	for symbol, a := range m.instruments {
		b.Prices[symbol] = a.session(day).price(sec)
	}
	return b
}

type Bar struct {
	Symbol   string
	Interval int
	At       time.Time
	Price    int
}

// SeedBars visits completed observations for the first hundred instruments.
func (m *Simulator) SeedBars(now time.Time, yield func(Bar)) {
	day, elapsed := m.clock(now)
	dates := dailyDates(day, "", day.AddDate(-1, -1, 0))

	for i, d := range dates {
		for _, symbol := range m.symbols[:min(len(m.symbols), 100)] {
			session := m.instruments[symbol].session(d)
			end := session.duration
			if d.Equal(day) {
				end = elapsed
			} else {
				yield(Bar{symbol, 86400, d.Add(time.Duration(end) * time.Second), session.end})
			}
			if i >= len(dates)-5 {
				for sec := 0; sec <= end; sec += 60 {
					yield(Bar{symbol, 60, d.Add(time.Duration(sec) * time.Second), session.price(sec)})
				}
			}
		}
	}
}

// NextCloses advances one simulated minute, skipping closed sessions.
func (m *Simulator) NextCloses(cursor time.Time) []CloseBatch {
	cursor = cursor.In(eastern)
	day := time.Date(cursor.Year(), cursor.Month(), cursor.Day(), 9, 30, 0, 0, eastern)
	sec := int(cursor.Sub(day).Seconds()) + 60
	if sec > minutes(day)*60 {
		day = nextDay(day, 1)
		sec = 0
	}
	next := day.Add(time.Duration(sec) * time.Second)
	latest := (*m.latest.Load())[m.symbols[0]]

	if next.After(latest.At) {
		return nil
	}
	batch := []CloseBatch{m.closes(day, sec, 60)}
	if sec == minutes(day)*60 {
		batch = append(batch, m.closes(day, sec, 86400))
	}

	return batch
}
