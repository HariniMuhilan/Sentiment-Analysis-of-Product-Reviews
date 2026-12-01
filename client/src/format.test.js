import { describe, expect, it } from 'vitest';
import {
  formatDateRange,
  formatPValue,
  formatPercent,
  formatPp,
  formatRating,
  formatNumber,
} from './format.js';

describe('format helpers', () => {
  it('preserves a valid p-value of zero', () => {
    expect(formatPValue(0)).toBe('0.0000');
    expect(formatPValue(0.03)).toBe('0.0300');
    expect(formatPValue(null)).toBe('Not available');
  });

  it('formats zero percentages as real values, not missing values', () => {
    expect(formatPercent(0)).toBe('0%');
    expect(formatPercent(12.5)).toBe('12.5%');
    expect(formatPercent(null)).toBe('—');
  });

  it('formats counts, ratings, differences, and date ranges', () => {
    expect(formatNumber(1234567)).toBe('1,234,567');
    expect(formatRating(null)).toBe('No rating');
    expect(formatRating(4.1)).toBe('4.1 / 5');
    expect(formatPp(13.57)).toBe('+13.6 pp');
    expect(formatPp(-4.2)).toBe('-4.2 pp');
    expect(formatDateRange('2020-01-01T00:00:00.000Z', '2021-01-01T00:00:00.000Z'))
      .toBe('Jan 1, 2020 – Jan 1, 2021');
    expect(formatDateRange(null, null)).toBe('Date range not available');
  });
});
