import { createApp } from './app.js';
import { resolveConfig } from './config.js';

const config = resolveConfig();
const app = createApp(config);
const server = app.listen(config.port, '127.0.0.1', () => {
  const state = app.locals.state;
  console.log('');
  console.log('Sentiment Explorer');
  console.log(`  App:    http://localhost:${config.port}`);
  console.log(`  Health: http://localhost:${config.port}/api/health`);
  console.log(`  Source: ${config.sourcePath} (read-only, query-only)`);
  console.log(`  Cache:  ${config.cachePath}`);
  if (!state.cacheReady) {
    console.warn(`  Status: NOT READY — ${state.reason}`);
  } else {
    console.log(`  Status: ready — ${state.cacheMeta.mapped_reviews} indexed reviews`);
  }
  console.log('');
});

function shutdown(signal) {
  console.log(`\nReceived ${signal}. Closing Sentiment Explorer...`);
  server.close(() => {
    app.locals.close();
    process.exit(0);
  });
  setTimeout(() => {
    app.locals.close();
    process.exit(0);
  }, 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
