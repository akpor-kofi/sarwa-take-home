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
	db, start, err := connect(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		return err
	}
	if db.pool != nil {
		defer db.pool.Close()
	}
	count := 100
	if raw := os.Getenv("MARKET_SIZE"); raw != "" {
		count, err = strconv.Atoi(raw)
		if err != nil || count < 1 || count > 10000 {
			return errors.New("MARKET_SIZE must be 1..10000")
		}
	}
	m := newMarket(start, count, 42)
	m.tick(time.Now())
	s := &server{m, db}
	if db.pool != nil {
		if err := s.seed(ctx); err != nil {
			return err
		}
		go s.archive(ctx, os.Getenv("DURABLE_STREAM_URL"))
	}
	go func() {
		tick := time.NewTicker(time.Second)
		defer tick.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case now := <-tick.C:
				m.tick(now)
			}
		}
	}()
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	srv := http.Server{Addr: ":" + port, Handler: s.router(), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, IdleTimeout: 60 * time.Second}
	done := make(chan error, 1)
	go func() { done <- srv.ListenAndServe() }()
	slog.Info("simulated market ready", "port", port, "symbols", count, "persistent", db.pool != nil)
	select {
	case err := <-done:
		return err
	case <-ctx.Done():
		shutdown, stop := context.WithTimeout(context.Background(), 5*time.Second)
		defer stop()
		return srv.Shutdown(shutdown)
	}
}
