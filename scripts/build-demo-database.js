import fs from 'node:fs';
import path from 'node:path';
import { buildCatalog } from '../server/catalog-builder.js';
import { projectRoot } from '../server/config.js';
import { createSourceDatabase } from '../tests/helpers.js';

const sourcePath = path.join(projectRoot, 'data', 'demo_reviews.db');
const cachePath = path.join(projectRoot, 'data', 'demo_catalog.db');
fs.mkdirSync(path.dirname(sourcePath), { recursive: true });

for (const filePath of [sourcePath, `${sourcePath}-wal`, `${sourcePath}-shm`]) {
  fs.rmSync(filePath, { force: true });
}

createSourceDatabase(sourcePath);
const summary = await buildCatalog({
  sourcePath,
  cachePath,
  demoMode: true,
  log: (message) => console.log(message),
});

console.log('Synthetic demo database ready. It contains fictional review text and is not real customer feedback.');
console.log(`  Reviews indexed: ${Number(summary.mapped_reviews).toLocaleString()}`);
console.log(`  Product groups:  ${Number(summary.product_groups).toLocaleString()}`);
console.log(`  Source size:     ${fs.statSync(sourcePath).size.toLocaleString()} bytes`);
console.log(`  Catalog size:    ${fs.statSync(cachePath).size.toLocaleString()} bytes`);
