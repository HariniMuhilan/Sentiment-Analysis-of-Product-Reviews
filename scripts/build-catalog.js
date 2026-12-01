import path from 'node:path';
import { buildCatalog } from '../server/catalog-builder.js';
import { resolveConfig } from '../server/config.js';

function readArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--source') result.sourcePath = argv[index + 1];
    if (argv[index] === '--cache') result.cachePath = argv[index + 1];
  }
  return result;
}

const args = readArgs(process.argv.slice(2));
const config = resolveConfig(args);
if (path.resolve(config.sourcePath).toLowerCase() === path.resolve(config.cachePath).toLowerCase()) {
  console.error('Refusing to build: source and cache paths are the same.');
  process.exit(1);
}

console.log('Building Sentiment Explorer catalog index');
console.log(`  Source (read-only): ${config.sourcePath}`);
console.log(`  Cache (app-owned):  ${config.cachePath}`);
console.log('');

try {
  const summary = await buildCatalog({
    ...args,
    log: (message) => console.log(message),
  });
  console.log('');
  console.log('Catalog ready');
  console.log(`  Reviews scanned:      ${Number(summary.source_review_count).toLocaleString()}`);
  console.log(`  Reviews indexed:      ${Number(summary.mapped_reviews).toLocaleString()}`);
  console.log(`  Reviews unmapped:     ${Number(summary.unmapped_reviews).toLocaleString()}`);
  console.log(`  Product groups:       ${Number(summary.product_groups).toLocaleString()}`);
  console.log(`  Products with reviews:${String(summary.products_with_reviews).padStart(7)}`);
  console.log(`  Build time:           ${(Number(summary.build_ms) / 1000).toFixed(1)}s`);
  console.log(`  Cache size:           ${(Number(summary.cache_size) / 1024 / 1024).toFixed(0)} MB`);
} catch (error) {
  console.error('');
  console.error('Catalog build failed:', error.message);
  console.error(error.stack);
  process.exit(1);
}
