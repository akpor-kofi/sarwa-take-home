package market

import (
	_ "embed"
	"fmt"
	"hash/fnv"
	"math"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
	_ "time/tzdata"
)

//go:embed catalog.csv
var catalog string
var eastern = mustEastern()

func mustEastern() *time.Location {
	z, err := time.LoadLocation("America/New_York")
	if err != nil {
		panic(err)
	}
	return z
}

type instrument struct {
	Symbol               string `json:"symbol"`
	Name                 string `json:"name"`
	base, previous, open int
	seed, sector         uint64
}

type Quote struct {
	instrument
	Price    int       `json:"priceMinor"`
	Previous int       `json:"previousCloseMinor"`
	Open     int       `json:"openMinor"`
	High     int       `json:"highMinor"`
	Low      int       `json:"lowMinor"`
	Sequence int64     `json:"sequence"`
	At       time.Time `json:"quotedAt"`
	Spark    []int     `json:"sparkline"`
}

type Point struct {
	Time  time.Time `json:"time"`
	Price int       `json:"priceMinor"`
}

type History struct {
	Symbol   string  `json:"symbol"`
	Period   string  `json:"period"`
	Baseline int     `json:"baselineMinor"`
	Points   []Point `json:"points"`
}

type Simulator struct {
	started     time.Time
	symbols     []string
	instruments map[string]instrument
	latest      atomic.Pointer[map[string]Quote]
}

func New(started time.Time, size int, seed uint64) *Simulator {
	m := &Simulator{started: started, instruments: make(map[string]instrument)}
	lines := strings.Split(strings.TrimSpace(catalog), "\n")
	for i := range size {
		line := fmt.Sprintf("SIM%05d,Demo %d,%d", i, i, 1000+i*13)
		if i < len(lines) {
			line = lines[i]
		}
		fields := strings.Split(line, ",")
		hash := fnv.New64a()
		hash.Write([]byte(fields[0]))
		a := instrument{Symbol: fields[0], Name: fields[1], seed: hash.Sum64() ^ seed, sector: uint64(i/10) + seed + 1}
		switch a.Symbol {
		case "NVDA", "AMD", "INTC", "QCOM", "AVGO", "TSM", "ARM":
			a.sector = seed + 100000
		}
		a.base, _ = strconv.Atoi(fields[2])
		a.previous = a.base + int(noise(a.seed, 0)*float64(a.base)*.025)
		if len(fields) > 3 {
			a.previous, _ = strconv.Atoi(fields[3])
		}
		a.open = a.previous + int(noise(a.seed, -1)*float64(a.base)*.004)
		if len(fields) > 4 {
			a.open, _ = strconv.Atoi(fields[4])
		}
		m.symbols = append(m.symbols, a.Symbol)
		m.instruments[a.Symbol] = a
	}
	return m
}

// A fixed trading calendar keeps demo runs reproducible even on weekends.
// The simulation skips exchange closures between sessions.
var epoch = time.Date(2026, 12, 18, 9, 30, 0, 0, eastern)

func tradingDay(t time.Time) bool {
	if t.Weekday() == time.Saturday || t.Weekday() == time.Sunday {
		return false
	}
	switch t.Format("20060102") {
	case "20251127", "20251225", "20260101", "20260119", "20260216", "20260403", "20260525", "20260619", "20260703", "20260907", "20261126", "20261225", "20270101", "20270118", "20270215", "20270326", "20270531", "20270618", "20270705", "20270906", "20271125", "20271224":
		return false
	}
	return true
}

func minutes(day time.Time) int {
	switch day.Format("20060102") {
	case "20251128", "20251224", "20261127", "20261224", "20271126":
		return 210
	}
	return 390
}

func nextDay(t time.Time, dir int) time.Time {
	for {
		t = t.AddDate(0, 0, dir)
		if tradingDay(t) {
			return t
		}
	}
}

func (m *Simulator) clock(now time.Time) (time.Time, int) {
	day := epoch
	s := 21600 + max(0, int(now.Sub(m.started)/time.Second))
	for s >= minutes(day)*60 {
		s -= minutes(day) * 60
		day = nextDay(day, 1)
	}
	return day, s
}

// Keying noise by symbol and time makes replay independent of subscription order.
func noise(seed uint64, n int) float64 {
	x := seed + uint64(n)*0x9e3779b97f4a7c15
	x = (x ^ (x >> 30)) * 0xbf58476d1ce4e5b9
	x = (x ^ (x >> 27)) * 0x94d049bb133111eb
	x ^= x >> 31
	return float64(x>>11)/(1<<52) - 1
}

func wave(seed uint64, n, scale int) float64 {
	i := n / scale
	f := float64(n%scale) / float64(scale)
	return noise(seed, i)*(1-f) + noise(seed, i+1)*f
}

func (a instrument) close(day time.Time) int {
	if day.Equal(nextDay(epoch, -1)) {
		return a.previous
	}
	if day.Equal(epoch) {
		return a.base + int(.003*float64(a.base))
	}
	n := int(day.Unix() / 86400)
	change := .11*wave(42, n, 40) + .08*wave(a.sector, n, 16) + .07*wave(a.seed, n, 9) + .015*noise(a.seed, n)
	return int(math.Round(float64(a.base) * (1 + change)))
}

type session struct {
	day                           time.Time
	a                             instrument
	previous, open, end, duration int
	key                           uint64
}

func (a instrument) session(day time.Time) session {
	prev := a.close(nextDay(day, -1))
	key := uint64(day.Unix())
	open := prev + int(float64(prev)*.003*noise(key^a.seed, 1))
	if day.Equal(epoch) {
		open = a.open
	}
	return session{day, a, prev, open, a.close(day), minutes(day) * 60, key}
}

func (s session) price(sec int) int {
	if sec <= 0 {
		return s.open
	}
	if sec >= s.duration {
		return s.end
	}
	elapsed := float64(sec) / float64(s.duration)
	base := float64(s.open) + float64(s.end-s.open)*elapsed
	swing := math.Sin(elapsed * math.Pi)
	if s.day.Equal(epoch) {
		if sec <= 21600 {
			base = float64(s.open) + float64(s.a.base-s.open)*float64(sec)/21600
		} else {
			base = float64(s.a.base) + float64(s.end-s.a.base)*float64(sec-21600)/1800
		}
		swing = math.Min(1, float64(min(sec, s.duration-sec, abs(sec-21600)))/900)
	}
	key := s.a.seed ^ s.key
	variation := .003*wave(s.key, sec, 600) + .004*wave(s.a.sector^s.key, sec, 300) + .008*wave(key, sec, 180) + .0023*wave(key, sec, 37)
	// Quote-level variation is anchored at every minute boundary.
	jitter := .0005 * math.Sin(math.Pi*float64(sec%60)/60) * noise(key, sec/2)
	return max(1, int(math.Round(base+float64(s.a.base)*(variation*swing+jitter))))
}

func abs(n int) int { return max(n, -n) }

func (s session) snapshot(sec int, seq int64) Quote {
	q := Quote{instrument: s.a, Sequence: seq, At: s.day.Add(time.Duration(sec) * time.Second), Price: s.price(sec), Previous: s.previous, Open: s.open, Low: s.open, High: s.open}
	for i := 0; i < sec; i += 60 {
		v := s.price(i)
		q.Low = min(q.Low, v)
		q.High = max(q.High, v)
	}
	q.High = max(q.High, q.Price)
	q.Low = min(q.Low, q.Price)
	stride := max(1, (sec+62)/63)
	for t := 0; t < sec; t += stride {
		q.Spark = append(q.Spark, s.price(t))
	}
	q.Spark = append(q.Spark, q.Price)
	return q
}

func (m *Simulator) Tick(now time.Time) {
	day, sec := m.clock(now)
	quotes := make(map[string]Quote, len(m.symbols))
	prev := m.latest.Load()
	for _, symbol := range m.symbols {
		a := m.instruments[symbol]
		step := 1 + int(a.seed%4)
		t := sec - sec%step
		if prev != nil {
			old := (*prev)[symbol]
			if old.At.Equal(day.Add(time.Duration(t) * time.Second)) {
				quotes[symbol] = old
				continue
			}
		}
		q := a.session(day).snapshot(t, now.Unix())
		if prev != nil && (*prev)[symbol].At.Compare(day) >= 0 {
			old := (*prev)[symbol]
			q.Low = min(q.Low, old.Low)
			q.High = max(q.High, old.High)
		}
		quotes[symbol] = q
	}
	m.latest.Store(&quotes)
}
