package market

import (
	"time"
	_ "time/tzdata"
)

var eastern = mustEastern()

func mustEastern() *time.Location {
	z, err := time.LoadLocation("America/New_York")
	if err != nil {
		panic(err)
	}
	return z
}

// A market day runs from one 4 PM New York close to the next. Midnight there is
// 9 AM in Dubai, where a reset would leave every morning's changes near zero.
func closeOn(year int, month time.Month, date int) time.Time {
	return time.Date(year, month, date, 16, 0, 0, 0, eastern)
}

// nextClose steps by date because days around a clock change last 23 or 25 hours.
func nextClose(t time.Time) time.Time {
	return closeOn(t.Year(), t.Month(), t.Day()+1)
}

func lastClose(t time.Time) time.Time {
	t = t.In(eastern)
	c := closeOn(t.Year(), t.Month(), t.Day())
	if c.After(t) {
		c = closeOn(t.Year(), t.Month(), t.Day()-1)
	}
	return c
}

// monthsBack clamps to the end of shorter months.
func monthsBack(c time.Time, months int) time.Time {
	end := closeOn(c.Year(), c.Month()-time.Month(months)+1, 0)
	return closeOn(end.Year(), end.Month(), min(c.Day(), end.Day()))
}

// closesBetween lists the daily closes in [from, to).
func closesBetween(from, to time.Time) []time.Time {
	var times []time.Time
	for c := lastClose(from); c.Before(to); c = nextClose(c) {
		if !c.Before(from) {
			times = append(times, c)
		}
	}
	return times
}

// grid lists the UTC-aligned multiples of stride seconds in [from, to).
func grid(from, to time.Time, stride int64) []time.Time {
	var times []time.Time
	for sec := (from.Unix() + stride - 1) / stride * stride; sec < to.Unix(); sec += stride {
		times = append(times, time.Unix(sec, 0).In(eastern))
	}
	return times
}
