import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { assertDistinctPaths, resolveConfig } from './config.js';
import {
  cacheFreshness,
  closeQuietly,
  openCacheDatabase,
  openSourceDatabase,
  readMeta,
  sourceInfo,
} from './database.js';
import { createRepository } from './repository.js';
import {
  ApiError,
  parseAnalysisParams,
  parsePublicId,
  parseReviewParams,
  parseSearchParams,
  parseSuggestionParams,
} from './validation.js';

export function createApp(overrides = {}) {
  const config = resolveConfig(overrides);
  assertDistinctPaths(config);

  const state = {
    source: null,
    cache: null,
    repository: null,
    sourceDetails: null,
    cacheMeta: null,
    cacheReady: false,
    reason: null,
    error: null,
  };

  try {
    state.source = openSourceDatabase(config.sourcePath);
    state.sourceDetails = {
      ...sourceInfo(state.source),
      label: config.demoMode ? 'Synthetic demo database' : 'Provided review database',
      isDemo: config.demoMode,
    };
  } catch (error) {
    state.error = `The source database could not be opened: ${error.message}`;
  }

  if (fs.existsSync(config.cachePath)) {
    try {
      const cache = openCacheDatabase(config.cachePath);
      const meta = readMeta(cache);
      state.cacheMeta = meta;
      const freshness = cacheFreshness(meta, config.sourcePath);
      if (!state.source) {
        state.reason = state.error;
        closeQuietly(cache);
      } else if (!freshness.fresh) {
        state.reason = freshness.reason;
        closeQuietly(cache);
      } else {
        state.cache = cache;
        state.repository = createRepository({ source: state.source, cache });
        state.cacheReady = true;
      }
    } catch (error) {
      state.reason = `The catalog index could not be opened: ${error.message}`;
    }
  } else {
    state.reason = 'The catalog index has not been built yet. Run npm run build:catalog.';
  }

  if (!state.cacheReady && !state.reason) {
    state.reason = state.error || 'The application is not ready.';
  }

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    if (req.path.startsWith('/api')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  function requireReady(req, res, next) {
    if (!state.cacheReady || !state.repository) {
      return res.status(503).json({
        error: {
          code: 'not_ready',
          message: state.reason || 'The application is still starting.',
        },
      });
    }
    return next();
  }

  app.get('/api/health', (req, res) => {
    const ready = Boolean(state.cacheReady && state.repository && state.source);
    const payload = {
      status: ready ? 'ok' : 'degraded',
      ready,
      checks: {
        source: {
          ok: Boolean(state.source),
          readOnly: true,
          queryOnly: state.sourceDetails?.queryOnly ?? null,
          journalMode: state.sourceDetails?.journalMode ?? null,
          label: 'Provided review database',
        },
        catalog: {
          ok: Boolean(state.cacheReady),
          fresh: state.cacheReady,
          reason: state.reason,
          builtAt: state.cacheMeta?.built_at ?? null,
          schemaVersion: state.cacheMeta?.schema_version ?? null,
          reviewRows: state.cacheMeta ? Number(state.cacheMeta.mapped_reviews || 0) : null,
          productGroups: state.cacheMeta ? Number(state.cacheMeta.products_with_reviews || 0) : null,
        },
      },
    };
    res.status(ready ? 200 : 503).json(payload);
  });

  app.get('/api/ready', (req, res) => {
    res.status(state.cacheReady ? 200 : 503).json({
      ready: state.cacheReady,
      reason: state.reason,
    });
  });

  app.get('/api/meta', requireReady, (req, res) => {
    res.json(state.repository.getMetaResponse(state.sourceDetails));
  });

  app.get('/api/suggest', requireReady, (req, res, next) => {
    try {
      const params = parseSuggestionParams(req.query, state.repository);
      res.json(state.repository.getSuggestions(params));
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/search', requireReady, (req, res, next) => {
    try {
      const params = parseSearchParams(req.query, state.repository);
      res.json(state.repository.searchProducts(params));
    } catch (error) {
      next(error);
    }
  });

  function analysisHandler(req, res, next) {
    try {
      const publicId = parsePublicId(req.params.publicId);
      const { filters } = parseAnalysisParams(req.query, state.repository);
      const result = state.repository.getAnalysis(publicId, filters);
      if (!result) {
        throw new ApiError(404, 'product_not_found', 'That product could not be found.');
      }
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  app.get('/api/products/:publicId', requireReady, analysisHandler);
  app.get('/api/products/:publicId/analysis', requireReady, analysisHandler);

  app.get('/api/products/:publicId/reviews', requireReady, (req, res, next) => {
    try {
      const publicId = parsePublicId(req.params.publicId);
      const { filters, page, pageSize } = parseReviewParams(req.query, state.repository);
      const result = state.repository.getReviews(publicId, filters, page, pageSize);
      if (!result) {
        throw new ApiError(404, 'product_not_found', 'That product could not be found.');
      }
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.use('/api', (req, res) => {
    res.status(404).json({
      error: { code: 'not_found', message: 'That API endpoint does not exist.' },
    });
  });

  const indexHtml = path.join(config.clientDist, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(config.clientDist, {
      index: false,
      maxAge: config.isProduction ? '1y' : 0,
      immutable: config.isProduction,
      setHeaders(res, filePath) {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-store');
        }
      },
    }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
      res.setHeader('Cache-Control', 'no-store');
      return res.sendFile(indexHtml);
    });
  } else {
    app.get('/', (req, res) => {
      res.status(200).json({
        app: 'Sentiment Explorer',
        message: 'The API is running. Build the client with npm run build, or use the Vite development server.',
      });
    });
  }

  app.use((req, res) => {
    res.status(404).json({
      error: { code: 'not_found', message: 'That page could not be found.' },
    });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ApiError) {
      return res.status(error.status).json({
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      });
    }
    console.error('[sentiment-explorer]', error);
    return res.status(500).json({
      error: {
        code: 'internal_error',
        message: 'Something went wrong while loading this view. Please try again.',
      },
    });
  });

  app.locals.state = state;
  app.locals.config = config;
  app.locals.close = () => {
    closeQuietly(state.cache);
    closeQuietly(state.source);
    state.cache = null;
    state.source = null;
  };
  return app;
}
