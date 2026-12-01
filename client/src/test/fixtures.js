import { vi } from 'vitest';

export const PRODUCT_ID = 'prd_aaaaaaaaaaaaaaaa';

export const meta = {
  app: { name: 'Sentiment Explorer', version: '1.0.0' },
  data: {
    totalReviews: 8351656,
    mappedReviews: 8351559,
    unmappedReviews: 97,
    totalProducts: 200655,
    productGroups: 200876,
    marketplaces: [
      { key: 'amazon', label: 'Amazon', reviewCount: 8349955 },
      { key: 'best-buy', label: 'Best Buy', reviewCount: 855 },
      { key: 'ebay', label: 'eBay', reviewCount: 21 },
      { key: 'target', label: 'Target', reviewCount: 424 },
      { key: 'walmart', label: 'Walmart', reviewCount: 401 },
    ],
    categories: [
      { value: 'Electronics', label: 'Electronics', productCount: 120000, reviewCount: 6000000 },
      { value: 'Appliances', label: 'Appliances', productCount: 50000, reviewCount: 1500000 },
      { value: 'All Beauty', label: 'Beauty', productCount: 30000, reviewCount: 800000 },
    ],
    sentiments: [
      { value: 'POSITIVE', label: 'Positive' },
      { value: 'NEUTRAL', label: 'Neutral' },
      { value: 'NEGATIVE', label: 'Negative' },
    ],
    ratingOptions: [1, 2, 3, 4, 5],
    comparisonThreshold: 30,
    dataNotes: ['Amazon reviews come from a historical research corpus.'],
  },
  source: { database: 'sentiment_reviews.db', readOnly: true, queryOnly: true, journalMode: 'wal' },
  cache: { builtAt: '2026-11-29T10:00:00.000Z', buildMs: 74800, schemaVersion: '1' },
};

const sentiment = {
  positive: { count: 49, percent: 57.6 },
  neutral: { count: 24, percent: 28.2 },
  negative: { count: 12, percent: 14.1 },
};

export const searchResponse = {
  query: {
    raw: 'TV',
    mode: 'search',
    tokens: ['tv'],
    phrases: [],
    genericMainProduct: true,
    explicitAccessory: false,
    accessoriesSuppressed: true,
    includeAccessories: false,
  },
  filters: {
    marketplace: null,
    category: null,
    sentiment: null,
    minRating: null,
    includeAccessories: false,
  },
  sort: 'relevance',
  products: [
    {
      publicId: PRODUCT_ID,
      name: 'Samsung 55 Inch 4K Smart TV',
      category: 'Electronics',
      categoryLabel: 'Electronics',
      listingCount: 2,
      reviewCount: 85,
      overallReviewCount: 85,
      avgRating: 4.12,
      ratedCount: 85,
      missingRatingCount: 0,
      sentiment,
      marketplaces: [
        { key: 'amazon', label: 'Amazon', reviewCount: 40, avgRating: 4.2 },
        { key: 'best-buy', label: 'Best Buy', reviewCount: 35, avgRating: 3.9 },
        { key: 'target', label: 'Target', reviewCount: 10, avgRating: 4.4 },
      ],
      marketplaceCount: 3,
    },
    {
      publicId: 'prd_bbbbbbbbbbbbbbbb',
      name: 'TCL 65 Inch Roku TV',
      category: 'Electronics',
      categoryLabel: 'Electronics',
      listingCount: 1,
      reviewCount: 63,
      overallReviewCount: 63,
      avgRating: 4.3,
      ratedCount: 63,
      missingRatingCount: 0,
      sentiment: {
        positive: { count: 44, percent: 69.8 },
        neutral: { count: 11, percent: 17.5 },
        negative: { count: 8, percent: 12.7 },
      },
      marketplaces: [
        { key: 'amazon', label: 'Amazon', reviewCount: 31, avgRating: 4.3 },
        { key: 'walmart', label: 'Walmart', reviewCount: 32, avgRating: 4.3 },
      ],
      marketplaceCount: 2,
    },
  ],
  resultCount: 18,
  pagination: { page: 1, pageSize: 24, totalItems: 18, totalPages: 1, hasNext: false, hasPrevious: false },
  notes: ['Accessories are hidden for this broad product search. Choose “Include accessories” to see them.'],
};

export const emptySearchResponse = {
  ...searchResponse,
  filters: {
    marketplace: null,
    category: null,
    sentiment: { value: 'NEGATIVE', label: 'Negative' },
    minRating: null,
    includeAccessories: false,
  },
  products: [],
  resultCount: 0,
  pagination: { page: 1, pageSize: 24, totalItems: 0, totalPages: 0, hasNext: false, hasPrevious: false },
  notes: ['No products match this search and filter combination.'],
};

const review = (overrides = {}) => ({
  rating: 5,
  sentiment: 'POSITIVE',
  sentimentLabel: 'Positive',
  headline: 'Excellent picture',
  text: 'Review text for product 1. positive experience.',
  date: '2021-05-01T00:00:00.000Z',
  marketplace: { key: 'amazon', label: 'Amazon' },
  ...overrides,
});

export const analysisResponse = {
  product: {
    publicId: PRODUCT_ID,
    name: 'Samsung 55 Inch 4K Smart TV',
    category: 'Electronics',
    categoryLabel: 'Electronics',
    listingCount: 2,
    firstReviewDate: '2019-01-01T00:00:00.000Z',
    lastReviewDate: '2022-06-01T00:00:00.000Z',
    overall: {
      reviewCount: 85,
      avgRating: 4.12,
      ratedCount: 85,
      missingRatingCount: 0,
      sentiment,
      marketplaceCount: 3,
      marketplaces: [
        { key: 'amazon', label: 'Amazon', reviewCount: 40, avgRating: 4.2 },
        { key: 'best-buy', label: 'Best Buy', reviewCount: 35, avgRating: 3.9 },
        { key: 'target', label: 'Target', reviewCount: 10, avgRating: 4.4 },
      ],
    },
  },
  filters: {
    marketplace: null,
    category: null,
    sentiment: null,
    minRating: null,
    includeAccessories: false,
  },
  analysis: {
    hasMatchingReviews: true,
    matchingReviewCount: 85,
    ratedCount: 85,
    missingRatingCount: 0,
    avgRating: 4.12,
    sentiment,
    ratingDistribution: [
      { rating: 5, count: 45, percent: 52.9 },
      { rating: 4, count: 20, percent: 23.5 },
      { rating: 3, count: 10, percent: 11.8 },
      { rating: 2, count: 5, percent: 5.9 },
      { rating: 1, count: 5, percent: 5.9 },
    ],
    marketplaceResults: [
      {
        key: 'amazon', label: 'Amazon', reviewCount: 40, positiveCount: 26, neutralCount: 9,
        negativeCount: 5, ratedCount: 40, avgRating: 4.2, positivePercent: 65,
        neutralPercent: 22.5, negativePercent: 12.5,
      },
      {
        key: 'best-buy', label: 'Best Buy', reviewCount: 35, positiveCount: 18, neutralCount: 12,
        negativeCount: 5, ratedCount: 35, avgRating: 3.9, positivePercent: 51.4,
        neutralPercent: 34.3, negativePercent: 14.3,
      },
      {
        key: 'target', label: 'Target', reviewCount: 10, positiveCount: 5, neutralCount: 3,
        negativeCount: 2, ratedCount: 10, avgRating: 4.4, positivePercent: 50,
        neutralPercent: 30, negativePercent: 20,
      },
    ],
    examples: [
      review(),
      review({ rating: 1, sentiment: 'NEGATIVE', sentimentLabel: 'Negative', headline: 'Arrived damaged', text: 'Review text for product 1. negative experience.', date: '2021-04-01T00:00:00.000Z' }),
    ],
    comparison: {
      available: true,
      threshold: 30,
      alpha: 0.05,
      method: 'Two-sided two-proportion z-test; 95% Newcombe confidence interval for the difference; Cohen’s h effect size.',
      marketplaces: [
        { key: 'amazon', label: 'Amazon', reviewCount: 40, positiveCount: 26, positiveRate: 0.65, avgRating: 4.2, qualifies: true },
        { key: 'best-buy', label: 'Best Buy', reviewCount: 35, positiveCount: 18, positiveRate: 0.5142857142857142, avgRating: 3.9, qualifies: true },
        { key: 'target', label: 'Target', reviewCount: 10, positiveCount: 5, positiveRate: 0.5, avgRating: 4.4, qualifies: false },
      ],
      qualifyingMarketplaceCount: 2,
      pairwise: [
        {
          marketplaceA: { key: 'amazon', label: 'Amazon', sampleSize: 40, positiveRate: 0.65 },
          marketplaceB: { key: 'best-buy', label: 'Best Buy', sampleSize: 35, positiveRate: 0.5142857142857142 },
          differencePp: 13.57142857142857,
          ciLowPp: -3.2,
          ciHighPp: 30.4,
          pValue: 0,
          effectSize: 0.28,
          effectMagnitude: 'small',
          significant: true,
          higher: 'amazon',
        },
      ],
      significantPairCount: 1,
      summary: '1 of 1 pairwise comparisons show a statistically significant difference in positive sentiment share at the 5% level.',
      reason: null,
    },
    notes: [],
  },
};

export const reviewsResponse = {
  product: {
    publicId: PRODUCT_ID,
    name: 'Samsung 55 Inch 4K Smart TV',
    category: 'Electronics',
    categoryLabel: 'Electronics',
  },
  filters: {
    marketplace: null,
    category: null,
    sentiment: null,
    minRating: null,
    includeAccessories: false,
  },
  reviews: [
    review({ headline: 'Excellent picture', text: 'Review text for product 1. positive experience.' }),
    review({ rating: 3, sentiment: 'NEUTRAL', sentimentLabel: 'Neutral', headline: 'It is fine', text: 'Review text for product 1. neutral experience.' }),
    review({ rating: null, sentiment: 'NEGATIVE', sentimentLabel: 'Negative', headline: 'Missing parts', text: 'Review text for product 1. negative experience.' }),
  ],
  pagination: { page: 1, pageSize: 10, totalItems: 85, totalPages: 9, hasNext: true, hasPrevious: false },
  notes: ['Some reviews on this page do not include a rating. Missing ratings are labeled explicitly.'],
};

export function installFetchMock(routes) {
  const calls = [];
  const mock = vi.fn(async (input) => {
    const url = new URL(String(input), 'http://localhost');
    calls.push(url);
    const handler = routes[url.pathname];
    const body = typeof handler === 'function' ? handler(url) : handler;
    if (body === undefined) {
      return {
        ok: false,
        status: 404,
        json: async () => ({ error: { code: 'not_found', message: 'Not found' } }),
      };
    }
    return { ok: true, status: 200, json: async () => body };
  });
  vi.stubGlobal('fetch', mock);
  return calls;
}
