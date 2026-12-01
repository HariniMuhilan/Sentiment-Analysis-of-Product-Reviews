import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ensureDataDir, resolveConfig, sourceUri } from './config.js';
import {
  classifyProductName,
  formatCategory,
} from './text.js';

const SCHEMA_VERSION = '1';
const SENTIMENTS = ['POSITIVE', 'NEUTRAL', 'NEGATIVE'];
const SENTIMENT_INDEX = new Map(SENTIMENTS.map((value, index) => [value, index]));
const RATING_BUCKETS = 6;

const MARKETPLACE_ORDER = {
  amazon: 1,
  'best-buy': 2,
  ebay: 3,
  target: 4,
  walmart: 5,
  flipkart: 6,
  myntra: 7,
  meesho: 8,
  other: 99,
};

function marketplaceForPlatform(platform) {
  const code = String(platform.code || '').toLowerCase();
  const name = String(platform.name || '').toLowerCase();
  if (code.startsWith('amazon') || name.includes('amazon')) {
    return { key: 'amazon', label: 'Amazon' };
  }
  if (code.includes('bestbuy') || name.includes('best buy')) {
    return { key: 'best-buy', label: 'Best Buy' };
  }
  if (code.includes('ebay') || name.includes('ebay')) {
    return { key: 'ebay', label: 'eBay' };
  }
  if (code.includes('target') || name.includes('target')) {
    return { key: 'target', label: 'Target' };
  }
  if (code.includes('walmart') || name.includes('walmart')) {
    return { key: 'walmart', label: 'Walmart' };
  }
  if (code.includes('flipkart') || name.includes('flipkart')) {
    return { key: 'flipkart', label: 'Flipkart' };
  }
  if (code.includes('myntra') || name.includes('myntra')) {
    return { key: 'myntra', label: 'Myntra' };
  }
  if (code.includes('meesho') || name.includes('meesho')) {
    return { key: 'meesho', label: 'Meesho' };
  }
  return { key: 'other', label: 'Other marketplace' };
}

function publicIdFor(groupId, name, category) {
  const digest = crypto
    .createHash('sha256')
    .update(`sentiment-explorer|${groupId}|${name}|${category}`)
    .digest('base64url');
  return `prd_${digest.slice(0, 16)}`;
}

function ratingBucket(value) {
  if (value === null || value === undefined || value === '') return 0;
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(1, Math.min(5, Math.round(number)));
}

function statFile(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const stat = fs.statSync(filePath);
  return { size: stat.size, mtimeMs: stat.mtimeMs };
}

function createSchema(cache) {
  cache.exec(`
    CREATE TABLE meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE marketplaces (
      key TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      review_count INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 99
    );

    CREATE TABLE platforms (
      platform_id INTEGER PRIMARY KEY,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      marketplace_key TEXT NOT NULL,
      review_count INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE categories (
      value TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      product_count INTEGER NOT NULL,
      review_count INTEGER NOT NULL
    );

    CREATE TABLE products (
      group_id INTEGER PRIMARY KEY,
      public_id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      search_name TEXT NOT NULL,
      primary_name TEXT NOT NULL,
      primary_search_name TEXT NOT NULL,
      listing_count INTEGER NOT NULL,
      is_accessory INTEGER NOT NULL DEFAULT 0,
      is_streaming_device INTEGER NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      rated_count INTEGER NOT NULL DEFAULT 0,
      rating_sum REAL NOT NULL DEFAULT 0,
      avg_rating REAL,
      positive_count INTEGER NOT NULL DEFAULT 0,
      neutral_count INTEGER NOT NULL DEFAULT 0,
      negative_count INTEGER NOT NULL DEFAULT 0,
      marketplace_count INTEGER NOT NULL DEFAULT 0,
      first_review_date TEXT,
      last_review_date TEXT
    );

    CREATE TABLE product_listing_map (
      product_id INTEGER PRIMARY KEY,
      group_id INTEGER NOT NULL
    );

    CREATE TABLE product_grid (
      group_id INTEGER NOT NULL,
      marketplace_key TEXT NOT NULL,
      sentiment TEXT NOT NULL,
      rating_bucket INTEGER NOT NULL,
      review_count INTEGER NOT NULL,
      rating_sum REAL NOT NULL,
      PRIMARY KEY (group_id, marketplace_key, sentiment, rating_bucket)
    ) WITHOUT ROWID;

    CREATE TABLE product_marketplaces (
      group_id INTEGER NOT NULL,
      marketplace_key TEXT NOT NULL,
      review_count INTEGER NOT NULL,
      rated_count INTEGER NOT NULL,
      rating_sum REAL NOT NULL,
      avg_rating REAL,
      positive_count INTEGER NOT NULL,
      neutral_count INTEGER NOT NULL,
      negative_count INTEGER NOT NULL,
      PRIMARY KEY (group_id, marketplace_key)
    ) WITHOUT ROWID;

    CREATE TABLE review_index (
      review_id INTEGER PRIMARY KEY,
      group_id INTEGER NOT NULL,
      marketplace_key TEXT NOT NULL,
      sentiment TEXT NOT NULL,
      rating_bucket INTEGER NOT NULL,
      review_date TEXT,
      helpful_votes INTEGER,
      platform_id INTEGER NOT NULL
    );
  `);
}

function createIndexes(cache) {
  cache.exec(`
    CREATE INDEX idx_products_category ON products(category);
    CREATE INDEX idx_products_review_count ON products(review_count DESC);
    CREATE INDEX idx_products_search_name ON products(search_name);
    CREATE INDEX idx_products_primary_search ON products(primary_search_name);
    CREATE INDEX idx_pm_marketplace ON product_marketplaces(marketplace_key, review_count DESC);
    CREATE INDEX idx_grid_group ON product_grid(group_id);
    CREATE INDEX idx_grid_filter ON product_grid(marketplace_key, sentiment, rating_bucket, group_id);
    CREATE INDEX idx_listing_group ON product_listing_map(group_id);
    CREATE INDEX idx_review_group_date ON review_index(group_id, review_date DESC, review_id DESC);
    CREATE INDEX idx_review_group_sentiment_date ON review_index(group_id, sentiment, review_date DESC, review_id DESC);
    CREATE INDEX idx_review_group_marketplace_date ON review_index(group_id, marketplace_key, review_date DESC, review_id DESC);
    CREATE INDEX idx_review_group_rating_date ON review_index(group_id, rating_bucket, review_date DESC, review_id DESC);
    CREATE INDEX idx_review_group_helpful ON review_index(group_id, helpful_votes DESC, review_date DESC);
  `);
}

function createFts(cache) {
  cache.exec(`
    CREATE VIRTUAL TABLE product_fts USING fts5(
      name,
      content='products',
      content_rowid='group_id',
      tokenize='unicode61 remove_diacritics 2'
    );
    INSERT INTO product_fts(rowid, name)
      SELECT group_id, name FROM products WHERE review_count > 0;
  `);
}

export async function buildCatalog(options = {}) {
  const config = resolveConfig(options);
  ensureDataDir(config);
  const log = options.log || (() => {});
  const started = Date.now();
  const tempPath = `${config.cachePath}.building`;
  fs.rmSync(tempPath, { force: true });

  if (!fs.existsSync(config.sourcePath)) {
    throw new Error(`Source database not found: ${config.sourcePath}`);
  }

  const sourceStat = statFile(config.sourcePath);
  const walStat = statFile(`${config.sourcePath}-wal`);
  const source = new DatabaseSync(sourceUri(config.sourcePath), { readOnly: true });
  source.exec('PRAGMA query_only = ON');

  const cache = new DatabaseSync(tempPath);
  cache.exec('PRAGMA journal_mode = OFF');
  cache.exec('PRAGMA synchronous = OFF');
  cache.exec('PRAGMA temp_store = MEMORY');
  cache.exec('PRAGMA cache_size = -200000');
  createSchema(cache);

  try {
    log('Reading platform records...');
    const platformRows = source
      .prepare('SELECT id, code, name FROM platforms ORDER BY id')
      .all();
    const platformCountRows = source
      .prepare('SELECT platform_id, COUNT(*) AS review_count FROM reviews GROUP BY platform_id')
      .all();
    const platformCounts = new Map(
      platformCountRows.map((row) => [Number(row.platform_id), Number(row.review_count)]),
    );

    const maxPlatformId = platformRows.reduce(
      (max, row) => Math.max(max, Number(row.id)),
      0,
    );
    const platformMarketplaceIndex = new Int32Array(maxPlatformId + 1).fill(-1);
    const platformMeta = platformRows.map((row) => {
      const marketplace = marketplaceForPlatform(row);
      return {
        id: Number(row.id),
        code: row.code,
        name: row.name,
        marketplaceKey: marketplace.key,
        marketplaceLabel: marketplace.label,
        reviewCount: platformCounts.get(Number(row.id)) || 0,
      };
    });

    const activeMarketplaceMap = new Map();
    for (const platform of platformMeta) {
      if (platform.reviewCount > 0 && !activeMarketplaceMap.has(platform.marketplaceKey)) {
        activeMarketplaceMap.set(platform.marketplaceKey, {
          key: platform.marketplaceKey,
          label: platform.marketplaceLabel,
          reviewCount: 0,
          sortOrder: MARKETPLACE_ORDER[platform.marketplaceKey] || 99,
        });
      }
      if (platform.reviewCount > 0) {
        activeMarketplaceMap.get(platform.marketplaceKey).reviewCount += platform.reviewCount;
      }
    }
    const marketplaceKeys = [...activeMarketplaceMap.values()]
      .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label))
      .map((item) => item.key);
    const marketplaceKeyToIndex = new Map(marketplaceKeys.map((key, index) => [key, index]));
    for (const platform of platformMeta) {
      if (platform.reviewCount > 0) {
        platformMarketplaceIndex[platform.id] = marketplaceKeyToIndex.get(platform.marketplaceKey) ?? -1;
      }
    }

    log(`Active marketplaces: ${marketplaceKeys.join(', ')}`);

    log('Reading product catalog...');
    const productRows = source
      .prepare('SELECT id, name, category FROM products ORDER BY id')
      .all();
    const maxProductId = productRows.reduce(
      (max, row) => Math.max(max, Number(row.id)),
      0,
    );
    const productToGroup = new Int32Array(maxProductId + 1).fill(-1);
    const groupByKey = new Map();
    const groups = [];

    for (const row of productRows) {
      const name = String(row.name ?? '');
      const category = String(row.category ?? 'Uncategorized');
      const key = `${category}\u0000${name}`;
      let group = groupByKey.get(key);
      if (!group) {
        const classification = classifyProductName(name);
        group = {
          groupIndex: groups.length,
          groupId: Number(row.id),
          publicId: publicIdFor(Number(row.id), name, category),
          name,
          category,
          listingCount: 0,
          ...classification,
        };
        groups.push(group);
        groupByKey.set(key, group);
      }
      group.listingCount += 1;
      productToGroup[Number(row.id)] = group.groupIndex;
    }

    const groupCount = groups.length;
    const marketplaceCount = marketplaceKeys.length;
    const gridStride = marketplaceCount * SENTIMENTS.length * RATING_BUCKETS;
    const grid = new Uint32Array(groupCount * gridStride);
    const gridRatingSum = new Float64Array(groupCount * gridStride);
    let totalReviews = 0;
    let mappedReviews = 0;
    let unmappedReviews = 0;

    log(`Catalog groups: ${groupCount}. Scanning reviews...`);
    const insertReview = cache.prepare(`
      INSERT INTO review_index (
        review_id, group_id, marketplace_key, sentiment, rating_bucket,
        review_date, helpful_votes, platform_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    cache.exec('BEGIN');
    const reviewStatement = source.prepare(`
      SELECT id, product_id, platform_id, sentiment, rating, review_date, helpful_votes
      FROM reviews
    `);
    let lastProgress = 0;
    for (const review of reviewStatement.iterate()) {
      totalReviews += 1;
      const groupIndex = review.product_id === null
        ? -1
        : productToGroup[Number(review.product_id)];
      const marketplaceIndex = platformMarketplaceIndex[Number(review.platform_id)];
      if (groupIndex < 0 || marketplaceIndex < 0) {
        unmappedReviews += 1;
      } else {
        const group = groups[groupIndex];
        const sentiment = SENTIMENT_INDEX.has(review.sentiment) ? review.sentiment : 'NEUTRAL';
        const sentimentIndex = SENTIMENT_INDEX.get(sentiment);
        const bucket = ratingBucket(review.rating);
        const index = ((groupIndex * marketplaceCount + marketplaceIndex) * SENTIMENTS.length + sentimentIndex) * RATING_BUCKETS + bucket;
        grid[index] += 1;
        if (bucket > 0) gridRatingSum[index] += Number(review.rating);
        insertReview.run(
          Number(review.id),
          group.groupId,
          marketplaceKeys[marketplaceIndex],
          sentiment,
          bucket,
          review.review_date ?? null,
          Number(review.helpful_votes || 0),
          Number(review.platform_id),
        );
        mappedReviews += 1;
      }
      if (totalReviews - lastProgress >= 1_000_000) {
        lastProgress = totalReviews;
        log(`  scanned ${totalReviews.toLocaleString()} reviews...`);
      }
    }

    log('Writing catalog groups and aggregates...');
    const insertProduct = cache.prepare(`
      INSERT INTO products (
        group_id, public_id, name, category, search_name, primary_name,
        primary_search_name, listing_count, is_accessory, is_streaming_device
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertListing = cache.prepare(`
      INSERT INTO product_listing_map (product_id, group_id) VALUES (?, ?)
    `);
    for (const group of groups) {
      insertProduct.run(
        group.groupId,
        group.publicId,
        group.name,
        group.category,
        group.normalizedName,
        group.primaryName,
        group.primaryNormalizedName,
        group.listingCount,
        group.isAccessory ? 1 : 0,
        group.isStreamingDevice ? 1 : 0,
      );
    }
    for (const row of productRows) {
      const groupIndex = productToGroup[Number(row.id)];
      if (groupIndex >= 0) {
        insertListing.run(Number(row.id), groups[groupIndex].groupId);
      }
    }

    const insertGrid = cache.prepare(`
      INSERT INTO product_grid (
        group_id, marketplace_key, sentiment, rating_bucket, review_count, rating_sum
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (let groupIndex = 0; groupIndex < groupCount; groupIndex += 1) {
      const group = groups[groupIndex];
      for (let marketplaceIndex = 0; marketplaceIndex < marketplaceCount; marketplaceIndex += 1) {
        for (let sentimentIndex = 0; sentimentIndex < SENTIMENTS.length; sentimentIndex += 1) {
          for (let bucket = 0; bucket < RATING_BUCKETS; bucket += 1) {
            const index = ((groupIndex * marketplaceCount + marketplaceIndex) * SENTIMENTS.length + sentimentIndex) * RATING_BUCKETS + bucket;
            const count = grid[index];
            if (count > 0) {
              insertGrid.run(
                group.groupId,
                marketplaceKeys[marketplaceIndex],
                SENTIMENTS[sentimentIndex],
                bucket,
                count,
                gridRatingSum[index],
              );
            }
          }
        }
      }
    }

    log('Deriving product and marketplace summaries...');
    cache.exec(`
      CREATE TEMP TABLE product_totals AS
      SELECT
        group_id,
        SUM(review_count) AS review_count,
        SUM(CASE WHEN rating_bucket > 0 THEN review_count ELSE 0 END) AS rated_count,
        SUM(rating_sum) AS rating_sum,
        SUM(CASE WHEN sentiment = 'POSITIVE' THEN review_count ELSE 0 END) AS positive_count,
        SUM(CASE WHEN sentiment = 'NEUTRAL' THEN review_count ELSE 0 END) AS neutral_count,
        SUM(CASE WHEN sentiment = 'NEGATIVE' THEN review_count ELSE 0 END) AS negative_count
      FROM product_grid
      GROUP BY group_id;

      UPDATE products SET
        review_count = t.review_count,
        rated_count = t.rated_count,
        rating_sum = t.rating_sum,
        positive_count = t.positive_count,
        neutral_count = t.neutral_count,
        negative_count = t.negative_count
      FROM product_totals t
      WHERE products.group_id = t.group_id;

      UPDATE products
      SET avg_rating = CASE WHEN rated_count > 0 THEN rating_sum / rated_count ELSE NULL END;

      INSERT INTO product_marketplaces (
        group_id, marketplace_key, review_count, rated_count, rating_sum,
        positive_count, neutral_count, negative_count
      )
      SELECT
        group_id,
        marketplace_key,
        SUM(review_count),
        SUM(CASE WHEN rating_bucket > 0 THEN review_count ELSE 0 END),
        SUM(rating_sum),
        SUM(CASE WHEN sentiment = 'POSITIVE' THEN review_count ELSE 0 END),
        SUM(CASE WHEN sentiment = 'NEUTRAL' THEN review_count ELSE 0 END),
        SUM(CASE WHEN sentiment = 'NEGATIVE' THEN review_count ELSE 0 END)
      FROM product_grid
      GROUP BY group_id, marketplace_key;

      UPDATE product_marketplaces
      SET avg_rating = CASE WHEN rated_count > 0 THEN rating_sum / rated_count ELSE NULL END;

      UPDATE products
      SET marketplace_count = t.marketplace_count
      FROM (
        SELECT group_id, COUNT(*) AS marketplace_count
        FROM product_marketplaces
        GROUP BY group_id
      ) t
      WHERE products.group_id = t.group_id;

      UPDATE products
      SET first_review_date = t.first_review_date,
          last_review_date = t.last_review_date
      FROM (
        SELECT group_id, MIN(review_date) AS first_review_date, MAX(review_date) AS last_review_date
        FROM review_index
        GROUP BY group_id
      ) t
      WHERE products.group_id = t.group_id;
    `);

    const productWithReviews = cache
      .prepare('SELECT COUNT(*) AS c FROM products WHERE review_count > 0')
      .get().c;
    const categoryRows = cache.prepare(`
      SELECT category, COUNT(*) AS product_count, SUM(review_count) AS review_count
      FROM products
      WHERE review_count > 0
      GROUP BY category
      ORDER BY review_count DESC
    `).all();

    const insertMarketplace = cache.prepare(`
      INSERT INTO marketplaces (key, label, review_count, sort_order) VALUES (?, ?, ?, ?)
    `);
    for (const marketplace of activeMarketplaceMap.values()) {
      insertMarketplace.run(
        marketplace.key,
        marketplace.label,
        marketplace.reviewCount,
        marketplace.sortOrder,
      );
    }
    cache.exec(`
      UPDATE marketplaces
      SET review_count = COALESCE((
        SELECT SUM(g.review_count)
        FROM product_grid g
        WHERE g.marketplace_key = marketplaces.key
      ), 0);
    `);
    const insertPlatform = cache.prepare(`
      INSERT INTO platforms (platform_id, code, name, marketplace_key, review_count)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const platform of platformMeta) {
      insertPlatform.run(
        platform.id,
        platform.code,
        platform.name,
        platform.marketplaceKey,
        platform.reviewCount,
      );
    }
    const insertCategory = cache.prepare(`
      INSERT INTO categories (value, label, product_count, review_count) VALUES (?, ?, ?, ?)
    `);
    for (const row of categoryRows) {
      insertCategory.run(row.category, formatCategory(row.category), row.product_count, row.review_count);
    }

    const maxReviewId = source.prepare('SELECT MAX(id) AS id FROM reviews').get().id;
    const buildMs = Date.now() - started;
    const meta = {
      schema_version: SCHEMA_VERSION,
      built_at: new Date().toISOString(),
      build_ms: String(buildMs),
      source_basename: path.basename(config.sourcePath),
      source_size: String(sourceStat.size),
      source_mtime_ms: String(sourceStat.mtimeMs),
      source_wal_size: String(walStat?.size ?? 0),
      source_wal_mtime_ms: String(walStat?.mtimeMs ?? 0),
      source_max_review_id: String(maxReviewId ?? 0),
      source_review_count: String(totalReviews),
      mapped_reviews: String(mappedReviews),
      unmapped_reviews: String(unmappedReviews),
      product_groups: String(groupCount),
      products_with_reviews: String(productWithReviews),
      marketplace_count: String(marketplaceKeys.length),
      accessory_groups: String(groups.filter((group) => group.isAccessory).length),
      streaming_groups: String(groups.filter((group) => group.isStreamingDevice).length),
    };
    const insertMeta = cache.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
    for (const [key, value] of Object.entries(meta)) insertMeta.run(key, value);
    cache.exec('COMMIT');

    log('Creating search and pagination indexes...');
    createIndexes(cache);
    createFts(cache);
    cache.exec('PRAGMA optimize');

    cache.close();
    source.close();

    fs.rmSync(config.cachePath, { force: true });
    fs.renameSync(tempPath, config.cachePath);

    const summary = {
      cachePath: config.cachePath,
      sourcePath: config.sourcePath,
      ...meta,
      build_ms: buildMs,
      cache_size: fs.statSync(config.cachePath).size,
    };
    log(`Catalog built in ${(buildMs / 1000).toFixed(1)}s (${(summary.cache_size / 1024 / 1024).toFixed(0)} MB).`);
    return summary;
  } catch (error) {
    try { cache.exec('ROLLBACK'); } catch { /* ignore */ }
    try { cache.close(); } catch { /* ignore */ }
    try { source.close(); } catch { /* ignore */ }
    fs.rmSync(tempPath, { force: true });
    throw error;
  }
}

export { SCHEMA_VERSION, SENTIMENTS, RATING_BUCKETS };
