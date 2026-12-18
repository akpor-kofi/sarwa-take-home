import type { Period, Point } from '../data/types';

export const periods: Record<Period, string> = {
  '1D': 'Today',
  '1W': 'Past week',
  '1M': 'Past month',
  YTD: 'Year to date',
  '1Y': 'Past year',
};

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const money = (minor: number) => usd.format(minor / 100);

export function changeLabel(value: number, baseline: number) {
  if (baseline <= 0) return '—';
  const diff = value - baseline;
  const sign = diff > 0 ? '+' : diff < 0 ? '−' : '';
  const percent = ((Math.abs(diff) * 100) / baseline).toFixed(2);
  return `${sign}${money(Math.abs(diff))}  (${percent === '0.00' ? '' : sign}${percent}%)`;
}

const clock = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', ...opts });
const day = clock({ month: 'short', day: 'numeric' });
const fullDate = clock({ month: 'short', day: 'numeric', year: 'numeric' });
const month = clock({ month: 'short', year: '2-digit' });
const time = clock({ hour: 'numeric', minute: '2-digit', hour12: true });
export function dateLabel(date: string, period: Period, detailed = false) {
  const when = new Date(date);
  if (!Number.isFinite(when.getTime())) return '';
  const hhmm = time.format(when).replace(/\s+/g, ' ');
  if (period === '1D') return detailed ? hhmm + ' ET' : hhmm.slice(0, -3);
  if (period === '1W' && detailed) return day.format(when) + ' · ' + hhmm + ' ET';
  if (period === '1Y' || period === 'YTD')
    return detailed ? fullDate.format(when) : month.format(when);
  return day.format(when);
}

export function position(value: number, low: number, high: number) {
  return high > low ? Math.max(0, Math.min(1, (value - low) / (high - low))) : 0.5;
}

export function chartLayout(values: number[], baseline: number, width: number) {
  const high = Math.max(...values, baseline);
  const low = Math.min(...values, baseline);
  const y = (value: number) => 190 - 170 * position(value, low, high);
  const coords = values.map((v, index) => ({
    x: (width - 14) * (values.length === 1 ? 1 : index / (values.length - 1)),
    y: y(v),
  }));
  const last = coords.at(-1) ?? { x: width - 14, y: 105 };
  const prefix =
    'M0 ' +
    (coords[0]?.y ?? last.y) +
    coords
      .slice(0, -1)
      .map((p) => ' L' + p.x.toFixed(1) + ' ' + p.y.toFixed(1))
      .join('') +
    ' L' +
    last.x +
    ' ';
  return { coords, last, prefix, referenceY: y(baseline) };
}

export function tickLabels(points: Point[], period: Period, width: number) {
  const count = Math.min(points.length, width < 365 ? 4 : 5);
  const labels: { text: string; ratio: number }[] = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.round((i * (points.length - 1)) / Math.max(count - 1, 1));
    let text = dateLabel(points[idx].time, period);
    if (i === count - 1 && period === '1D') text += ' ET';
    if (!labels.some((label) => label.text === text))
      labels.push({ text, ratio: idx / Math.max(points.length - 1, 1) });
  }
  return labels;
}
