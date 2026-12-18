export function linePath(values: readonly number[], width: number, height: number) {
  if (!values.length) return '';
  const min = Math.min(...values),
    max = Math.max(...values);
  if (min === max) return 'M0 ' + height / 2 + 'H' + width;
  return values
    .map((value, i) => {
      const x = (i * (width - 2)) / (values.length - 1) + 1;
      const y = 1 + ((max - value) * (height - 2)) / (max - min);
      return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    })
    .join('');
}
