package market

import "strings"

// Snapshot reads a single tick, even when a new one arrives during pagination or fan-out.
type Snapshot struct {
	symbols []string
	quotes  map[string]Quote
}

func (m *Simulator) Snapshot() Snapshot {
	return Snapshot{symbols: m.symbols, quotes: *m.latest.Load()}
}

func (s Snapshot) Lookup(symbol string) (Quote, bool) {
	q, ok := s.quotes[symbol]
	return q, ok
}

func (s Snapshot) Size() int { return len(s.symbols) }

// Page returns the catalog offset of the next match, or zero at the end.
func (s Snapshot) Page(cursor, limit int, query string, selected map[string]bool) ([]Quote, int) {
	terms := strings.Fields(strings.ToLower(query))
	items := make([]Quote, 0, limit)
	for i := cursor; i < len(s.symbols); i++ {
		key := s.symbols[i]
		q := s.quotes[key]
		if len(selected) > 0 && !selected[key] {
			continue
		}
		if len(terms) > 0 && !matches(q, terms) {
			continue
		}
		if len(items) == limit {
			return items, i
		}
		items = append(items, q)
	}
	return items, 0
}

func matches(q Quote, terms []string) bool {
	label := strings.ToLower(q.Symbol + " " + q.Name)
	for _, term := range terms {
		if !strings.Contains(label, term) {
			return false
		}
	}
	return true
}
