package watchlist

import (
	"context"
	"sort"
	"sync"
)

type Memory struct {
	mu    sync.Mutex
	lists map[Credential]map[string]Entry
}

func NewMemory() *Memory { return &Memory{lists: make(map[Credential]map[string]Entry)} }

func (d *Memory) Create(_ context.Context, key Credential) error {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.lists[key] = make(map[string]Entry)
	return nil
}

func (d *Memory) List(_ context.Context, key Credential) ([]Entry, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	list, ok := d.lists[key]
	if !ok {
		return nil, ErrUnknownInstallation
	}
	entries := make([]Entry, 0, len(list))
	for _, e := range list {
		entries = append(entries, e)
	}
	sort.Slice(entries, func(i, j int) bool { return entries[i].Added.After(entries[j].Added) })
	return entries, nil
}

func (d *Memory) Save(_ context.Context, key Credential, e Entry) (Entry, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	list, ok := d.lists[key]
	if !ok {
		return Entry{}, ErrUnknownInstallation
	}
	if old, ok := list[e.Symbol]; ok && old.Revision >= e.Revision {
		return old, nil
	}
	list[e.Symbol] = e
	return e, nil
}
