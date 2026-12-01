import {
  average,
  buildFtsQuery,
  formatCategory,
  parseSearchQuery,
  percent,
} from './text.js';
import { compareMarketplaces } from './stats.js';

const SENTIMENT_LABELS = {
  POSITIVE: 'Positive',
  NEUTRAL: 'Neutral',
  NEGATIVE: 'Negative',
};

function hasReviewFilters(filters) {
  return Boolean(filters.marketplace || filters.sentiment || filters.minRating);
}

function addGridFilters(clauses, params, filters, alias = 'g') {
  if (filters.marketplace) {
    clauses.push(`${alias}.marketplace_key = ?`);
    params.push(filters.marketplace);
  }
  if (filters.sentiment) {
    clauses.push(`${alias}.sentiment = ?`);
    params.push(filters.sentiment);
  }
  if (filters.minRating) {
    clauses.push(`${alias}.rating_bucket >= ?`);
    clauses.push(`${alias}.rating_bucket > 0`);
    params.push(filters.minRating);
  }
}

function statsColumns(alias) {
  return `
    ${alias}.review_count AS s_review_count,
    ${alias}.rated_count AS s_rated_count,
    ${alias}.rating_sum AS s_rating_sum,
    ${alias}.positive_count AS s_positive_count,
    ${alias}.neutral_count AS s_neutral_count,
    ${alias}.negative_count AS s_negative_count
  `;
}

function primarySearchConditions(parsed, params, { skipLastWord = false } = {}) {
  if (parsed.explicitAccessory) return [];
  const conditions = [];
  const seen = new Set();
  for (const phrase of parsed.phrases) {
    if (seen.has(phrase.text)) continue;
    seen.add(phrase.text);
    conditions.push(`instr(' ' || p.primary_search_name || ' ', ' ' || ? || ' ') > 0`);
    params.push(phrase.text);
  }
  const words = skipLastWord ? parsed.words.slice(0, -1) : parsed.words;
  for (const word of words) {
    if (seen.has(word)) continue;
    seen.add(word);
    conditions.push(`instr(' ' || p.primary_search_name || ' ', ' ' || ? || ' ') > 0`);
    params.push(word);
  }
  return conditions;
}

function buildBase(parsed, filters, { searchMode, suggestionMode = false } = {}) {
  const params = [];
  const cte = [];
  const reviewFilters = hasReviewFilters(filters);
  if (reviewFilters) {
    const gridClauses = [];
    const gridParams = [];
    addGridFilters(gridClauses, gridParams, filters, 'g');
    cte.push(`fs AS (
      SELECT
        g.group_id,
        SUM(g.review_count) AS review_count,
        SUM(CASE WHEN g.rating_bucket > 0 THEN g.review_count ELSE 0 END) AS rated_count,
        SUM(g.rating_sum) AS rating_sum,
        SUM(CASE WHEN g.sentiment = 'POSITIVE' THEN g.review_count ELSE 0 END) AS positive_count,
        SUM(CASE WHEN g.sentiment = 'NEUTRAL' THEN g.review_count ELSE 0 END) AS neutral_count,
        SUM(CASE WHEN g.sentiment = 'NEGATIVE' THEN g.review_count ELSE 0 END) AS negative_count
      FROM product_grid g
      WHERE ${gridClauses.join(' AND ')}
      GROUP BY g.group_id
    )`);
    params.push(...gridParams);
  }

  const where = [];
  let from = 'products p';
  if (searchMode) {
    from = 'product_fts JOIN products p ON p.group_id = product_fts.rowid';
    where.push('product_fts MATCH ?');
    params.push(buildFtsQuery(parsed, { prefixLast: suggestionMode }));
  }
  if (reviewFilters) from += ' JOIN fs ON fs.group_id = p.group_id';
  where.push('p.review_count > 0');
  if (reviewFilters) where.push('fs.review_count > 0');
  if (filters.category) {
    where.push('p.category = ?');
    params.push(filters.category);
  }
  if (searchMode) {
    where.push(...primarySearchConditions(parsed, params, { skipLastWord: suggestionMode }));
    if (parsed.genericMainProduct && !filters.includeAccessories) {
      where.push('p.is_accessory = 0');
    }
  }

  return {
    cteSql: cte.length ? `WITH ${cte.join(', ')} ` : '',
    fromSql: from,
    whereSql: where.length ? ` WHERE ${where.join(' AND ')}` : '',
    params,
    reviewFilters,
    searchMode,
  };
}

function relevanceOrder(parsed, filters, params) {
  const exact = parsed.normalizedQuery;
  const meaningful = parsed.meaningfulQuery;
  const conditions = [];
  conditions.push('CASE WHEN p.search_name = ? OR p.search_name = ? THEN 0 ELSE 1 END ASC');
  params.push(exact, meaningful);

  const tvQuery = parsed.allTokens.some((token) => token === 'tv' || token === 'television' || token === 'televisions');
  if (tvQuery && parsed.genericMainProduct) {
    conditions.push(`CASE
      WHEN p.search_name LIKE '%television%'
        OR p.search_name LIKE '%smart tv%'
        OR p.search_name LIKE '%led tv%'
        OR p.search_name LIKE '%oled%'
        OR p.search_name LIKE '%hdtv%'
        OR p.search_name GLOB '*[0-9][0-9] inch*'
        OR p.search_name GLOB '*[0-9][0-9] class*'
        OR p.search_name LIKE '%flat screen%'
        OR p.search_name LIKE '%4k uhd%'
      THEN 0
      WHEN p.is_streaming_device = 1 THEN 1
      ELSE 2
    END ASC`);
  }

  if (parsed.explicitAccessory) {
    conditions.push(`CASE
      WHEN p.search_name LIKE 'remote%'
        OR p.search_name LIKE '% remote control%'
        OR p.search_name LIKE '% universal remote%'
        OR p.search_name LIKE '% replacement remote%'
        OR p.search_name LIKE '% voice remote%'
      THEN 0
      WHEN p.is_accessory = 1 AND p.search_name LIKE '%remote%' THEN 1
      WHEN p.search_name LIKE '%remote%' THEN 2
      WHEN p.is_streaming_device = 1 THEN 4
      ELSE 3
    END ASC`);
  }

  conditions.push(`CASE
    WHEN p.search_name LIKE ? THEN 0
    WHEN instr(' ' || p.search_name || ' ', ?) > 0 THEN 1
    ELSE 2
  END ASC`);
  params.push(`${meaningful} %`, ` ${meaningful} `);

  conditions.push('s_review_count DESC');
  conditions.push('bm25(product_fts) ASC');
  conditions.push('p.name COLLATE NOCASE ASC');
  conditions.push('p.group_id ASC');
  return { sql: conditions.join(', '), params };
}

function orderClause(sort, parsed, filters, params) {
  if (sort === 'relevance' && !parsed.isEmpty) {
    return relevanceOrder(parsed, filters, params);
  }
  if (sort === 'rating') {
    return {
      sql: '(CASE WHEN s_rated_count > 0 THEN s_rating_sum / s_rated_count ELSE NULL END) DESC NULLS LAST, s_review_count DESC, p.name COLLATE NOCASE ASC, p.group_id ASC',
      params,
    };
  }
  if (sort === 'name') {
    return {
      sql: 'p.name COLLATE NOCASE ASC, p.group_id ASC',
      params,
    };
  }
  return {
    sql: 's_review_count DESC, p.name COLLATE NOCASE ASC, p.group_id ASC',
    params,
  };
}

function marketplaceCoverage(cache, groupIds, filters, marketplaceByKey) {
  if (groupIds.length === 0) return new Map();
  const placeholders = groupIds.map(() => '?').join(', ');
  const params = [...groupIds];
  let sql;
  if (hasReviewFilters(filters)) {
    const clauses = [`g.group_id IN (${placeholders})`];
    addGridFilters(clauses, params, filters, 'g');
    sql = `
      SELECT g.group_id, g.marketplace_key,
        SUM(g.review_count) AS review_count,
        SUM(CASE WHEN g.rating_bucket > 0 THEN g.review_count ELSE 0 END) AS rated_count,
        SUM(g.rating_sum) AS rating_sum
      FROM product_grid g
      WHERE ${clauses.join(' AND ')}
      GROUP BY g.group_id, g.marketplace_key
      ORDER BY review_count DESC
    `;
  } else {
    sql = `
      SELECT group_id, marketplace_key, review_count, rated_count, rating_sum
      FROM product_marketplaces
      WHERE group_id IN (${placeholders})
      ORDER BY review_count DESC
    `;
  }
  const rows = cache.prepare(sql).all(...params);
  const map = new Map();
  for (const row of rows) {
    const list = map.get(row.group_id) || [];
    const key = row.marketplace_key;
    if (!list.some((item) => item.key === key)) {
      list.push({
        key,
        label: marketplaceByKey.get(key)?.label || 'Other marketplace',
        reviewCount: Number(row.review_count),
        avgRating: average(Number(row.rating_sum), Number(row.rated_count)),
      });
    }
    map.set(row.group_id, list);
  }
  for (const list of map.values()) {
    list.sort((a, b) => b.reviewCount - a.reviewCount || a.label.localeCompare(b.label));
  }
  return map;
}

function buildProductCard(row, coverage) {
  const reviewCount = Number(row.s_review_count || 0);
  const ratedCount = Number(row.s_rated_count || 0);
  const ratingSum = Number(row.s_rating_sum || 0);
  const positive = Number(row.s_positive_count || 0);
  const neutral = Number(row.s_neutral_count || 0);
  const negative = Number(row.s_negative_count || 0);
  const marketplaces = coverage || [];
  return {
    publicId: row.public_id,
    name: row.name,
    category: row.category,
    categoryLabel: formatCategory(row.category),
    listingCount: Number(row.listing_count),
    reviewCount,
    overallReviewCount: Number(row.overall_review_count),
    avgRating: average(ratingSum, ratedCount),
    ratedCount,
    missingRatingCount: Math.max(0, reviewCount - ratedCount),
    sentiment: {
      positive: { count: positive, percent: percent(positive, reviewCount) },
      neutral: { count: neutral, percent: percent(neutral, reviewCount) },
      negative: { count: negative, percent: percent(negative, reviewCount) },
    },
    marketplaces,
    marketplaceCount: marketplaces.length,
  };
}

function filterEcho(filters, marketplaceByKey, categoryLabels) {
  return {
    marketplace: filters.marketplace
      ? { key: filters.marketplace, label: marketplaceByKey.get(filters.marketplace)?.label || 'Other marketplace' }
      : null,
    category: filters.category
      ? { value: filters.category, label: categoryLabels.get(filters.category) || formatCategory(filters.category) }
      : null,
    sentiment: filters.sentiment
      ? { value: filters.sentiment, label: SENTIMENT_LABELS[filters.sentiment] }
      : null,
    minRating: filters.minRating ?? null,
    includeAccessories: Boolean(filters.includeAccessories),
  };
}

function parseMarketplaceRow(row, marketplaceByKey) {
  return {
    key: row.marketplace_key,
    label: marketplaceByKey.get(row.marketplace_key)?.label || 'Other marketplace',
    reviewCount: Number(row.review_count || 0),
    positiveCount: Number(row.positive_count || 0),
    neutralCount: Number(row.neutral_count || 0),
    negativeCount: Number(row.negative_count || 0),
    ratedCount: Number(row.rated_count || 0),
    avgRating: average(Number(row.rating_sum || 0), Number(row.rated_count || 0)),
    positivePercent: percent(Number(row.positive_count || 0), Number(row.review_count || 0)),
    neutralPercent: percent(Number(row.neutral_count || 0), Number(row.review_count || 0)),
    negativePercent: percent(Number(row.negative_count || 0), Number(row.review_count || 0)),
  };
}

export function createRepository({ source, cache }) {
  const meta = Object.fromEntries(
    cache.prepare('SELECT key, value FROM meta').all().map((row) => [row.key, row.value]),
  );
  const marketplaceRows = cache
    .prepare('SELECT key, label, review_count, sort_order FROM marketplaces ORDER BY sort_order, label')
    .all();
  const marketplaceByKey = new Map(marketplaceRows.map((row) => [row.key, row]));
  const categoryRows = cache
    .prepare('SELECT value, label, product_count, review_count FROM categories ORDER BY review_count DESC, label')
    .all();
  const categoryLabels = new Map(categoryRows.map((row) => [row.value, row.label]));

  function getMetaResponse(sourceDetails) {
    return {
      app: { name: 'Sentiment Explorer', version: '1.0.0' },
      data: {
        totalReviews: Number(meta.source_review_count || 0),
        mappedReviews: Number(meta.mapped_reviews || 0),
        unmappedReviews: Number(meta.unmapped_reviews || 0),
        totalProducts: Number(meta.products_with_reviews || 0),
        productGroups: Number(meta.product_groups || 0),
        marketplaces: marketplaceRows.map((row) => ({
          key: row.key,
          label: row.label,
          reviewCount: Number(row.review_count),
        })),
        categories: categoryRows.map((row) => ({
          value: row.value,
          label: row.label,
          productCount: Number(row.product_count),
          reviewCount: Number(row.review_count),
        })),
        sentiments: Object.entries(SENTIMENT_LABELS).map(([value, label]) => ({ value, label })),
        ratingOptions: [1, 2, 3, 4, 5],
        comparisonThreshold: 30,
        dataNotes: sourceDetails?.isDemo
          ? [
            'This bundled demo contains synthetic review records and fictional review text. They are not real customer reviews and must not be treated as real product feedback.',
            'Product names and marketplace labels are included to demonstrate search, filters, product analysis, and cross-marketplace comparison.',
            'Sentiment labels are synthetic. Rating averages and percentages use only reviews that contain the relevant value.',
            'Cross-marketplace comparisons require at least 30 reviews per marketplace and describe this synthetic sample only.',
          ]
          : [
            'Amazon reviews come from a historical research corpus covering 1998–2023. Best Buy, eBay, Target, and Walmart reviews come from a separate smart-home study.',
            'Marketplace labels group dataset versions and partitions under the marketplace name. Only marketplaces with review data are shown.',
            'Sentiment labels were precomputed. Rating averages and percentages use only reviews that contain the relevant value.',
            'Some reviews do not include a rating. They still count as reviews but are excluded from rating averages.',
            `${Number(meta.unmapped_reviews || 0).toLocaleString()} reviews are not linked to a catalog product and are excluded from product-level views.`,
            'Cross-marketplace comparisons require at least 30 reviews per marketplace and describe this sample only.',
          ],
      },
      source: sourceDetails,
      cache: {
        builtAt: meta.built_at,
        buildMs: Number(meta.build_ms || 0),
        productGroups: Number(meta.product_groups || 0),
        productsWithReviews: Number(meta.products_with_reviews || 0),
        reviewRows: Number(meta.mapped_reviews || 0),
        schemaVersion: meta.schema_version,
      },
    };
  }

  function getSuggestions({ q, marketplace, category, limit }) {
    const parsed = parseSearchQuery(q);
    if (parsed.isEmpty) return { suggestions: [] };
    const filters = {
      marketplace: marketplace || null,
      category: category || null,
      sentiment: null,
      minRating: null,
      includeAccessories: false,
    };
    const base = buildBase(parsed, filters, { searchMode: true, suggestionMode: true });
    const params = [...base.params];
    const sql = `
      ${base.cteSql}
      SELECT p.public_id, p.name, p.category, p.review_count
      FROM ${base.fromSql}
      ${base.whereSql}
      ORDER BY CASE WHEN p.search_name LIKE ? THEN 0 ELSE 1 END,
        bm25(product_fts) ASC,
        p.review_count DESC,
        p.name COLLATE NOCASE ASC
      LIMIT ?
    `;
    params.push(`${parsed.meaningfulQuery}%`, limit);
    const rows = cache.prepare(sql).all(...params);
    return {
      suggestions: rows.map((row) => ({
        publicId: row.public_id,
        name: row.name,
        category: row.category,
        categoryLabel: formatCategory(row.category),
        reviewCount: Number(row.review_count),
      })),
    };
  }

  function searchProducts({ q, filters, page, pageSize, sort }) {
    const parsed = parseSearchQuery(q);
    const searchMode = !parsed.isEmpty;
    const effectiveSort = sort === 'relevance' && !searchMode ? 'reviews' : sort;
    const base = buildBase(parsed, filters, { searchMode });
    const countSql = `${base.cteSql}SELECT COUNT(*) AS c FROM ${base.fromSql}${base.whereSql}`;
    const totalItems = Number(cache.prepare(countSql).get(...base.params).c || 0);
    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize);
    const offset = (page - 1) * pageSize;

    const order = orderClause(effectiveSort, parsed, filters, []);
    const selectParams = [...base.params, ...order.params, pageSize, offset];
    const stats = base.reviewFilters ? statsColumns('fs') : statsColumns('p');
    const sql = `
      ${base.cteSql}
      SELECT
        p.group_id, p.public_id, p.name, p.category, p.listing_count,
        p.review_count AS overall_review_count,
        p.avg_rating AS overall_avg_rating,
        p.marketplace_count,
        ${stats}
      FROM ${base.fromSql}
      ${base.whereSql}
      ORDER BY ${order.sql}
      LIMIT ? OFFSET ?
    `;
    const rows = totalItems > 0 && offset < totalItems
      ? cache.prepare(sql).all(...selectParams)
      : [];
    const coverage = marketplaceCoverage(
      cache,
      rows.map((row) => row.group_id),
      filters,
      marketplaceByKey,
    );
    const products = rows.map((row) => buildProductCard(row, coverage.get(row.group_id)));

    const notes = [];
    if (searchMode && parsed.genericMainProduct && !filters.includeAccessories) {
      notes.push('Accessories are hidden for this broad product search. Choose “Include accessories” to see them.');
    }
    if (!searchMode && parsed.raw) {
      notes.push('Common words were ignored, so the catalog is shown instead.');
    }
    if (totalItems === 0) {
      notes.push('No products match this search and filter combination.');
    }

    return {
      query: {
        raw: parsed.raw,
        mode: searchMode ? 'search' : 'browse',
        tokens: parsed.allTokens,
        phrases: parsed.phrases.map((phrase) => phrase.text),
        genericMainProduct: parsed.genericMainProduct,
        explicitAccessory: parsed.explicitAccessory,
        accessoriesSuppressed: searchMode && parsed.genericMainProduct && !filters.includeAccessories,
        includeAccessories: Boolean(filters.includeAccessories),
      },
      filters: filterEcho(filters, marketplaceByKey, categoryLabels),
      sort: effectiveSort,
      products,
      resultCount: totalItems,
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages,
        hasNext: page < totalPages,
        hasPrevious: page > 1,
      },
      notes,
    };
  }

  function getProductRow(publicId) {
    return cache.prepare('SELECT * FROM products WHERE public_id = ? AND review_count > 0').get(publicId) || null;
  }

  function getProductIds(groupId) {
    return cache
      .prepare('SELECT product_id FROM product_listing_map WHERE group_id = ? ORDER BY product_id')
      .all(groupId)
      .map((row) => Number(row.product_id));
  }

  function filteredStats(groupId, filters) {
    const clauses = ['g.group_id = ?'];
    const params = [groupId];
    addGridFilters(clauses, params, filters, 'g');
    const row = cache.prepare(`
      SELECT
        COALESCE(SUM(g.review_count), 0) AS review_count,
        COALESCE(SUM(CASE WHEN g.rating_bucket > 0 THEN g.review_count ELSE 0 END), 0) AS rated_count,
        COALESCE(SUM(g.rating_sum), 0) AS rating_sum,
        COALESCE(SUM(CASE WHEN g.sentiment = 'POSITIVE' THEN g.review_count ELSE 0 END), 0) AS positive_count,
        COALESCE(SUM(CASE WHEN g.sentiment = 'NEUTRAL' THEN g.review_count ELSE 0 END), 0) AS neutral_count,
        COALESCE(SUM(CASE WHEN g.sentiment = 'NEGATIVE' THEN g.review_count ELSE 0 END), 0) AS negative_count
      FROM product_grid g
      WHERE ${clauses.join(' AND ')}
    `).get(...params);
    return {
      reviewCount: Number(row.review_count),
      ratedCount: Number(row.rated_count),
      ratingSum: Number(row.rating_sum),
      positive: Number(row.positive_count),
      neutral: Number(row.neutral_count),
      negative: Number(row.negative_count),
    };
  }

  function filteredRatingDistribution(groupId, filters) {
    const clauses = ['g.group_id = ?'];
    const params = [groupId];
    addGridFilters(clauses, params, filters, 'g');
    const rows = cache.prepare(`
      SELECT g.rating_bucket, SUM(g.review_count) AS review_count
      FROM product_grid g
      WHERE ${clauses.join(' AND ')}
      GROUP BY g.rating_bucket
    `).all(...params);
    const counts = new Map(rows.map((row) => [Number(row.rating_bucket), Number(row.review_count)]));
    const ratedCount = [1, 2, 3, 4, 5].reduce((sum, rating) => sum + (counts.get(rating) || 0), 0);
    return {
      ratedCount,
      missingRatingCount: counts.get(0) || 0,
      distribution: [5, 4, 3, 2, 1].map((rating) => {
        const count = counts.get(rating) || 0;
        return { rating, count, percent: percent(count, ratedCount) };
      }),
    };
  }

  function filteredMarketplaceResults(groupId, filters) {
    const clauses = ['g.group_id = ?'];
    const params = [groupId];
    addGridFilters(clauses, params, filters, 'g');
    const rows = cache.prepare(`
      SELECT g.marketplace_key,
        SUM(g.review_count) AS review_count,
        SUM(CASE WHEN g.rating_bucket > 0 THEN g.review_count ELSE 0 END) AS rated_count,
        SUM(g.rating_sum) AS rating_sum,
        SUM(CASE WHEN g.sentiment = 'POSITIVE' THEN g.review_count ELSE 0 END) AS positive_count,
        SUM(CASE WHEN g.sentiment = 'NEUTRAL' THEN g.review_count ELSE 0 END) AS neutral_count,
        SUM(CASE WHEN g.sentiment = 'NEGATIVE' THEN g.review_count ELSE 0 END) AS negative_count
      FROM product_grid g
      WHERE ${clauses.join(' AND ')}
      GROUP BY g.marketplace_key
      ORDER BY review_count DESC
    `).all(...params);
    return rows.map((row) => parseMarketplaceRow(row, marketplaceByKey));
  }

  function fetchReviewTexts(ids) {
    if (ids.length === 0) return new Map();
    const placeholders = ids.map(() => '?').join(', ');
    const rows = source.prepare(`
      SELECT id, rating, sentiment, headline, review_text, review_date, platform_id
      FROM reviews
      WHERE id IN (${placeholders})
    `).all(...ids);
    return new Map(rows.map((row) => [Number(row.id), row]));
  }

  function toReviewObject(indexRow, sourceRow) {
    return {
      rating: sourceRow?.rating === null || sourceRow?.rating === undefined ? null : Number(sourceRow.rating),
      sentiment: indexRow.sentiment,
      sentimentLabel: SENTIMENT_LABELS[indexRow.sentiment] || indexRow.sentiment,
      headline: sourceRow?.headline || null,
      text: sourceRow?.review_text ?? '',
      date: sourceRow?.review_date ?? indexRow.review_date ?? null,
      marketplace: {
        key: indexRow.marketplace_key,
        label: marketplaceByKey.get(indexRow.marketplace_key)?.label || 'Other marketplace',
      },
    };
  }

  function filteredExamples(groupId, filters) {
    const clauses = ['r.group_id = ?'];
    const params = [groupId];
    addGridFilters(clauses, params, filters, 'r');
    const candidates = cache.prepare(`
      SELECT r.review_id, r.marketplace_key, r.sentiment, r.rating_bucket, r.review_date, r.helpful_votes
      FROM review_index r
      WHERE ${clauses.join(' AND ')}
      ORDER BY r.review_date DESC, r.review_id DESC
      LIMIT 300
    `).all(...params);
    const bySentiment = new Map();
    for (const row of candidates) {
      const list = bySentiment.get(row.sentiment) || [];
      list.push(row);
      bySentiment.set(row.sentiment, list);
    }
    for (const list of bySentiment.values()) {
      list.sort((a, b) => Number(b.helpful_votes || 0) - Number(a.helpful_votes || 0)
        || String(b.review_date || '').localeCompare(String(a.review_date || '')));
    }
    const selected = [];
    for (const sentiment of ['POSITIVE', 'NEGATIVE', 'NEUTRAL']) {
      const list = bySentiment.get(sentiment);
      if (list?.length) selected.push(list[0]);
    }
    if (selected.length < 3) {
      const used = new Set(selected.map((row) => row.review_id));
      const remaining = candidates
        .filter((row) => !used.has(row.review_id))
        .sort((a, b) => Number(b.helpful_votes || 0) - Number(a.helpful_votes || 0)
          || String(b.review_date || '').localeCompare(String(a.review_date || '')));
      for (const row of remaining) {
        if (selected.length >= 3) break;
        selected.push(row);
        used.add(row.review_id);
      }
    }
    const sourceRows = fetchReviewTexts(selected.map((row) => Number(row.review_id)));
    return selected
      .map((row) => {
        const sourceRow = sourceRows.get(Number(row.review_id));
        return sourceRow ? toReviewObject(row, sourceRow) : null;
      })
      .filter(Boolean);
  }

  function getAnalysis(publicId, filters) {
    const product = getProductRow(publicId);
    if (!product) return null;
    const stats = filteredStats(product.group_id, filters);
    const rating = filteredRatingDistribution(product.group_id, filters);
    const marketplaceResults = filteredMarketplaceResults(product.group_id, filters);
    const examples = filteredExamples(product.group_id, filters);
    const comparisonRows = cache.prepare(`
      SELECT marketplace_key, review_count, positive_count, neutral_count, negative_count, rated_count, rating_sum
      FROM product_marketplaces
      WHERE group_id = ?
      ORDER BY review_count DESC
    `).all(product.group_id).map((row) => parseMarketplaceRow(row, marketplaceByKey));
    const comparison = {
      ...compareMarketplaces(comparisonRows),
      scope: 'all-reviews',
      scopeNote: 'Comparison uses all reviews for this product and is independent of the filters above.',
    };
    const overallMarketplaces = comparisonRows.map((row) => ({
      key: row.key,
      label: row.label,
      reviewCount: row.reviewCount,
      avgRating: row.avgRating,
    }));
    const matchingReviewCount = stats.reviewCount;
    const missingRatingCount = Math.max(0, matchingReviewCount - stats.ratedCount);
    const notes = [];
    if (hasReviewFilters(filters)) {
      notes.push('The review analysis and review list below are scoped to the active filters.');
    }
    if (matchingReviewCount === 0) {
      notes.push(`No reviews match the active filters. Clear filters to see all ${Number(product.review_count).toLocaleString()} reviews for this product.`);
    }
    if (missingRatingCount > 0) {
      notes.push(`${missingRatingCount.toLocaleString()} matching reviews have no rating and are excluded from rating averages.`);
    }

    return {
      product: {
        publicId: product.public_id,
        name: product.name,
        category: product.category,
        categoryLabel: formatCategory(product.category),
        listingCount: Number(product.listing_count),
        firstReviewDate: product.first_review_date,
        lastReviewDate: product.last_review_date,
        overall: {
          reviewCount: Number(product.review_count),
          avgRating: average(Number(product.rating_sum), Number(product.rated_count)),
          ratedCount: Number(product.rated_count),
          missingRatingCount: Math.max(0, Number(product.review_count) - Number(product.rated_count)),
          sentiment: {
            positive: { count: Number(product.positive_count), percent: percent(Number(product.positive_count), Number(product.review_count)) },
            neutral: { count: Number(product.neutral_count), percent: percent(Number(product.neutral_count), Number(product.review_count)) },
            negative: { count: Number(product.negative_count), percent: percent(Number(product.negative_count), Number(product.review_count)) },
          },
          marketplaceCount: Number(product.marketplace_count),
          marketplaces: overallMarketplaces,
        },
      },
      filters: filterEcho(filters, marketplaceByKey, categoryLabels),
      analysis: {
        hasMatchingReviews: matchingReviewCount > 0,
        matchingReviewCount,
        ratedCount: stats.ratedCount,
        missingRatingCount,
        avgRating: average(stats.ratingSum, stats.ratedCount),
        sentiment: {
          positive: { count: stats.positive, percent: percent(stats.positive, matchingReviewCount) },
          neutral: { count: stats.neutral, percent: percent(stats.neutral, matchingReviewCount) },
          negative: { count: stats.negative, percent: percent(stats.negative, matchingReviewCount) },
        },
        ratingDistribution: rating.distribution,
        marketplaceResults,
        examples,
        comparison,
        notes,
      },
    };
  }

  function getReviews(publicId, filters, page, pageSize) {
    const product = getProductRow(publicId);
    if (!product) return null;
    const clauses = ['r.group_id = ?'];
    const params = [product.group_id];
    addGridFilters(clauses, params, filters, 'r');
    const whereSql = clauses.join(' AND ');
    const totalItems = Number(cache.prepare(`
      SELECT COUNT(*) AS c FROM review_index r WHERE ${whereSql}
    `).get(...params).c || 0);
    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize);
    const offset = (page - 1) * pageSize;
    const indexRows = totalItems > 0 && offset < totalItems
      ? cache.prepare(`
        SELECT r.review_id, r.marketplace_key, r.sentiment, r.rating_bucket, r.review_date, r.helpful_votes
        FROM review_index r
        WHERE ${whereSql}
        ORDER BY r.review_date DESC, r.review_id DESC
        LIMIT ? OFFSET ?
      `).all(...params, pageSize, offset)
      : [];
    const sourceRows = fetchReviewTexts(indexRows.map((row) => Number(row.review_id)));
    const reviews = indexRows
      .map((row) => {
        const sourceRow = sourceRows.get(Number(row.review_id));
        return sourceRow ? toReviewObject(row, sourceRow) : null;
      })
      .filter(Boolean);
    const missingRatings = reviews.filter((review) => review.rating === null).length;
    const notes = [];
    if (totalItems === 0) {
      notes.push('No reviews match the active filters.');
    } else if (missingRatings > 0) {
      notes.push('Some reviews on this page do not include a rating. Missing ratings are labeled explicitly.');
    }
    return {
      product: {
        publicId: product.public_id,
        name: product.name,
        category: product.category,
        categoryLabel: formatCategory(product.category),
      },
      filters: filterEcho(filters, marketplaceByKey, categoryLabels),
      reviews,
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages,
        hasNext: page < totalPages,
        hasPrevious: page > 1,
      },
      notes,
    };
  }

  return {
    meta,
    marketplaceByKey,
    categoryLabels,
    getMetaResponse,
    getSuggestions,
    searchProducts,
    getProductRow,
    getProductIds,
    getAnalysis,
    getReviews,
  };
}
