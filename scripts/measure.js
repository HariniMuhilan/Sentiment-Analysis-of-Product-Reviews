import fs from 'node:fs';
import path from 'node:path';
import { resolveConfig } from '../server/config.js';

const base = process.argv.includes('--base')
  ? process.argv[process.argv.indexOf('--base') + 1]
  : 'http://localhost:3000';

const config = resolveConfig();

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

async function timed(label, url, runs = 5) {
  const samples = [];
  let payload = 0;
  let lastBody = null;
  for (let attempt = 0; attempt < runs + 1; attempt += 1) {
    const started = performance.now();
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    const text = await response.text();
    const elapsed = performance.now() - started;
    if (!response.ok) {
      throw new Error(`${label}: HTTP ${response.status} — ${text.slice(0, 200)}`);
    }
    if (attempt > 0) {
      samples.push(elapsed);
      payload = text.length;
      lastBody = JSON.parse(text);
    }
  }
  return {
    label,
    min: Math.min(...samples),
    median: percentile(samples, 50),
    p95: percentile(samples, 95),
    max: Math.max(...samples),
    payload,
    body: lastBody,
  };
}

function formatMs(value) {
  return value < 10 ? `${value.toFixed(1)} ms` : `${Math.round(value)} ms`;
}

function formatKb(value) {
  return value >= 1024 * 1024
    ? `${(value / 1024 / 1024).toFixed(1)} MB`
    : `${Math.round(value / 1024)} KB`;
}

console.log('Sentiment Explorer performance measurements');
console.log(`  Base URL: ${base}`);
console.log('');

let health;
try {
  health = await (await fetch(`${base}/api/health`)).json();
} catch {
  console.error(`The server is not reachable at ${base}. Start it with "npm start" first.`);
  process.exit(1);
}
console.log(`Health: ${health.status}; source read-only=${health.checks.source.readOnly}; query-only=${health.checks.source.queryOnly}`);
console.log('');

const scenarios = [];
scenarios.push(await timed('Browse catalog (page 1)', `${base}/api/search?pageSize=24&sort=reviews`));
scenarios.push(await timed('Search "TV" (page 1)', `${base}/api/search?q=TV&pageSize=24`));
scenarios.push(await timed('Search "TV" (page 3)', `${base}/api/search?q=TV&pageSize=24&page=3`));
scenarios.push(await timed('Search "Samsung 55 inch TV"', `${base}/api/search?q=Samsung%2055%20inch%20TV&pageSize=24`));
scenarios.push(await timed('Search "TV remote" (accessories)', `${base}/api/search?q=TV%20remote&pageSize=24`));
scenarios.push(await timed(
  'Filtered browse (Best Buy, positive, 4+)',
  `${base}/api/search?marketplace=best-buy&sentiment=POSITIVE&minRating=4&pageSize=24`,
));
scenarios.push(await timed('Autocomplete "head"', `${base}/api/suggest?q=head&limit=7`));

const tvSearch = scenarios[1].body;
const product = tvSearch.products[0];
if (!product) throw new Error('No product returned by the TV search; cannot measure product views.');

scenarios.push(await timed('Product analysis (TV result)', `${base}/api/products/${product.publicId}`));
scenarios.push(await timed('Product analysis (filtered)', `${base}/api/products/${product.publicId}?sentiment=NEGATIVE`));
scenarios.push(await timed('Reviews page 1', `${base}/api/products/${product.publicId}/reviews?pageSize=10`));
scenarios.push(await timed('Reviews page 5', `${base}/api/products/${product.publicId}/reviews?pageSize=10&page=5`));
scenarios.push(await timed('Reviews filtered (negative)', `${base}/api/products/${product.publicId}/reviews?sentiment=NEGATIVE&pageSize=10`));

const comparisonSearch = await (await fetch(`${base}/api/search?q=Lenovo%20Smart%20Clock&pageSize=12`)).json();
const comparisonProduct = comparisonSearch.products[0];
if (!comparisonProduct) throw new Error('No multi-marketplace product returned by the Lenovo Smart Clock search.');
scenarios.push(await timed('Product analysis (multi-marketplace)', `${base}/api/products/${comparisonProduct.publicId}`));

console.log('Latency (after one warm-up request each, 5 measured runs)');
console.log('  Operation                              min       median    p95       max       Payload');
console.log('  ' + '-'.repeat(94));
for (const scenario of scenarios) {
  console.log(
    `  ${scenario.label.padEnd(38)} ${formatMs(scenario.min).padStart(9)} ${formatMs(scenario.median).padStart(9)} ${formatMs(scenario.p95).padStart(9)} ${formatMs(scenario.max).padStart(9)} ${formatKb(scenario.payload).padStart(10)}`,
  );
}

const comparisonScenario = scenarios.find((scenario) => scenario.label === 'Product analysis (multi-marketplace)');
const comparison = comparisonScenario?.body?.analysis?.comparison;
console.log('');
console.log('Sample checks');
console.log(`  TV search result count:       ${tvSearch.resultCount.toLocaleString()}`);
console.log(`  TV first product:             ${product.name}`);
console.log(`  TV first product reviews:     ${product.reviewCount.toLocaleString()}`);
console.log(`  Comparison product:           ${comparisonProduct.name}`);
console.log(`  Product marketplaces:         ${comparisonScenario.body.analysis.marketplaceResults.map((item) => item.label).join(', ')}`);
console.log(`  Comparison available:         ${comparison?.available}`);
console.log(`  Comparison marketplaces:      ${comparison?.qualifyingMarketplaceCount} qualifying / ${comparison?.marketplaces.length} total`);
console.log(`  Comparison p-value:           ${comparison?.pairwise?.[0]?.pValue ?? 'null'}`);
console.log(`  Comparison summary:           ${comparison?.summary ?? 'n/a'}`);

const sourceStat = fs.statSync(config.sourcePath);
const cacheStat = fs.statSync(config.cachePath);
console.log('');
console.log('Storage');
console.log(`  Source database (read-only):  ${(sourceStat.size / 1024 / 1024 / 1024).toFixed(2)} GB`);
console.log(`  App catalog cache:            ${(cacheStat.size / 1024 / 1024 / 1024).toFixed(2)} GB`);
console.log(`  Cache path:                   ${path.relative(process.cwd(), config.cachePath)}`);
