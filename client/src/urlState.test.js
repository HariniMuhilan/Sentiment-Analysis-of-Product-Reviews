import { describe, expect, it } from 'vitest';
import {
  backToSearch,
  filterParams,
  filtersFromParams,
  reviewPage,
  reviewPageSize,
  searchPage,
  searchPageSize,
  updateParams,
} from './urlState.js';

describe('URL state helpers', () => {
  it('reads filters and booleans from URL parameters', () => {
    const params = new URLSearchParams('marketplace=amazon&category=Electronics&sentiment=POSITIVE&minRating=4&includeAccessories=true');
    expect(filtersFromParams(params)).toEqual({
      marketplace: 'amazon',
      category: 'Electronics',
      sentiment: 'POSITIVE',
      minRating: '4',
      includeAccessories: true,
    });
    expect(filterParams(filtersFromParams(params))).toEqual({
      marketplace: 'amazon',
      category: 'Electronics',
      sentiment: 'POSITIVE',
      minRating: '4',
      includeAccessories: 'true',
    });
  });

  it('removes empty values and resets the page on filter changes', () => {
    const current = new URLSearchParams('q=TV&page=3&sentiment=NEGATIVE');
    const next = updateParams(current, { sentiment: undefined, page: undefined });
    expect(next.toString()).toBe('q=TV');
  });

  it('validates page sizes and falls back to safe defaults', () => {
    expect(searchPageSize(new URLSearchParams('pageSize=48'))).toBe(48);
    expect(searchPageSize(new URLSearchParams('pageSize=13'))).toBe(24);
    expect(searchPage(new URLSearchParams('page=0'))).toBe(1);
    expect(reviewPageSize(new URLSearchParams('reviewPageSize=50'))).toBe(50);
    expect(reviewPageSize(new URLSearchParams('reviewPageSize=24'))).toBe(10);
    expect(reviewPage(new URLSearchParams('reviewPage=4'))).toBe(4);
  });

  it('keeps search and filter state in the back link but drops review pagination', () => {
    const params = new URLSearchParams('q=TV&sentiment=POSITIVE&page=2&reviewPage=3&reviewPageSize=20');
    expect(backToSearch(params)).toBe('/?q=TV&sentiment=POSITIVE&page=2');
    expect(backToSearch(new URLSearchParams())).toBe('/');
  });
});
