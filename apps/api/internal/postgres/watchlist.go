package postgres

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"

	"sarwa/api/internal/watchlist"
)

func (d *Store) Create(ctx context.Context, key watchlist.Credential) error {
	if !d.ready.Load() {
		return errPreparing
	}
	_, err := d.pool.Exec(ctx, "INSERT INTO installations(credential) VALUES($1)", key[:])
	return err
}

func (d *Store) List(ctx context.Context, key watchlist.Credential) ([]watchlist.Entry, error) {
	if !d.ready.Load() {
		return nil, errPreparing
	}
	entries := []watchlist.Entry{}
	var ok bool
	if err := d.pool.QueryRow(ctx, "SELECT true FROM installations WHERE credential=$1", key[:]).Scan(&ok); errors.Is(err, pgx.ErrNoRows) {
		return nil, watchlist.ErrUnknownInstallation
	} else if err != nil {
		return nil, err
	}
	rows, err := d.pool.Query(ctx, "SELECT symbol,revision,reference_price_minor,added_at,active FROM watchlist WHERE credential=$1 ORDER BY added_at DESC", key[:])
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var e watchlist.Entry
		if err := rows.Scan(&e.Symbol, &e.Revision, &e.Price, &e.Added, &e.Active); err != nil {
			return nil, err
		}
		entries = append(entries, e)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return entries, nil
}

func (d *Store) Save(ctx context.Context, key watchlist.Credential, e watchlist.Entry) (watchlist.Entry, error) {
	var saved watchlist.Entry
	if !d.ready.Load() {
		return saved, errPreparing
	}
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

	if errors.Is(err, pgx.ErrNoRows) {
		return saved, watchlist.ErrUnknownInstallation
	}
	return saved, err
}
