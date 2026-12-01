export const FILTER_KEYS = ['marketplace', 'category', 'sentiment', 'minRating', 'includeAccessories'];

export function filtersFromParams(params) {
  return {
    marketplace: params.get('marketplace') || '',
    category: params.get('category') || '',
    sentiment: params.get('sentiment') || '',
    minRating: params.get('minRating') || '',
    includeAccessories: params.get('includeAccessories') === 'true',
  };
}

export function filterParams(filters) {
  const result = {};
  if (filters.marketplace) result.marketplace = filters.marketplace;
  if (filters.category) result.category = filters.category;
  if (filters.sentiment) result.sentiment = filters.sentiment;
  if (filters.minRating) result.minRating = filters.minRating;
  if (filters.includeAccessories) result.includeAccessories = 'true';
  return result;
}

export function apiFilters(filters) {
  return {
    marketplace: filters.marketplace || undefined,
    category: filters.category || undefined,
    sentiment: filters.sentiment || undefined,
    minRating: filters.minRating || undefined,
    includeAccessories: filters.includeAccessories ? 'true' : undefined,
  };
}

export function updateParams(current, updates) {
  const next = new URLSearchParams(current);
  for (const [key, value] of Object.entries(updates)) {
    if (value === undefined || value === null || value === '' || value === false) {
      next.delete(key);
    } else {
      next.set(key, String(value));
    }
  }
  return next;
}

export function searchPageSize(params) {
  const value = Number(params.get('pageSize'));
  return [12, 24, 48].includes(value) ? value : 24;
}

export function searchPage(params) {
  const value = Number(params.get('page'));
  return Number.isSafeInteger(value) && value >= 1 && value <= 10000 ? value : 1;
}

export function reviewPageSize(params) {
  const value = Number(params.get('reviewPageSize'));
  return [10, 20, 50].includes(value) ? value : 10;
}

export function reviewPage(params) {
  const value = Number(params.get('reviewPage'));
  return Number.isSafeInteger(value) && value >= 1 && value <= 10000 ? value : 1;
}

export function backToSearch(params) {
  const next = new URLSearchParams(params);
  next.delete('reviewPage');
  next.delete('reviewPageSize');
  const text = next.toString();
  return text ? `/?${text}` : '/';
}
