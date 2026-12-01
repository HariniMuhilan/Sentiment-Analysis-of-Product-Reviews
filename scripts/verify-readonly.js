import fs from 'node:fs';
import { resolveConfig } from '../server/config.js';
import {
  cacheFreshness,
  openCacheDatabase,
  openSourceDatabase,
  readMeta,
  sourceInfo,
} from '../server/database.js';

const config = resolveConfig();
console.log('Sentiment Explorer read-only verification');
console.log(`  Source: ${config.sourcePath}`);
console.log(`  Cache:  ${config.cachePath}`);
console.log('');

const sourceStat = fs.statSync(config.sourcePath);
console.log('Source file');
console.log(`  Size:       ${sourceStat.size.toLocaleString()} bytes`);
console.log(`  Modified:   ${sourceStat.mtime.toISOString()}`);

const source = openSourceDatabase(config.sourcePath);
try {
  const info = sourceInfo(source);
  console.log('Connection configuration');
  console.log(`  readOnly:   ${info.readOnly}`);
  console.log(`  queryOnly:  ${info.queryOnly} (PRAGMA query_only)`);
  console.log(`  journalMode:${info.journalMode} (read-only report, not changed)`);
  console.log(`  database:   ${info.database}`);
  const counts = source.prepare(`
    SELECT
      (SELECT COUNT(*) FROM reviews) AS reviews,
      (SELECT COUNT(*) FROM products) AS products,
      (SELECT COUNT(*) FROM platforms) AS platforms
  `).get();
  console.log('Read checks');
  console.log(`  Reviews:    ${Number(counts.reviews).toLocaleString()}`);
  console.log(`  Products:   ${Number(counts.products).toLocaleString()}`);
  console.log(`  Platforms:  ${Number(counts.platforms).toLocaleString()}`);
  console.log('  No write operation was attempted.');
} finally {
  source.close();
}

if (fs.existsSync(config.cachePath)) {
  const cache = openCacheDatabase(config.cachePath);
  try {
    const meta = readMeta(cache);
    const freshness = cacheFreshness(meta, config.sourcePath);
    console.log('');
    console.log('Catalog index');
    console.log(`  Built:      ${meta.built_at}`);
    console.log(`  Fresh:      ${freshness.fresh}`);
    if (!freshness.fresh) console.log(`  Reason:     ${freshness.reason}`);
    console.log(`  Indexed:    ${Number(meta.mapped_reviews || 0).toLocaleString()} reviews`);
  } finally {
    cache.close();
  }
} else {
  console.log('');
  console.log('Catalog index has not been built yet.');
}
