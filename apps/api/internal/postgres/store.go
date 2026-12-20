package postgres

import (
	"context"
	"embed"
	"errors"
	"io/fs"
	"log/slog"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"

	"sarwa/api/internal/market"
)

//go:embed migrations/*.sql
var migrations embed.FS

var errPreparing = errors.New("database is not prepared")

const retryDelay = 5 * time.Second

// Store rejects requests until Run has prepared the schema.
type Store struct {
	pool  *pgxpool.Pool
	ready atomic.Bool
}

// New does not connect. Prices stay available while PostgreSQL is down.
func New(ctx context.Context, url string) (*Store, error) {
	config, err := pgxpool.ParseConfig(url)
	if err != nil {
		return nil, err
	}
	config.ConnConfig.ConnectTimeout = 5 * time.Second
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		return nil, err
	}
	return &Store{pool: pool}, nil
}

func (d *Store) Close() { d.pool.Close() }

func (d *Store) Ping(ctx context.Context) error {
	if !d.ready.Load() {
		return errPreparing
	}
	return d.pool.Ping(ctx)
}

// Run prepares the database, then archives closes until ctx ends.
func (d *Store) Run(ctx context.Context, m *market.Simulator, stream string) {
	cursor, err := d.prepare(ctx, m)
	if stream != "" {
		if err != nil {
			// The stream keeps closes while the database is down. Any already
			// stored are ignored on arrival.
			cursor = time.Now().Add(-24 * time.Hour)
		}
		go d.produce(ctx, m, stream, cursor)
	}
	for err != nil {
		slog.Warn("prepare database", "error", err)
		if !pause(ctx, retryDelay) {
			return
		}
		cursor, err = d.prepare(ctx, m)
	}
	slog.Info("database ready")
	if stream != "" {
		d.consume(ctx, stream)
	} else {
		d.produce(ctx, m, "", cursor)
	}
}

// prepare returns the time of the latest archived close.
func (d *Store) prepare(ctx context.Context, m *market.Simulator) (time.Time, error) {
	var cursor time.Time
	if err := d.migrate(ctx); err != nil {
		return cursor, err
	}
	if err := d.seed(ctx, m); err != nil {
		return cursor, err
	}
	err := d.pool.QueryRow(ctx, "SELECT max(stamp) FROM bars WHERE interval_seconds=$1", market.FiveMinutes).Scan(&cursor)
	if err == nil {
		d.ready.Store(true)
	}
	return cursor, err
}

func (d *Store) migrate(ctx context.Context) error {
	files, err := fs.Sub(migrations, "migrations")
	if err != nil {
		return err
	}
	db := stdlib.OpenDBFromPool(d.pool)
	defer db.Close()
	provider, err := goose.NewProvider(goose.DialectPostgres, db, files)
	if err != nil {
		return err
	}
	_, err = provider.Up(ctx)
	return err
}

// pause reports false once ctx ends.
func pause(ctx context.Context, delay time.Duration) bool {
	select {
	case <-ctx.Done():
		return false
	case <-time.After(delay):
		return true
	}
}
