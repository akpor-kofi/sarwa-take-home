export function money(minor: number) {
  const [whole, cents] = (Math.abs(minor) / 100).toFixed(2).split('.');
  return (minor < 0 ? '−$' : '$') + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + cents;
}

export function percent(nowMinor: number, baseMinor: number) {
  if (baseMinor <= 0) return '—';
  const digits = Math.abs(((nowMinor - baseMinor) / baseMinor) * 100).toFixed(2);
  if (digits === '0.00') return '0.00%';
  return (nowMinor < baseMinor ? '−' : '+') + digits + '%';
}

export function breadth(up: number, total: number) {
  if (total === 1) return up ? '1 stock is up' : 'No stocks are up';
  return `${up} of ${total} stocks ${up === 1 ? 'is' : 'are'} up`;
}
