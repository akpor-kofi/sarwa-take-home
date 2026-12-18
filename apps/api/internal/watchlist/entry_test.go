package watchlist

import (
	"testing"
	"time"
)

func TestChange(t *testing.T) {
	valid := Entry{Revision: 1, Price: 22462, Added: time.Now()}
	saved, err := valid.Change("AAPL", true)
	if err != nil || !saved.Active || saved.Symbol != "AAPL" || saved.Price != valid.Price || saved.Added != valid.Added {
		t.Fatalf("save: %+v, %v", saved, err)
	}
	saved.Revision++
	removed, err := saved.Change("AAPL", false)
	if err != nil || removed.Active || removed.Price != 0 || removed.Added.Unix() != 0 || removed.Revision != 2 {
		t.Fatalf("remove: %+v, %v", removed, err)
	}
	if !removed.ConflictsWith(saved) || removed.ConflictsWith(removed) {
		t.Fatal("only retries of the winning intent should be accepted")
	}
}

func TestInvalidChanges(t *testing.T) {
	for _, entry := range []Entry{
		{Revision: 0, Price: 100, Added: time.Now()},
		{Revision: maxSafeInteger + 1, Price: 100, Added: time.Now()},
		{Revision: 1, Symbol: "NVDA", Price: 100, Added: time.Now()},
		{Revision: 1, Price: 100},
		{Revision: 1, Price: 0, Added: time.Now()},
	} {
		if _, err := entry.Change("AAPL", true); err == nil {
			t.Errorf("accepted %+v", entry)
		}
	}
}
