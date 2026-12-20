package market

import (
	"math"
	"time"
)

const (
	minute = 60
	hour   = 60 * minute
	day    = 24 * hour
)

// Every symbol follows the same market-wide wave.
const marketSeed = 42

// noise is keyed by seed and position, so any past price can be recomputed.
func noise(seed uint64, n int) float64 {
	x := seed + uint64(n)*0x9e3779b97f4a7c15
	x = (x ^ (x >> 30)) * 0xbf58476d1ce4e5b9
	x = (x ^ (x >> 27)) * 0x94d049bb133111eb
	x ^= x >> 31
	return float64(x>>11)/(1<<52) - 1
}

// wave interpolates noise between knots scale seconds apart. Mixing in the
// scale keeps waves independent. The offset stops symbols turning in unison.
func wave(seed uint64, sec, scale int) float64 {
	seed ^= uint64(scale) * 0xd6e8feb86659fd93
	sec += int(seed % uint64(scale))
	f := float64(sec%scale) / float64(scale)
	return noise(seed, sec/scale)*(1-f) + noise(seed, sec/scale+1)*f
}

const calm = .45

var weekday = []struct{ hour, level float64 }{
	{0, calm}, {4, calm}, {9, .7}, {9.5, 1}, {10, 1}, {12.5, .6}, {15, .7}, {15.75, .95}, {16, .95}, {18, .6}, {20, calm}, {24, calm},
}

// activity scales short-lived moves over the New York day. Weekends stay at
// the overnight level, so prices never jump at midnight.
func activity(t time.Time) float64 {
	t = t.In(eastern)
	if t.Weekday() == time.Saturday || t.Weekday() == time.Sunday {
		return calm
	}
	h, m, s := t.Clock()
	now := float64(h*hour+m*minute+s) / hour
	i := 1
	for weekday[i].hour <= now {
		i++
	}
	a, b := weekday[i-1], weekday[i]
	return a.level + (b.level-a.level)*(now-a.hour)/(b.hour-a.hour)
}

func (a instrument) price(t time.Time) int {
	sec := int(t.Unix())
	// Size grows with the square root of the period, as in a random walk. That
	// gives a year and a day of prices the same roughness.
	change := .082*wave(marketSeed, sec, 40*day) + .052*wave(a.sector, sec, 16*day) + .039*wave(a.seed, sec, 9*day) +
		.026*wave(a.seed, sec, 4*day) + .018*wave(a.seed, sec, 2*day) + .013*wave(a.seed, sec, day) + .0065*wave(a.seed, sec, 6*hour)
	change += activity(t) * (.0035*wave(a.seed, sec, 90*minute) + .002*wave(a.seed, sec, 20*minute) +
		.0012*wave(a.seed, sec, 4*minute) + .0006*wave(a.seed, sec, 37) + .0002*wave(a.seed, sec, 2))
	return int(math.Round(float64(a.base) * (1 + change)))
}
