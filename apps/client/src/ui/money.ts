export function money(minor: number) {
  const [whole, cents] = (Math.abs(minor) / 100).toFixed(2).split('.');
  return (minor < 0 ? '−$' : '$') + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + cents;
}
