package postgres

import (
	"context"
	"embed"
	"io/fs"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
)

//go:embed migrations/*.sql
var migrations embed.FS

type Store struct{ pool *pgxpool.Pool }

func (d *Store) Close() { d.pool.Close() }

func (d *Store) Ping(ctx context.Context) error { return d.pool.Ping(ctx) }

func Open(ctx context.Context, url string) (*Store, time.Time, error) {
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
	return &Store{pool: pool}, started, nil
}
