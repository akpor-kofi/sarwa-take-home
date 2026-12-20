package postgres

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"sarwa/api/internal/market"
)

// seed commits the initial set of past closes atomically.
func (d *Store) seed(ctx context.Context, m *market.Simulator) error {
	return pgx.BeginFunc(ctx, d.pool, func(tx pgx.Tx) error {
		var seeded bool
		if err := tx.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM bars)").Scan(&seeded); err != nil || seeded {
			return err
		}

		var rows [][]any
		m.SeedBars(time.Now(), func(b market.Bar) {
			rows = append(rows, []any{b.Symbol, b.Interval, b.At, b.Price})
		})
		_, err := tx.CopyFrom(ctx, pgx.Identifier{"bars"}, []string{"symbol", "interval_seconds", "stamp", "price_minor"}, pgx.CopyFromRows(rows))
		return err
	})
}

func (d *Store) persist(ctx context.Context, batches []market.CloseBatch, stream, offset string) error {
	return pgx.BeginFunc(ctx, d.pool, func(tx pgx.Tx) error {
		for _, b := range batches {
			keys := make([]string, 0, len(b.Prices))
			prices := make([]int32, 0, len(b.Prices))
			for k, p := range b.Prices {
				keys = append(keys, k)
				prices = append(prices, int32(p))
			}
			_, err := tx.Exec(ctx, `INSERT INTO bars(symbol,interval_seconds,stamp,price_minor)
 SELECT symbol,$1,$2,price FROM unnest($3::text[],$4::integer[]) AS t(symbol,price)
 ON CONFLICT DO NOTHING`, b.Interval, b.At, keys, prices)
			if err != nil {
				return err
			}
			if b.Interval == market.Daily {
				// History beyond the persisted window is reproducible from the seed.
				_, err = tx.Exec(ctx, `DELETE FROM bars WHERE (interval_seconds=300 AND stamp<$1) OR (interval_seconds=86400 AND stamp<$2)`, b.At.AddDate(0, 0, -14), b.At.AddDate(-1, -1, 0))
				if err != nil {
					return err
				}
			}
		}
		if stream == "" {
			return nil
		}
		_, err := tx.Exec(ctx, `INSERT INTO stream_checkpoint VALUES($1,$2)
 ON CONFLICT(stream) DO UPDATE SET next_offset=excluded.next_offset`, stream, offset)
		return err
	})
}

// Overlay materialized closes on the deterministic history grid. During a
// consumer outage the simulator supplies gaps and always owns the live tail.
func (d *Store) ReadCloses(ctx context.Context, h *market.History) error {
	if !d.ready.Load() {
		return errPreparing
	}
	if len(h.Points) < 2 {
		return nil
	}
	times := make([]time.Time, len(h.Points)-1)
	index := make(map[int64]int, len(times))
	for i := range times {
		times[i] = h.Points[i].Time
		index[times[i].Unix()] = i
	}
	rows, err := d.pool.Query(ctx, `SELECT stamp,price_minor FROM bars WHERE symbol=$1 AND interval_seconds IN (300,86400) AND stamp=ANY($2::timestamptz[])`, h.Symbol, times)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var at time.Time
		var price int
		if err := rows.Scan(&at, &price); err != nil {
			return err
		}
		h.Points[index[at.Unix()]].Price = price
	}
	return rows.Err()
}
