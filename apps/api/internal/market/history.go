package market

import (
	"errors"
	"time"
)

func (q Quote) History(period string, since time.Time) (History, error) {
	if !since.IsZero() && (since.Before(q.At.AddDate(-1, -1, 0)) || since.After(q.At)) {
		return History{}, errors.New("start outside available history")
	}
	// The market day in progress is dated by its upcoming close.
	today := nextClose(lastClose(q.At))
	var times []time.Time
	switch period {
	case "1D":
		times = grid(q.At.Add(-24*time.Hour), q.At, FiveMinutes)
	case "1W":
		times = grid(q.At.Add(-7*24*time.Hour), q.At, 30*minute)
	case "1M":
		times = closesBetween(monthsBack(today, 1), q.At)
	case "YTD":
		times = closesBetween(closeOn(today.Year()-1, time.December, 31), q.At)
	case "1Y":
		times = closesBetween(monthsBack(today, 12), q.At)
	default:
		return History{}, errors.New("unsupported chart period")
	}
	if !since.IsZero() {
		times = sinceTimes(since, q.At)
	}

	out := History{Symbol: q.Symbol, Period: period}
	for _, t := range times {
		out.Points = append(out.Points, Point{t, q.price(t)})
	}
	out.Points = append(out.Points, Point{q.At, q.Price})
	out.Baseline = out.Points[0].Price
	if period == "1D" && since.IsZero() {
		// Match the change shown in the stock list.
		out.Baseline = q.Previous
	}
	return out, nil
}

func sinceTimes(since, to time.Time) []time.Time {
	if !since.Before(to) {
		return nil
	}
	times := []time.Time{since.In(eastern)}
	after := since.Add(time.Second)
	switch span := to.Sub(since); {
	case span <= 24*time.Hour:
		// Short spans use a finer grid so a new save has a line within seconds.
		stride := min(FiveMinutes, max(1, (int64(span/time.Second)+119)/120))
		return append(times, grid(after, to, stride)...)
	case span <= 7*24*time.Hour:
		return append(times, grid(after, to, 30*minute)...)
	default:
		return append(times, closesBetween(after, to)...)
	}
}
