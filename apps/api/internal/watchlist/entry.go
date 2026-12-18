package watchlist

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"time"
)

var ErrUnknownInstallation = errors.New("unknown installation")

type Credential [sha256.Size]byte

func HashToken(token string) Credential {
	return sha256.Sum256([]byte(token))
}

// Both stores must apply revisions atomically and return the winning entry.
type Repository interface {
	Create(context.Context, Credential) error
	List(context.Context, Credential) ([]Entry, error)
	Save(context.Context, Credential, Entry) (Entry, error)
}

func Register(ctx context.Context, repo Repository) (string, error) {
	var bytes [32]byte
	rand.Read(bytes[:])
	token := hex.EncodeToString(bytes[:])
	if err := repo.Create(ctx, HashToken(token)); err != nil {
		return "", err
	}
	return token, nil
}

type Entry struct {
	Symbol   string    `json:"symbol"`
	Revision int64     `json:"revision"`
	Price    int       `json:"referencePriceMinor"`
	Added    time.Time `json:"addedAt"`
	Active   bool      `json:"active"`
}

const maxSafeInteger = 1<<53 - 1

// A removal keeps its revision so an older offline save cannot restore it.
func (e Entry) Change(symbol string, active bool) (Entry, error) {
	if e.Revision <= 0 || e.Revision > maxSafeInteger || (e.Symbol != "" && e.Symbol != symbol) {
		return Entry{}, errors.New("invalid symbol or revision")
	}
	e.Symbol = symbol
	e.Active = active
	if active && (e.Price <= 0 || e.Price > maxSafeInteger || e.Added.IsZero()) {
		return Entry{}, errors.New("invalid reference price or time")
	}
	if !active {
		e.Price = 0
		e.Added = time.Unix(0, 0)
	}
	return e, nil
}

func (e Entry) ConflictsWith(request Entry) bool {
	return e.Revision != request.Revision || e.Active != request.Active
}
