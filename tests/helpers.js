import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildCatalog } from '../server/catalog-builder.js';
import { createApp } from '../server/app.js';

const PLATFORMS = [
  { id: 1, code: 'amazon_ucsd_2023', name: 'Amazon Research Corpus (UCSD 2023)' },
  { id: 2, code: 'amazon', name: 'Amazon (generic import)' },
  { id: 3, code: 'flipkart', name: 'Flipkart (not configured)' },
  { id: 6, code: 'bestbuy', name: 'Best Buy' },
  { id: 7, code: 'ebay', name: 'eBay' },
  { id: 8, code: 'target', name: 'Target' },
  { id: 9, code: 'walmart', name: 'Walmart' },
];

const PRODUCTS = [
  { id: 1, name: 'Samsung 55 Inch 4K Smart TV', category: 'Electronics' },
  { id: 2, name: 'TV Wall Mount Bracket for 55 Inch TV', category: 'Electronics' },
  { id: 3, name: 'Universal Remote Control for Samsung TV', category: 'Electronics' },
  { id: 4, name: 'Sony Wireless Headphones for TV', category: 'Electronics' },
  { id: 5, name: 'TCL 65 Inch Roku TV', category: 'Electronics' },
  { id: 6, name: 'Dyson V8 Vacuum Cleaner', category: 'Appliances' },
  { id: 7, name: 'Refrigerator Water Filter', category: 'Appliances' },
  { id: 8, name: 'Vitamin C Serum', category: 'All Beauty' },
  { id: 9, name: 'Duplicate Name', category: 'Electronics' },
  { id: 10, name: 'Duplicate Name', category: 'Electronics' },
  { id: 11, name: 'Fire TV Stick with Alexa Voice Remote', category: 'Electronics' },
  { id: 12, name: 'LG 42 Inch OLED TV', category: 'Electronics' },
  { id: 13, name: 'Hisense 50 Inch 4K TV', category: 'Electronics' },
  { id: 14, name: 'Vizio 55 Inch Smart TV', category: 'Electronics' },
  { id: 15, name: 'Sharp 40 Inch LED TV', category: 'Electronics' },
  { id: 16, name: 'Panasonic 32 Inch TV', category: 'Electronics' },
  { id: 17, name: 'Toshiba 43 Inch Fire TV', category: 'Electronics' },
  { id: 18, name: 'Philips 55 Inch TV', category: 'Electronics' },
  { id: 19, name: 'Insignia 24 Inch TV', category: 'Electronics' },
  { id: 20, name: 'JVC 50 Inch TV', category: 'Electronics' },
  { id: 21, name: 'TCL 32 Inch TV', category: 'Electronics' },
  { id: 22, name: 'Sony 65 Inch TV', category: 'Electronics' },
  { id: 23, name: 'Samsung 75 Inch TV', category: 'Electronics' },
  { id: 24, name: 'TV Antenna for Smart TV', category: 'Electronics' },
  { id: 25, name: 'HDMI Cable Compatible with TV', category: 'Electronics' },
  { id: 26, name: 'Smart TV Remote Control', category: 'Electronics' },
  { id: 27, name: 'TV Stand for 65 Inch TV', category: 'Electronics' },
  { id: 28, name: 'Wireless Mouse', category: 'Electronics' },
  { id: 29, name: 'Bluetooth Wireless Headphones', category: 'Electronics' },
  { id: 30, name: 'Robot Vacuum Cleaner', category: 'Appliances' },
];

export function createSourceDatabase(filePath) {
  const db = new DatabaseSync(filePath);
  db.exec(`
    CREATE TABLE platforms (
      id INTEGER PRIMARY KEY,
      code TEXT NOT NULL,
      name TEXT NOT NULL
    );
    CREATE TABLE products (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT
    );
    CREATE TABLE reviews (
      id INTEGER PRIMARY KEY,
      external_id TEXT,
      platform_id INTEGER NOT NULL,
      product_id INTEGER,
      product_name TEXT NOT NULL,
      category TEXT,
      headline TEXT,
      review_text TEXT NOT NULL,
      rating REAL,
      helpful_votes INTEGER,
      review_date TEXT,
      sentiment TEXT NOT NULL
    );
  `);
  const insertPlatform = db.prepare('INSERT INTO platforms (id, code, name) VALUES (?, ?, ?)');
  for (const platform of PLATFORMS) insertPlatform.run(platform.id, platform.code, platform.name);
  const insertProduct = db.prepare('INSERT INTO products (id, name, category) VALUES (?, ?, ?)');
  for (const product of PRODUCTS) insertProduct.run(product.id, product.name, product.category);

  const insertReview = db.prepare(`
    INSERT INTO reviews (
      id, external_id, platform_id, product_id, product_name, category,
      headline, review_text, rating, helpful_votes, review_date, sentiment
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  let reviewId = 1;
  let day = 0;
  function addReviews(productId, platformId, count, options = {}) {
    const product = PRODUCTS.find((item) => item.id === productId);
    const positive = options.positive ?? Math.ceil(count * 0.6);
    const neutral = options.neutral ?? Math.floor(count * 0.2);
    const ratings = options.ratings ?? null;
    const nullRatings = options.nullRatings ?? false;
    for (let index = 0; index < count; index += 1) {
      let sentiment;
      if (index < positive) sentiment = 'POSITIVE';
      else if (index < positive + neutral) sentiment = 'NEUTRAL';
      else sentiment = 'NEGATIVE';
      const rating = nullRatings
        ? null
        : ratings?.[index % ratings.length]
          ?? (sentiment === 'POSITIVE' ? 5 : sentiment === 'NEUTRAL' ? 3 : 1);
      const date = new Date(Date.UTC(2020, 0, 1) + day * 86400000).toISOString();
      day += 1;
      insertReview.run(
        reviewId,
        `ext-${reviewId}`,
        platformId,
        productId,
        product.name,
        product.category,
        `Headline ${reviewId}`,
        `Review ${reviewId} for product ${productId}. ${sentiment.toLowerCase()} experience.`,
        rating,
        index % 7,
        date,
        sentiment,
      );
      reviewId += 1;
    }
  }

  // Product 1: Amazon 40, Best Buy 35, Target 10 (Target is below the comparison threshold).
  addReviews(1, 1, 40, { positive: 26, neutral: 9, negative: 5 });
  addReviews(1, 6, 35, { positive: 18, neutral: 12, negative: 5 });
  addReviews(1, 8, 10, { positive: 5, neutral: 3, negative: 2 });

  // Accessories and compatibility-only matches.
  addReviews(2, 1, 5);
  addReviews(3, 1, 6);
  addReviews(4, 1, 5);
  addReviews(24, 1, 4);
  addReviews(25, 1, 4);
  addReviews(26, 1, 5);
  addReviews(27, 1, 4);

  // Product 5: two qualifying marketplaces with a clear difference.
  addReviews(5, 1, 31, { positive: 22, neutral: 5, negative: 4 });
  addReviews(5, 9, 32, { positive: 8, neutral: 10, negative: 14 });
  addReviews(5, 7, 3);

  // Insufficient sample sizes.
  addReviews(6, 1, 5);
  addReviews(6, 8, 5);
  addReviews(7, 1, 10);
  addReviews(8, 1, 8, { positive: 3, neutral: 3, negative: 2, nullRatings: true });
  addReviews(9, 1, 12);
  addReviews(10, 1, 13);
  addReviews(11, 1, 50, { positive: 30, neutral: 10, negative: 10 });
  addReviews(12, 1, 40, { positive: 40, neutral: 0, negative: 0 });
  addReviews(12, 6, 35, { positive: 0, neutral: 0, negative: 35 });

  // Extra TVs for pagination and catalog browsing.
  addReviews(13, 1, 4);
  addReviews(14, 1, 3);
  addReviews(15, 1, 2);
  addReviews(16, 1, 2);
  addReviews(17, 1, 2);
  addReviews(18, 1, 2);
  addReviews(19, 1, 1);
  addReviews(20, 1, 1);
  addReviews(21, 1, 1);
  addReviews(22, 1, 1);
  addReviews(23, 1, 1);
  addReviews(28, 1, 6);
  addReviews(29, 1, 6);
  addReviews(30, 1, 4);

  // An unmapped review, matching the source corpus's small unmapped slice.
  insertReview.run(
    reviewId,
    'ext-unmapped',
    1,
    null,
    'Unmapped Product',
    'Electronics',
    'Unmapped',
    'This review has no catalog product link.',
    5,
    0,
    new Date(Date.UTC(2020, 0, 1)).toISOString(),
    'POSITIVE',
  );
  db.close();
}

export async function createFixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sentiment-explorer-test-'));
  const sourcePath = path.join(directory, 'source.db');
  const cachePath = path.join(directory, 'catalog.db');
  createSourceDatabase(sourcePath);
  const summary = await buildCatalog({ sourcePath, cachePath, log: () => {} });
  const app = createApp({ sourcePath, cachePath, demoMode: true });
  return {
    directory,
    sourcePath,
    cachePath,
    summary,
    app,
    close() {
      app.locals.close();
      fs.rmSync(directory, { recursive: true, force: true });
    },
  };
}
