package market

import (
	_ "embed"
	"fmt"
	"hash/fnv"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
)

//go:embed catalog.csv
var catalog string

type instrument struct {
	Symbol       string `json:"symbol"`
	Name         string `json:"name"`
	base         int
	seed, sector uint64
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
	symbols     []string
	instruments map[string]instrument
	latest      atomic.Pointer[map[string]Quote]
}

func New(size int, seed uint64) *Simulator {
	m := &Simulator{instruments: make(map[string]instrument)}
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
		m.symbols = append(m.symbols, a.Symbol)
		m.instruments[a.Symbol] = a
	}
	return m
}

// Half-hour prices over the last 24 hours, before the live one.
const sparkHistory = 48

// quote builds on the previous quote, so a tick costs one price per symbol
// instead of a scan of the whole day.
func (a instrument) quote(at time.Time, sequence int64, old Quote) Quote {
	q := Quote{instrument: a, Price: a.price(at), Sequence: sequence, At: at}
	scanned := lastClose(at)
	if old.At.Before(scanned) || old.At.After(at) {
		q.Previous = a.price(scanned)
		// The market never closes, so each day opens at the previous close.
		q.Open, q.High, q.Low = q.Previous, q.Previous, q.Previous
	} else {
		q.Previous, q.Open, q.High, q.Low = old.Previous, old.Open, old.High, old.Low
		scanned = old.At
	}
	// Covering every five-minute close keeps the range true to the chart, even
	// after missed ticks.
	for _, t := range grid(scanned, at, FiveMinutes) {
		p := a.price(t)
		q.High, q.Low = max(q.High, p), min(q.Low, p)
	}
	q.High, q.Low = max(q.High, q.Price), min(q.Low, q.Price)

	// Published quotes are shared, so the slice is always new.
	q.Spark = make([]int, 0, sparkHistory+1)
	last := (at.Unix() - 1) / (30 * minute) * (30 * minute)
	if old.At.Unix() > last && !old.At.After(at) {
		q.Spark = append(q.Spark, old.Spark[:sparkHistory]...)
	} else {
		for i := range int64(sparkHistory) {
			q.Spark = append(q.Spark, a.price(time.Unix(last-(sparkHistory-1-i)*30*minute, 0)))
		}
	}
	q.Spark = append(q.Spark, q.Price)
	return q
}

func (m *Simulator) Tick(now time.Time) {
	var prev map[string]Quote
	if latest := m.latest.Load(); latest != nil {
		prev = *latest
	}
	quotes := make(map[string]Quote, len(m.symbols))
	for _, symbol := range m.symbols {
		a := m.instruments[symbol]
		step := 1 + int64(a.seed%4)
		at := time.Unix(now.Unix()/step*step, 0).In(eastern)
		old := prev[symbol]
		if old.At.Equal(at) {
			quotes[symbol] = old
			continue
		}
		quotes[symbol] = a.quote(at, now.Unix(), old)
	}
	m.latest.Store(&quotes)
}
