package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"sarwa/api/internal/httpapi"
	"sarwa/api/internal/market"
	"sarwa/api/internal/postgres"
	"sarwa/api/internal/watchlist"
)

func main() {
	if err := run(); err != nil {
		slog.Error("server failed", "error", err)
		os.Exit(1)
	}
}

func run() error {
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()
	var err error
	count := 100
	if raw := os.Getenv("MARKET_SIZE"); raw != "" {
		count, err = strconv.Atoi(raw)
		if err != nil || count < 1 || count > 10000 {
			return errors.New("MARKET_SIZE must be 1..10000")
		}
	}

	start := time.Now().Truncate(time.Second)
	var lists watchlist.Repository
	var archive httpapi.Archive
	var db *postgres.Store
	if url := os.Getenv("DATABASE_URL"); url != "" {
		db, start, err = postgres.Open(ctx, url)
		if err != nil {
			return err
		}
		defer db.Close()
		lists, archive = db, db
	} else {
		lists = watchlist.NewMemory()
	}
	m := market.New(start, count, 42)
	m.Tick(time.Now())
	if db != nil {
		if err := db.Seed(ctx, m); err != nil {
			return err
		}
		go db.Archive(ctx, m, os.Getenv("DURABLE_STREAM_URL"))
	}
	handler := httpapi.New(m, lists, archive, os.Getenv("WEB_ORIGIN"))
	go func() {
		tick := time.NewTicker(time.Second)
		defer tick.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case now := <-tick.C:
				m.Tick(now)
			}
		}
	}()
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	srv := http.Server{Addr: ":" + port, Handler: handler, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, IdleTimeout: 60 * time.Second}
	done := make(chan error, 1)
	go func() { done <- srv.ListenAndServe() }()
	slog.Info("simulated market ready", "port", port, "symbols", count, "persistent", db != nil)
	select {
	case err := <-done:
		return err
	case <-ctx.Done():
		shutdown, stop := context.WithTimeout(context.Background(), 5*time.Second)
		defer stop()
		return srv.Shutdown(shutdown)
	}
}
