# Product Review Sentiment Explorer

A local web app for searching a large product review corpus, browsing marketplaces and categories, filtering by rating and sentiment, and exploring product analysis and paginated reviews.

## Quick demo

The repository includes a small **synthetic** SQLite database and matching catalog index, so the app can be tried immediately without downloading or sharing real reviews. The demo review records and text are fictional; they are not actual customer feedback.

## Requirements

- Node.js 22.12 or newer

Install dependencies and start both the API and frontend:

```powershell
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. The API is available at <http://127.0.0.1:3000>; its health endpoint is `/api/health`.

The demo data supports search, filters, product analysis, reviews, and marketplace comparisons. To recreate the two small demo database files from the fixture generator:

```powershell
npm run build:demo
```

## Use a full local database

Real review databases are not included in this repository. To use your locally supplied corpus, set both paths in PowerShell. Keep the full catalog cache separate from the bundled demo cache:

```powershell
$env:SOURCE_DB_PATH = 'C:\path\to\sentiment_reviews.db'
$env:CATALOG_DB_PATH = "$PWD\data\catalog.db"
npm run build:catalog
```

Then start the app in the same PowerShell session so it uses those paths:

```powershell
npm run dev
```

The source database is opened read-only, with SQLite query-only mode enabled. The generated catalog is local and ignored by Git.

To avoid conflicts with another local copy of the app, set alternate ports before `npm run dev`:

```powershell
$env:PORT = '3001'
$env:VITE_PORT = '5174'
$env:VITE_API_PROXY = 'http://127.0.0.1:3001'
npm run dev
```

Open <http://127.0.0.1:5174>. The backend listens only on `127.0.0.1`.

To serve the production build from the API instead:

```powershell
npm run build
$env:PORT = '3001'
npm start
```

## Checks

```powershell
npm run test:all
npm run lint
npm run build
npm run verify:readonly
```

Tests use isolated temporary databases. `verify:readonly` inspects the configured local source database and the generated catalog; it does not write to the source database.

## Data and privacy

The bundled demo files contain synthetic data only. Do not commit any real source database, generated full-data catalog, environment files, or local build outputs. Configure the full database path on each machine with `SOURCE_DB_PATH`. The app opens full source databases in read-only mode and enables SQLite query-only mode.
