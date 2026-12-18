package market

import (
	"errors"
	"slices"
	"time"
)

func dailyDates(day time.Time, period string, since time.Time) []time.Time {
	start := day
	switch period {
	case "1W":
		for range 4 {
			start = nextDay(start, -1)
		}
	case "1M":
		start = day.AddDate(0, -1, 0)
		// AddDate normalizes February 31 into March. Clamp to February's last day.
		if start.Month() == day.Month() {
			start = day.AddDate(0, 0, -day.Day())
		}
	case "YTD":
		start = time.Date(day.Year(), 1, 1, 0, 0, 0, 0, eastern)
	case "1Y":
		start = day.AddDate(-1, 0, 0)
	}
	if !since.IsZero() {
		start = since.In(eastern)
		start = time.Date(start.Year(), start.Month(), start.Day(), 9, 30, 0, 0, eastern)
	}
	var dates []time.Time
	for d := day; !d.Before(start); d = nextDay(d, -1) {
		dates = append(dates, d)
	}
	slices.Reverse(dates)
	return dates
}

func (q Quote) History(period string, since time.Time) (History, error) {
	switch period {
	case "1D", "1W", "1M", "YTD", "1Y":
	default:
		return History{}, errors.New("unsupported chart period")
	}
	if !since.IsZero() && (since.Before(q.At.AddDate(-1, -1, 0)) || since.After(q.At)) {
		return History{}, errors.New("start outside available history")
	}

	day := time.Date(q.At.Year(), q.At.Month(), q.At.Day(), 9, 30, 0, 0, eastern)
	dates := dailyDates(day, period, since)
	out := History{Symbol: q.Symbol, Period: period, Baseline: q.Previous}
	if len(dates) > 0 {
		out.Baseline = q.close(nextDay(dates[0], -1))
	}
	for _, d := range dates {
		s := q.session(d)
		end := s.duration
		if d.Equal(day) {
			end = int(q.At.Sub(day).Seconds())
		}
		stride := s.duration
		if len(dates) <= 5 {
			stride = 900
			if len(dates) == 1 {
				stride = 60
			}
		}
		start := 0
		if !since.Before(d) {
			start = int(since.Sub(d) / time.Second)
			if len(dates) == 1 {
				// Keep short watchlist histories meaningful even during the first minute.
				stride = min(60, max(1, (end-start+119)/120))
			}
			if start < end && (start%stride != 0 || stride == s.duration) {
				out.Points = append(out.Points, Point{since, s.price(start)})
			}
		}
		if stride < s.duration {
			for sec := (start + stride - 1) / stride * stride; sec < end; sec += stride {
				out.Points = append(out.Points, Point{d.Add(time.Duration(sec) * time.Second), s.price(sec)})
			}
		}
		out.Points = append(out.Points, Point{d.Add(time.Duration(end) * time.Second), s.price(end)})
	}
	if !since.IsZero() && len(out.Points) > 0 {
		out.Baseline = out.Points[0].Price
	}
	return out, nil
}
