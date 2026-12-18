package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io/fs"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
)

//go:embed migrations/*.sql
var migrations embed.FS

type entry struct {
	Symbol   string    `json:"symbol"`
	Revision int64     `json:"revision"`
	Price    int       `json:"referencePriceMinor"`
	Added    time.Time `json:"addedAt"`
	Active   bool      `json:"active"`
}

type store struct {
	pool               *pgxpool.Pool
	registrationWindow time.Time
	registrations      int
	mu                 sync.Mutex
	local              map[[32]byte]map[string]entry
}

func connect(ctx context.Context, url string) (*store, time.Time, error) {
	if url == "" {
		return &store{local: make(map[[32]byte]map[string]entry)}, time.Now().Truncate(time.Second), nil
	}
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		return nil, time.Time{}, err
	}
	db := stdlib.OpenDBFromPool(pool)
	defer db.Close()
	files, err := fs.Sub(migrations, "migrations")
	if err != nil {
		pool.Close()
		return nil, time.Time{}, err
	}
	provider, err := goose.NewProvider(goose.DialectPostgres, db, files)
	if err == nil {
		_, err = provider.Up(ctx)
	}
	var started time.Time
	if err == nil {
		err = pool.QueryRow(ctx, "SELECT started_at FROM simulation").Scan(&started)
	}
	if err != nil {
		pool.Close()
		return nil, started, err
	}
	return &store{pool: pool}, started, nil
}

// Cap creation on this single-process demo. Existing installations are unaffected.
func (d *store) allowRegistration(now time.Time) bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	if now.Sub(d.registrationWindow) >= time.Minute {
		d.registrationWindow = now
		d.registrations = 0
	}
	if d.registrations >= 120 {
		return false
	}
	d.registrations++
	return true
}

func (s *server) register(w http.ResponseWriter, r *http.Request) {
	if !s.db.allowRegistration(time.Now()) {
		w.Header().Set("Retry-After", "60")
		reject(w, http.StatusTooManyRequests)
		return
	}
	b := make([]byte, 32)
	rand.Read(b)
	token := hex.EncodeToString(b)
	hash := sha256.Sum256([]byte(token))
	if s.db.pool != nil {
		if _, err := s.db.pool.Exec(r.Context(), "INSERT INTO installations(credential) VALUES($1)", hash[:]); err != nil {
			unavailable(w, "register installation", err)
			return
		}
	} else {
		s.db.mu.Lock()
		s.db.local[hash] = map[string]entry{}
		s.db.mu.Unlock()
	}
	reply(w, 201, map[string]string{"token": token})
}

func (d *store) list(ctx context.Context, key [32]byte) ([]entry, error) {
	entries := []entry{}
	if d.pool == nil {
		d.mu.Lock()
		defer d.mu.Unlock()
		if d.local[key] == nil {
			return nil, pgx.ErrNoRows
		}
		for _, e := range d.local[key] {
			entries = append(entries, e)
		}
	} else {
		var ok bool
		if err := d.pool.QueryRow(ctx, "SELECT true FROM installations WHERE credential=$1", key[:]).Scan(&ok); err != nil {
			return nil, err
		}
		rows, err := d.pool.Query(ctx, "SELECT symbol,revision,reference_price_minor,added_at,active FROM watchlist WHERE credential=$1", key[:])
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		for rows.Next() {
			var e entry
			if err := rows.Scan(&e.Symbol, &e.Revision, &e.Price, &e.Added, &e.Active); err != nil {
				return nil, err
			}
			entries = append(entries, e)
		}
		if err := rows.Err(); err != nil {
			return nil, err
		}
	}
	sort.Slice(entries, func(i, j int) bool { return entries[i].Added.After(entries[j].Added) })
	return entries, nil
}

func (d *store) save(ctx context.Context, key [32]byte, e entry) (entry, error) {
	if d.pool == nil {
		d.mu.Lock()
		defer d.mu.Unlock()
		list, ok := d.local[key]
		if !ok {
			return entry{}, pgx.ErrNoRows
		}
		if old, ok := list[e.Symbol]; ok && old.Revision >= e.Revision {
			return old, nil
		}
		list[e.Symbol] = e
		return e, nil
	}
	var saved entry
	err := d.pool.QueryRow(ctx, `
 INSERT INTO watchlist AS w (credential,symbol,revision,reference_price_minor,added_at,active)
 SELECT credential,$2,$3,$4,$5,$6 FROM installations WHERE credential=$1
 ON CONFLICT(credential,symbol) DO UPDATE SET
 revision=excluded.revision, reference_price_minor=excluded.reference_price_minor,
 added_at=excluded.added_at, active=excluded.active WHERE excluded.revision>w.revision
 RETURNING symbol,revision,reference_price_minor,added_at,active`, key[:], e.Symbol, e.Revision, e.Price, e.Added, e.Active).Scan(&saved.Symbol, &saved.Revision, &saved.Price, &saved.Added, &saved.Active)
	if errors.Is(err, pgx.ErrNoRows) {
		err = d.pool.QueryRow(ctx, `SELECT symbol,revision,reference_price_minor,added_at,active FROM watchlist WHERE credential=$1 AND symbol=$2`, key[:], e.Symbol).Scan(&saved.Symbol, &saved.Revision, &saved.Price, &saved.Added, &saved.Active)
	}
	return saved, err
}

func (s *server) watch(w http.ResponseWriter, r *http.Request) {
	token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	if !ok || len(token) != 64 {
		reject(w, 401)
		return
	}
	key := sha256.Sum256([]byte(token))
	fail := func(err error) {
		if errors.Is(err, pgx.ErrNoRows) {
			reject(w, 401)
		} else {
			unavailable(w, "watchlist", err)
		}
	}
	if r.Method == http.MethodGet {
		entries, err := s.db.list(r.Context(), key)
		if err != nil {
			fail(err)
			return
		}
		reply(w, 200, map[string]any{"items": entries})
		return
	}
	symbol := r.PathValue("symbol")
	if _, ok := s.market.instruments[symbol]; !ok {
		reject(w, 404)
		return
	}
	var e entry
	if json.NewDecoder(r.Body).Decode(&e) != nil || e.Revision <= 0 || e.Revision > 9007199254740991 || e.Symbol != "" && e.Symbol != symbol {
		reject(w, 400)
		return
	}
	e.Symbol = symbol
	e.Active = r.Method == http.MethodPut
	if e.Active && (e.Price <= 0 || e.Price > 9007199254740991 || e.Added.IsZero()) {
		reject(w, 400)
		return
	}
	if !e.Active {
		e.Price = 0
		e.Added = time.Unix(0, 0)
	}
	saved, err := s.db.save(r.Context(), key, e)
	if err != nil {
		fail(err)
		return
	}
	if saved.Revision != e.Revision || saved.Active != e.Active {
		reply(w, 409, saved)
		return
	}
	reply(w, 200, saved)
}
