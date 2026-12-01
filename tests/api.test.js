import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import request from 'supertest';
import { cacheFreshness } from '../server/database.js';
import { createFixture } from './helpers.js';

let fixture;
let app;

before(async () => {
  fixture = await createFixture();
  app = fixture.app;
});

after(() => {
  fixture?.close();
});

async function search(query = {}) {
  return request(app).get('/api/search').query(query);
}

async function findProduct(query) {
  const response = await search({ q: query, pageSize: 24 });
  assert.equal(response.status, 200);
  assert.ok(response.body.products.length > 0, `expected a product for ${query}`);
  return response.body.products[0];
}

test('health reports a read-only, query-only source and a fresh catalog', async () => {
  const response = await request(app).get('/api/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.ready, true);
  assert.equal(response.body.checks.source.readOnly, true);
  assert.equal(response.body.checks.source.queryOnly, true);
  assert.equal(response.body.checks.source.journalMode, 'delete');
  assert.equal(response.body.checks.catalog.ok, true);
});

test('metadata uses readable marketplace labels and omits marketplaces with no reviews', async () => {
  const response = await request(app).get('/api/meta');
  assert.equal(response.status, 200);
  const labels = response.body.data.marketplaces.map((item) => item.label);
  assert.deepEqual(labels, ['Amazon', 'Best Buy', 'eBay', 'Target', 'Walmart']);
  assert.ok(!labels.includes('Flipkart'));
  const serialized = JSON.stringify(response.body);
  assert.ok(!serialized.includes('amazon_ucsd_2023'));
  assert.ok(!serialized.includes('bestbuy'));
  assert.equal(response.body.data.comparisonThreshold, 30);
});

test('demo metadata clearly labels synthetic review records', async () => {
  const response = await request(app).get('/api/meta');
  assert.equal(response.status, 200);
  assert.equal(response.body.source.isDemo, true);
  assert.match(response.body.data.dataNotes[0], /synthetic review records/i);
  assert.match(response.body.data.dataNotes[0], /not real customer reviews/i);
});

test('bundled demo catalog remains fresh when Git assigns the database a new checkout mtime', () => {
  const demoSourcePath = `${fixture.directory}/demo_reviews.db`;
  fs.copyFileSync(fixture.sourcePath, demoSourcePath);
  fs.utimesSync(demoSourcePath, new Date(), new Date());
  assert.equal(cacheFreshness(fixture.summary, demoSourcePath).fresh, true);
});

test('TV search prioritizes televisions and suppresses obvious accessories and compatibility-only matches', async () => {
  const response = await search({ q: 'TV', pageSize: 24 });
  assert.equal(response.status, 200);
  const names = response.body.products.map((product) => product.name);
  assert.equal(response.body.query.mode, 'search');
  assert.equal(response.body.query.accessoriesSuppressed, true);
  assert.ok(names.some((name) => name.includes('Samsung 55 Inch')));
  assert.ok(names.some((name) => name.includes('TCL 65 Inch')));
  assert.ok(!names.some((name) => name.includes('TV Wall Mount')));
  assert.ok(!names.some((name) => name.includes('Universal Remote Control')));
  assert.ok(!names.some((name) => name.includes('TV Stand')));
  assert.ok(!names.some((name) => name.includes('TV Antenna')));
  assert.ok(!names.some((name) => name.includes('HDMI Cable')));
  assert.ok(!names.some((name) => name === 'Sony Wireless Headphones for TV'));
  const fireIndex = names.findIndex((name) => name.includes('Fire TV Stick'));
  const televisionIndex = names.findIndex((name) => name.includes('TCL 65 Inch'));
  assert.ok(fireIndex === -1 || fireIndex > televisionIndex, 'streaming sticks should rank after televisions');
});

test('TV remote search allows accessories and ranks remote controls first', async () => {
  const response = await search({ q: 'TV remote', pageSize: 24 });
  assert.equal(response.status, 200);
  const names = response.body.products.map((product) => product.name);
  assert.equal(response.body.query.explicitAccessory, true);
  assert.equal(response.body.query.accessoriesSuppressed, false);
  assert.ok(names.some((name) => name.includes('Universal Remote Control')));
  assert.ok(names.some((name) => name.includes('Smart TV Remote Control')));
  assert.ok(names.some((name) => name.includes('Fire TV Stick')));
  assert.ok(!names.some((name) => name.includes('TV Wall Mount')));
  const remoteIndex = names.findIndex((name) => name.includes('Remote Control'));
  const fireIndex = names.findIndex((name) => name.includes('Fire TV Stick'));
  assert.ok(remoteIndex >= 0 && remoteIndex < fireIndex, 'remote controls should rank above streaming sticks');
});

test('multiword product search requires every meaningful word in the product name', async () => {
  const response = await search({ q: 'Samsung 55', pageSize: 24 });
  assert.equal(response.status, 200);
  assert.ok(response.body.products.length > 0);
  for (const product of response.body.products) {
    const name = product.name.toLowerCase();
    assert.ok(name.includes('samsung'));
    assert.ok(name.includes('55'));
  }
});

test('an empty query browses the catalog in review-count order', async () => {
  const response = await search({ pageSize: 24 });
  assert.equal(response.status, 200);
  assert.equal(response.body.query.mode, 'browse');
  assert.equal(response.body.products.length, 24);
  assert.ok(response.body.resultCount > 24);
  assert.ok(response.body.products[0].reviewCount >= response.body.products[1].reviewCount);
  assert.equal(response.body.pagination.page, 1);
  assert.equal(response.body.pagination.pageSize, 24);
});

test('marketplace scoping filters products and deduplicates marketplace coverage', async () => {
  const response = await search({ marketplace: 'best-buy', pageSize: 24 });
  assert.equal(response.status, 200);
  assert.ok(response.body.products.length > 0);
  for (const product of response.body.products) {
    assert.equal(product.marketplaces.length, 1);
    assert.equal(product.marketplaces[0].key, 'best-buy');
    assert.equal(product.marketplaces[0].label, 'Best Buy');
    assert.equal(product.reviewCount, product.marketplaces[0].reviewCount);
  }
  const amazonResponse = await search({ marketplace: 'amazon', pageSize: 24 });
  assert.equal(amazonResponse.status, 200);
  for (const product of amazonResponse.body.products) {
    assert.ok(product.marketplaces.every((marketplace) => marketplace.key === 'amazon'));
  }
});

test('category, sentiment, rating, and combined filters work and reset', async () => {
  const categoryResponse = await search({ category: 'Appliances', pageSize: 24 });
  assert.equal(categoryResponse.status, 200);
  assert.ok(categoryResponse.body.products.length > 0);
  assert.ok(categoryResponse.body.products.every((product) => product.category === 'Appliances'));

  const sentimentResponse = await search({ sentiment: 'NEGATIVE', pageSize: 24 });
  assert.equal(sentimentResponse.status, 200);
  assert.ok(sentimentResponse.body.products.length > 0);
  for (const product of sentimentResponse.body.products) {
    assert.ok(product.sentiment.negative.count > 0);
    assert.equal(product.sentiment.negative.count, product.reviewCount);
    assert.equal(product.sentiment.negative.percent, 100);
    assert.equal(product.sentiment.positive.percent, 0);
  }

  const ratingResponse = await search({ minRating: 5, pageSize: 24 });
  assert.equal(ratingResponse.status, 200);
  assert.ok(ratingResponse.body.products.length > 0);
  for (const product of ratingResponse.body.products) {
    assert.equal(product.avgRating, 5);
    assert.equal(product.ratedCount, product.reviewCount);
  }

  const combined = await search({
    marketplace: 'amazon',
    category: 'Electronics',
    sentiment: 'POSITIVE',
    minRating: 5,
    pageSize: 24,
  });
  assert.equal(combined.status, 200);
  assert.ok(combined.body.products.length > 0);
  for (const product of combined.body.products) {
    assert.equal(product.category, 'Electronics');
    assert.equal(product.avgRating, 5);
    assert.ok(product.sentiment.positive.count > 0);
    assert.ok(product.marketplaces.every((marketplace) => marketplace.key === 'amazon'));
  }
  assert.equal(combined.body.filters.marketplace.key, 'amazon');
  assert.equal(combined.body.filters.sentiment.value, 'POSITIVE');
  assert.equal(combined.body.filters.minRating, 5);

  const reset = await search({ pageSize: 24 });
  assert.ok(reset.body.resultCount > combined.body.resultCount);
});

test('server-side pagination is stable and preserves active filters', async () => {
  const first = await search({ q: 'TV', sentiment: 'POSITIVE', pageSize: 12, page: 1 });
  const second = await search({ q: 'TV', sentiment: 'POSITIVE', pageSize: 12, page: 2 });
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(first.body.resultCount, second.body.resultCount);
  assert.equal(first.body.pagination.totalItems, second.body.pagination.totalItems);
  assert.ok(first.body.products.length > 0);
  assert.ok(second.body.products.length > 0);
  const firstIds = new Set(first.body.products.map((product) => product.publicId));
  for (const product of second.body.products) {
    assert.ok(!firstIds.has(product.publicId), 'pages should not repeat products');
    assert.ok(product.sentiment.positive.count > 0);
    assert.equal(product.sentiment.positive.count, product.reviewCount);
  }
});

test('duplicate catalog listings with the same name are grouped into one card', async () => {
  const response = await search({ q: 'Duplicate Name', pageSize: 24 });
  assert.equal(response.status, 200);
  assert.equal(response.body.products.length, 1);
  assert.equal(response.body.products[0].listingCount, 2);
  assert.equal(response.body.products[0].reviewCount, 25);
});

test('product analysis presents correct denominators, marketplace results, and comparison samples', async () => {
  const product = await findProduct('Samsung 55');
  const response = await request(app).get(`/api/products/${product.publicId}`);
  assert.equal(response.status, 200);
  const analysis = response.body.analysis;
  assert.equal(analysis.matchingReviewCount, 85);
  assert.equal(analysis.sentiment.positive.count, 49);
  assert.equal(analysis.sentiment.neutral.count, 24);
  assert.equal(analysis.sentiment.negative.count, 12);
  assert.equal(analysis.sentiment.positive.count + analysis.sentiment.neutral.count + analysis.sentiment.negative.count, 85);
  assert.equal(analysis.marketplaceResults.length, 3);
  const target = analysis.marketplaceResults.find((marketplace) => marketplace.key === 'target');
  assert.equal(target.reviewCount, 10);
  assert.equal(analysis.comparison.available, true);
  assert.equal(analysis.comparison.qualifyingMarketplaceCount, 2);
  assert.equal(analysis.comparison.pairwise.length, 1);
  assert.equal(analysis.comparison.pairwise[0].pValue !== null, true);
  assert.equal(analysis.comparison.pairwise[0].marketplaceA.sampleSize >= 30, true);
  assert.equal(analysis.comparison.pairwise[0].marketplaceB.sampleSize >= 30, true);
  const targetComparison = analysis.comparison.marketplaces.find((marketplace) => marketplace.key === 'target');
  assert.equal(targetComparison.qualifies, false);
  assert.equal(analysis.comparison.leader, undefined);
});

test('filtered analysis is scoped and keeps valid zero percentages', async () => {
  const product = await findProduct('Samsung 55');
  const response = await request(app)
    .get(`/api/products/${product.publicId}`)
    .query({ sentiment: 'NEGATIVE' });
  assert.equal(response.status, 200);
  const analysis = response.body.analysis;
  assert.equal(analysis.matchingReviewCount, 12);
  assert.equal(analysis.sentiment.negative.count, 12);
  assert.equal(analysis.sentiment.negative.percent, 100);
  assert.equal(analysis.sentiment.positive.count, 0);
  assert.equal(analysis.sentiment.positive.percent, 0);
  assert.ok(analysis.marketplaceResults.every((marketplace) => marketplace.negativeCount === marketplace.reviewCount));
  assert.ok(analysis.notes.some((note) => note.includes('scoped to the active filters')));
});

test('insufficient sample sizes leave comparison statistics unavailable with a plain-language reason', async () => {
  const product = await findProduct('Dyson');
  const response = await request(app).get(`/api/products/${product.publicId}`);
  assert.equal(response.status, 200);
  const comparison = response.body.analysis.comparison;
  assert.equal(comparison.available, false);
  assert.equal(comparison.qualifyingMarketplaceCount, 0);
  assert.equal(comparison.pairwise.length, 0);
  assert.ok(comparison.reason.includes('At least 30 reviews'));
  assert.equal(comparison.marketplaces.length, 2);
  assert.ok(comparison.marketplaces.every((marketplace) => marketplace.reviewCount === 5));
});

test('a valid p-value of zero is preserved rather than treated as missing', async () => {
  const product = await findProduct('LG 42');
  const response = await request(app).get(`/api/products/${product.publicId}`);
  assert.equal(response.status, 200);
  const pair = response.body.analysis.comparison.pairwise[0];
  assert.equal(pair.pValue, 0);
  assert.notEqual(pair.ciLowPp, null);
  assert.notEqual(pair.ciHighPp, null);
  assert.equal(pair.significant, true);
  assert.equal(pair.higher, 'amazon');
});

test('missing ratings are explicit and excluded from rating averages', async () => {
  const product = await findProduct('Vitamin C Serum');
  const response = await request(app).get(`/api/products/${product.publicId}`);
  assert.equal(response.status, 200);
  const analysis = response.body.analysis;
  assert.equal(analysis.matchingReviewCount, 8);
  assert.equal(analysis.ratedCount, 0);
  assert.equal(analysis.avgRating, null);
  assert.equal(analysis.missingRatingCount, 8);
  assert.ok(analysis.ratingDistribution.every((item) => item.percent === null));
  assert.ok(analysis.notes.some((note) => note.includes('have no rating')));
  const reviews = await request(app).get(`/api/products/${product.publicId}/reviews`);
  assert.equal(reviews.status, 200);
  assert.ok(reviews.body.reviews.length > 0);
  assert.ok(reviews.body.reviews.every((review) => review.rating === null));
});

test('review scoping, filtering, pagination, and public fields are correct', async () => {
  const product = await findProduct('Samsung 55');
  const first = await request(app)
    .get(`/api/products/${product.publicId}/reviews`)
    .query({ pageSize: 10, page: 1 });
  const second = await request(app)
    .get(`/api/products/${product.publicId}/reviews`)
    .query({ pageSize: 10, page: 2 });
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(first.body.pagination.totalItems, 85);
  assert.equal(first.body.reviews.length, 10);
  assert.equal(second.body.reviews.length, 10);
  const firstTexts = new Set(first.body.reviews.map((review) => review.text));
  for (const review of second.body.reviews) {
    assert.ok(!firstTexts.has(review.text));
    assert.ok(review.text.includes('product 1'));
    assert.ok(['Amazon', 'Best Buy', 'Target'].includes(review.marketplace.label));
    assert.ok(!('id' in review));
    assert.ok(!('external_id' in review));
    assert.ok(!('model_name' in review));
  }
  const filtered = await request(app)
    .get(`/api/products/${product.publicId}/reviews`)
    .query({ sentiment: 'NEGATIVE', marketplace: 'target', pageSize: 10 });
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.pagination.totalItems, 2);
  assert.ok(filtered.body.reviews.every((review) => review.sentiment === 'NEGATIVE'));
  assert.ok(filtered.body.reviews.every((review) => review.marketplace.label === 'Target'));
});

test('autocomplete returns scoped suggestions and handles prefixes', async () => {
  const tv = await request(app).get('/api/suggest').query({ q: 'TV' });
  assert.equal(tv.status, 200);
  assert.ok(tv.body.suggestions.length > 0);
  assert.ok(!tv.body.suggestions.some((suggestion) => suggestion.name.includes('TV Wall Mount')));
  const prefix = await request(app).get('/api/suggest').query({ q: 'TV rem' });
  assert.equal(prefix.status, 200);
  assert.ok(prefix.body.suggestions.some((suggestion) => suggestion.name.includes('Remote')));
  const empty = await request(app).get('/api/suggest').query({ q: '' });
  assert.deepEqual(empty.body.suggestions, []);
});

test('invalid API inputs return predictable validation errors', async () => {
  const cases = [
    [{ marketplace: 'not-real' }, 'invalid_marketplace'],
    [{ sentiment: 'SIDEWAYS' }, 'invalid_sentiment'],
    [{ minRating: '6' }, 'invalid_min_rating'],
    [{ pageSize: '13' }, 'invalid_page_size'],
    [{ sort: 'sideways' }, 'invalid_sort'],
    [{ q: 'x'.repeat(121) }, 'query_too_long'],
  ];
  for (const [query, code] of cases) {
    const response = await search(query);
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, code);
    assert.equal(typeof response.body.error.message, 'string');
  }
  const missing = await request(app).get('/api/products/prd_aaaaaaaaaaaaaaaa');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error.code, 'product_not_found');
  const malformed = await request(app).get('/api/products/not-a-product');
  assert.equal(malformed.status, 404);
});

test('reading through the API does not modify the source database', async () => {
  const beforeStat = fs.statSync(fixture.sourcePath);
  await search({ q: 'TV' });
  await request(app).get('/api/meta');
  const afterStat = fs.statSync(fixture.sourcePath);
  assert.equal(afterStat.size, beforeStat.size);
  assert.equal(afterStat.mtimeMs, beforeStat.mtimeMs);
});
