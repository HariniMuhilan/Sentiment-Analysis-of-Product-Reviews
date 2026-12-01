export class ApiError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function stringParam(value, name) {
  if (value === undefined || value === null) return '';
  if (Array.isArray(value) || typeof value === 'object') {
    throw new ApiError(400, 'invalid_parameter', `${name} must be a single value.`);
  }
  return String(value);
}

function positiveInteger(value, name, { min = 1, max = 10000, fallback } = {}) {
  if (value === undefined || value === null || value === '') {
    if (fallback !== undefined) return fallback;
    throw new ApiError(400, 'invalid_parameter', `${name} is required.`);
  }
  const raw = stringParam(value, name);
  if (!/^\d+$/.test(raw)) {
    throw new ApiError(400, 'invalid_parameter', `${name} must be a positive whole number.`);
  }
  const number = Number(raw);
  if (!Number.isSafeInteger(number) || number < min || number > max) {
    throw new ApiError(400, 'invalid_parameter', `${name} must be between ${min} and ${max}.`);
  }
  return number;
}

function booleanParam(value, name, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  const raw = stringParam(value, name).toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(raw)) return true;
  if (['0', 'false', 'no', 'off'].includes(raw)) return false;
  throw new ApiError(400, 'invalid_parameter', `${name} must be true or false.`);
}

export function parseQuery(q) {
  const raw = stringParam(q, 'q').trim();
  if (raw.length > 120) {
    throw new ApiError(400, 'query_too_long', 'Search is limited to 120 characters.');
  }
  return raw;
}

export function parseFilters(query, repository) {
  const marketplaceRaw = stringParam(query.marketplace, 'marketplace').trim();
  let marketplace = null;
  if (marketplaceRaw) {
    if (!repository.marketplaceByKey.has(marketplaceRaw)) {
      throw new ApiError(400, 'invalid_marketplace', 'That marketplace is not available.');
    }
    marketplace = marketplaceRaw;
  }

  const categoryRaw = stringParam(query.category, 'category').trim();
  let category = null;
  if (categoryRaw) {
    if (!repository.categoryLabels.has(categoryRaw)) {
      throw new ApiError(400, 'invalid_category', 'That category is not available.');
    }
    category = categoryRaw;
  }

  const sentimentRaw = stringParam(query.sentiment, 'sentiment').trim().toUpperCase();
  let sentiment = null;
  if (sentimentRaw && sentimentRaw !== 'ANY') {
    if (!['POSITIVE', 'NEUTRAL', 'NEGATIVE'].includes(sentimentRaw)) {
      throw new ApiError(400, 'invalid_sentiment', 'Sentiment must be positive, neutral, or negative.');
    }
    sentiment = sentimentRaw;
  }

  const minRatingRaw = stringParam(query.minRating, 'minRating').trim().replace(/\+$/, '');
  let minRating = null;
  if (minRatingRaw && minRatingRaw.toLowerCase() !== 'any') {
    if (!/^[1-5]$/.test(minRatingRaw)) {
      throw new ApiError(400, 'invalid_min_rating', 'Minimum rating must be a whole number from 1 to 5.');
    }
    minRating = Number(minRatingRaw);
  }

  return {
    marketplace,
    category,
    sentiment,
    minRating,
    includeAccessories: booleanParam(query.includeAccessories, 'includeAccessories', false),
  };
}

export function parseSearchParams(query, repository) {
  const q = parseQuery(query.q);
  const filters = parseFilters(query, repository);
  const page = positiveInteger(query.page, 'page', { min: 1, max: 10000, fallback: 1 });
  const requestedPageSize = positiveInteger(query.pageSize, 'pageSize', { min: 12, max: 48, fallback: 24 });
  if (![12, 24, 48].includes(requestedPageSize)) {
    throw new ApiError(400, 'invalid_page_size', 'Page size must be 12, 24, or 48.');
  }
  const sortRaw = stringParam(query.sort, 'sort').trim().toLowerCase();
  const allowedSorts = ['relevance', 'reviews', 'rating', 'name'];
  const sort = sortRaw || (q ? 'relevance' : 'reviews');
  if (!allowedSorts.includes(sort)) {
    throw new ApiError(400, 'invalid_sort', 'Sort must be relevance, reviews, rating, or name.');
  }
  return { q, filters, page, pageSize: requestedPageSize, sort };
}

export function parseAnalysisParams(query, repository) {
  return { filters: parseFilters(query, repository) };
}

export function parseReviewParams(query, repository) {
  const filters = parseFilters(query, repository);
  const page = positiveInteger(query.page, 'page', { min: 1, max: 10000, fallback: 1 });
  const pageSize = positiveInteger(query.pageSize, 'pageSize', { min: 10, max: 50, fallback: 10 });
  if (![10, 20, 50].includes(pageSize)) {
    throw new ApiError(400, 'invalid_page_size', 'Review page size must be 10, 20, or 50.');
  }
  return { filters, page, pageSize };
}

export function parseSuggestionParams(query, repository) {
  const q = parseQuery(query.q);
  const marketplaceRaw = stringParam(query.marketplace, 'marketplace').trim();
  if (marketplaceRaw && !repository.marketplaceByKey.has(marketplaceRaw)) {
    throw new ApiError(400, 'invalid_marketplace', 'That marketplace is not available.');
  }
  const categoryRaw = stringParam(query.category, 'category').trim();
  if (categoryRaw && !repository.categoryLabels.has(categoryRaw)) {
    throw new ApiError(400, 'invalid_category', 'That category is not available.');
  }
  const limit = positiveInteger(query.limit, 'limit', { min: 1, max: 10, fallback: 8 });
  return {
    q,
    marketplace: marketplaceRaw || null,
    category: categoryRaw || null,
    limit,
  };
}

export function parsePublicId(value) {
  const publicId = stringParam(value, 'productId');
  if (!/^prd_[A-Za-z0-9_-]{16}$/.test(publicId)) {
    throw new ApiError(404, 'product_not_found', 'That product could not be found.');
  }
  return publicId;
}
