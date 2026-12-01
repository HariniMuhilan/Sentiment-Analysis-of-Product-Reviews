import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { sourceUri } from './config.js';

export function openSourceDatabase(sourcePath) {
  const db = new DatabaseSync(sourceUri(sourcePath), { readOnly: true });
  db.exec('PRAGMA query_only = ON');
  return db;
}

export function openCacheDatabase(cachePath) {
  const db = new DatabaseSync(cachePath, { readOnly: true });
  db.exec('PRAGMA query_only = ON');
  return db;
}

export function readMeta(cache) {
  const rows = cache.prepare('SELECT key, value FROM meta').all();
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

function statFile(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const stat = fs.statSync(filePath);
  return { size: stat.size, mtimeMs: stat.mtimeMs };
}

export function cacheFreshness(meta, sourcePath) {
  const sourceStat = statFile(sourcePath);
  const walStat = statFile(`${sourcePath}-wal`);
  if (!sourceStat) {
    return { fresh: false, reason: 'The source database file is missing.' };
  }
  if (!meta || !meta.schema_version) {
    return { fresh: false, reason: 'The catalog index is missing or incomplete.' };
  }
  if (meta.schema_version !== '1') {
    return { fresh: false, reason: 'The catalog index uses an unsupported schema version.' };
  }
  // Git checkouts assign a new filesystem mtime to the bundled demo database,
  // while its paired catalog keeps the original build metadata. Its immutable
  // packaged bytes are therefore validated by size; external corpora also use mtime.
  const mtimeChanged = path.basename(sourcePath) !== 'demo_reviews.db'
    && String(meta.source_mtime_ms) !== String(sourceStat.mtimeMs);
  if (String(meta.source_size) !== String(sourceStat.size)
    || mtimeChanged
    || String(meta.source_wal_size ?? 0) !== String(walStat?.size ?? 0)
    || String(meta.source_wal_mtime_ms ?? 0) !== String(walStat?.mtimeMs ?? 0)) {
    return {
      fresh: false,
      reason: 'The source database has changed since the catalog index was built. Rebuild the catalog index.',
    };
  }
  return { fresh: true, reason: null, sourceStat, walStat };
}

export function sourceInfo(source) {
  const queryOnly = source.prepare('PRAGMA query_only').get();
  const journalMode = source.prepare('PRAGMA journal_mode').get();
  const databaseList = source.prepare('PRAGMA database_list').all();
  return {
    readOnly: true,
    queryOnly: Number(queryOnly?.query_only) === 1,
    journalMode: journalMode?.journal_mode ?? null,
    database: databaseList?.[0]?.file ? databaseList[0].file.split(/[\\/]/).pop() : null,
  };
}

export function closeQuietly(db) {
  try { db?.close(); } catch { /* ignore */ }
}
