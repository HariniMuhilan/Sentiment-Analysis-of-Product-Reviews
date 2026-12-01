import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const projectRoot = path.resolve(here, '..');
export const workspaceRoot = path.resolve(projectRoot, '..');

const demoSource = path.join(projectRoot, 'data', 'demo_reviews.db');
const demoCache = path.join(projectRoot, 'data', 'demo_catalog.db');
const defaultSource = demoSource;

export function resolveConfig(overrides = {}) {
  const requestedSource = overrides.sourcePath || process.env.SOURCE_DB_PATH;
  const sourcePath = path.resolve(requestedSource || defaultSource);
  const demoMode = overrides.demoMode ?? path.resolve(sourcePath).toLowerCase() === path.resolve(demoSource).toLowerCase();
  const defaultCache = demoMode ? demoCache : path.join(projectRoot, 'data', 'catalog.db');
  const cachePath = path.resolve(overrides.cachePath || process.env.CATALOG_DB_PATH || defaultCache);
  const port = Number(overrides.port || process.env.PORT || 3000);
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    projectRoot,
    workspaceRoot,
    sourcePath,
    cachePath,
    demoMode: Boolean(demoMode),
    port,
    isProduction,
    clientDist: path.join(projectRoot, 'client', 'dist'),
  };
}

export function sourceUri(sourcePath) {
  const normalized = path.resolve(sourcePath).replace(/\\/g, '/');
  return `file:${encodeURI(normalized)}?mode=ro`;
}

export function assertDistinctPaths(config) {
  if (path.resolve(config.sourcePath).toLowerCase() === path.resolve(config.cachePath).toLowerCase()) {
    throw new Error('The catalog cache path must be different from the read-only source database.');
  }
}

export function ensureDataDir(config) {
  fs.mkdirSync(path.dirname(config.cachePath), { recursive: true });
}
