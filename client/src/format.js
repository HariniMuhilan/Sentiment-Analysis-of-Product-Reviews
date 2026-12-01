const numberFormatter = new Intl.NumberFormat('en-US');
const compactFormatter = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const dateFormatter = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

export function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return numberFormatter.format(Number(value));
}

export function formatCompact(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return compactFormatter.format(Number(value));
}

export function formatPercent(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const number = Number(value);
  return `${number.toFixed(number % 1 === 0 ? 0 : 1)}%`;
}

export function formatRating(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return 'No rating';
  return `${Number(value).toFixed(1)} / 5`;
}

export function formatRatingShort(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return Number(value).toFixed(1);
}

export function formatDate(value) {
  if (!value) return 'Date not available';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date not available';
  return dateFormatter.format(date);
}

export function formatDateRange(first, last) {
  if (!first && !last) return 'Date range not available';
  if (first && last) return `${formatDate(first)} – ${formatDate(last)}`;
  return formatDate(first || last);
}

export function formatPValue(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return 'Not available';
  const number = Number(value);
  if (number === 0) return '0.0000';
  if (number < 0.0001) return '< 0.0001';
  return number.toFixed(4);
}

export function formatPp(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return 'Not available';
  const number = Number(value);
  const sign = number > 0 ? '+' : '';
  return `${sign}${number.toFixed(1)} pp`;
}

export function formatEffect(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return 'Not available';
  return Number(value).toFixed(2);
}

export function formatInterval(low, high) {
  if (low === null || low === undefined || high === null || high === undefined) return 'Not available';
  return `${Number(low).toFixed(1)} to ${Number(high).toFixed(1)} pp`;
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return Number(count) === 1 ? singular : plural;
}

export function sentimentLabel(value) {
  const labels = { POSITIVE: 'Positive', NEUTRAL: 'Neutral', NEGATIVE: 'Negative' };
  return labels[value] || value;
}
