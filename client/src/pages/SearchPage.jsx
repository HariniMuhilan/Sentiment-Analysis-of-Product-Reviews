import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  FilterX,
  PackageSearch,
  SearchX,
  SlidersHorizontal,
  Sparkles,
  Star,
  TrendingUp,
} from 'lucide-react';
import { ActiveFilters } from '../components/ActiveFilters.jsx';
import { EmptyState, ErrorState, LoadingBar, ProductGridSkeleton } from '../components/Feedback.jsx';
import { FilterPanel } from '../components/FilterPanel.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { ProductCard } from '../components/ProductCard.jsx';
import { SearchBox } from '../components/SearchBox.jsx';
import { useData } from '../data.jsx';
import { formatCompact, formatNumber, pluralize } from '../format.js';
import { useSearchResults } from '../hooks.js';
import {
  apiFilters,
  filtersFromParams,
  searchPage,
  searchPageSize,
  updateParams,
} from '../urlState.js';

const EXAMPLE_SEARCHES = ['TV', 'headphones', 'vacuum', 'coffee maker', 'smart watch'];

const SORT_OPTIONS = [
  { value: 'relevance', label: 'Best match', requiresQuery: true },
  { value: 'reviews', label: 'Most reviews' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'name', label: 'Name (A–Z)' },
];

export function SearchPage() {
  const { meta } = useData();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const resultsRef = useRef(null);
  const activeQuery = params.get('q') || '';
  const [query, setQuery] = useState(activeQuery);
  const lastQueryRef = useRef(activeQuery);

  useEffect(() => {
    if (activeQuery !== lastQueryRef.current) {
      lastQueryRef.current = activeQuery;
      setQuery(activeQuery);
    }
  }, [activeQuery]);

  const filters = useMemo(() => filtersFromParams(params), [params]);
  const page = searchPage(params);
  const pageSize = searchPageSize(params);
  const requestedSort = params.get('sort') || (activeQuery ? 'relevance' : 'reviews');
  const sort = requestedSort === 'relevance' && !activeQuery ? 'reviews' : requestedSort;

  const apiParams = useMemo(() => ({
    q: activeQuery || undefined,
    ...apiFilters(filters),
    page,
    pageSize,
    sort,
  }), [activeQuery, filters, page, pageSize, sort]);

  const { data, loading, refreshing, error, retry } = useSearchResults(apiParams);
  const busy = loading || refreshing;

  useEffect(() => {
    if (!data) return;
    document.title = activeQuery ? `${activeQuery} · Sentiment Explorer` : 'Sentiment Explorer';
  }, [data, activeQuery]);

  const scrollToResults = useCallback(() => {
    const node = resultsRef.current;
    if (!node) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    node.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }, []);

  function submitSearch(nextQuery) {
    setQuery(nextQuery);
    lastQueryRef.current = nextQuery.trim();
    const next = updateParams(params, { q: nextQuery.trim(), page: undefined });
    setParams(next, { replace: false });
    if (nextQuery.trim()) scrollToResults();
  }

  function openSuggestion(item) {
    const next = updateParams(params, { q: undefined, page: undefined, sort: undefined });
    const search = next.toString();
    navigate(`/products/${item.publicId}${search ? `?${search}` : ''}`);
  }

  function changeFilter(key, value) {
    const next = updateParams(params, { [key]: value, page: undefined });
    setParams(next);
  }

  function resetFilters() {
    setParams(updateParams(params, {
      marketplace: undefined,
      category: undefined,
      sentiment: undefined,
      minRating: undefined,
      includeAccessories: undefined,
      page: undefined,
    }));
  }

  function removeFilter(key) {
    changeFilter(key, undefined);
  }

  function clearAll() {
    setParams(updateParams(params, {
      q: undefined,
      marketplace: undefined,
      category: undefined,
      sentiment: undefined,
      minRating: undefined,
      includeAccessories: undefined,
      page: undefined,
      sort: undefined,
    }));
    setQuery('');
    lastQueryRef.current = '';
  }

  function changePage(nextPage) {
    setParams(updateParams(params, { page: nextPage === 1 ? undefined : nextPage }));
    scrollToResults();
  }

  function changeSort(nextSort) {
    setParams(updateParams(params, { sort: nextSort, page: undefined }));
  }

  function changePageSize(nextSize) {
    setParams(updateParams(params, { pageSize: nextSize === 24 ? undefined : nextSize, page: undefined }));
  }

  const activeFilterCount = ['marketplace', 'category', 'sentiment', 'minRating'].filter((key) => filters[key]).length
    + (filters.includeAccessories ? 1 : 0);

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero__inner">
          <span className="eyebrow hero__eyebrow">
            <Sparkles size={14} aria-hidden="true" />
            {meta ? `${formatCompact(meta.data.mappedReviews)} reviews · ${formatCompact(meta.data.totalProducts)} products` : 'Review intelligence'}
          </span>
          <h1 id="hero-title">What are customers saying?</h1>
          <p className="hero__lede">
            Search products, then explore sentiment, ratings, and marketplace differences — all from a fixed,
            read-only review corpus.
          </p>
          <SearchBox
            value={query}
            onChange={setQuery}
            onSubmit={submitSearch}
            onSelectSuggestion={openSuggestion}
            marketplace={filters.marketplace}
            category={filters.category}
          />
          <div className="hero__examples">
            <span className="hero__examples-label">Try</span>
            {EXAMPLE_SEARCHES.map((example) => (
              <button
                key={example}
                type="button"
                className="chip chip--example"
                onClick={() => submitSearch(example)}
              >
                {example}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="search-layout page-shell" ref={resultsRef} id="results">
        <FilterPanel
          filters={filters}
          onChange={changeFilter}
          onReset={resetFilters}
          marketplaces={meta?.data.marketplaces || []}
          categories={meta?.data.categories || []}
          resultCount={data?.resultCount ?? null}
          idPrefix="search-filters"
        />

        <section className="results" aria-labelledby="results-heading" aria-busy={busy}>
          <div className="results__head">
            <div>
              <h2 id="results-heading" className="results__title">
                {activeQuery ? (
                  <>Results for <span className="results__query">“{activeQuery}”</span></>
                ) : (
                  'Browse the catalog'
                )}
              </h2>
              <p className="results__count" aria-live="polite" id="search-announcement">
                {data ? (
                  data.resultCount === 0 ? (
                    'No products found.'
                  ) : (
                    <>
                      {formatNumber(data.resultCount)} {pluralize(data.resultCount, 'product')} found.
                      {' '}Page {data.pagination.page} of {data.pagination.totalPages}.
                      {data.query.accessoriesSuppressed && (
                        <span className="results__note"> · accessories hidden</span>
                      )}
                    </>
                  )
                ) : loading ? 'Loading products…' : ''}
              </p>
            </div>
            <div className="results__controls">
              <label className="inline-field">
                <span className="inline-field__label">Sort</span>
                <select
                  className="field__select field__select--compact"
                  value={sort}
                  onChange={(event) => changeSort(event.target.value)}
                >
                  {SORT_OPTIONS.filter((option) => !option.requiresQuery || activeQuery).map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
              <label className="inline-field">
                <span className="inline-field__label">Per page</span>
                <select
                  className="field__select field__select--compact"
                  value={pageSize}
                  onChange={(event) => changePageSize(Number(event.target.value))}
                >
                  <option value={12}>12</option>
                  <option value={24}>24</option>
                  <option value={48}>48</option>
                </select>
              </label>
            </div>
          </div>

          {refreshing && <LoadingBar />}

          {data && (
            <ActiveFilters
              filters={data.filters}
              onRemove={removeFilter}
              onClearAll={resetFilters}
            />
          )}

          {data?.query.accessoriesSuppressed && (
            <div className="callout callout--info">
              <SlidersHorizontal size={18} aria-hidden="true" />
              <div>
                <p>
                  Accessories and compatibility-only listings are hidden for this broad product search, so
                  televisions and other main products rank first.
                </p>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => changeFilter('includeAccessories', 'true')}
                >
                  Include accessories
                </button>
              </div>
            </div>
          )}

          {data?.notes.filter((note) => !note.includes('Accessories are hidden')).map((note) => (
            <p className="inline-note" key={note}>{note}</p>
          ))}

          {error && (
            <ErrorState
              title="Results could not be loaded"
              message={error.message}
              onRetry={retry}
            />
          )}

          {!error && loading && <ProductGridSkeleton count={6} />}

          {!error && data && data.products.length === 0 && (
            <EmptyState
              icon={activeQuery ? SearchX : FilterX}
              title={activeFilterCount > 0 ? 'No products match these filters' : 'No products found'}
              message={
                activeFilterCount > 0
                  ? 'Try removing a filter, lowering the minimum rating, or searching a different product name.'
                  : 'Try a shorter or more general product name. Searches match whole words in product names.'
              }
              action={(
                <div className="empty-actions">
                  {activeFilterCount > 0 && (
                    <button type="button" className="button button--secondary button--small" onClick={resetFilters}>
                      Reset filters
                    </button>
                  )}
                  {activeQuery && (
                    <button type="button" className="button button--ghost button--small" onClick={clearAll}>
                      Clear search
                    </button>
                  )}
                </div>
              )}
            />
          )}

          {!error && data && data.products.length > 0 && (
            <>
              <ul className="product-grid">
                {data.products.map((product) => (
                  <li key={product.publicId}>
                    <ProductCard product={product} search={params.toString()} />
                  </li>
                ))}
              </ul>

              <div className="results__footer">
                <span className="results__range">
                  Showing {formatNumber((data.pagination.page - 1) * data.pagination.pageSize + 1)}–
                  {formatNumber(Math.min(data.pagination.page * data.pagination.pageSize, data.pagination.totalItems))}
                  {' '}of {formatNumber(data.pagination.totalItems)}
                </span>
                <Pagination
                  pagination={data.pagination}
                  onPageChange={changePage}
                  label="Product results pages"
                />
              </div>
            </>
          )}

          {!activeQuery && !error && data && (
            <div className="browse-hint">
              <PackageSearch size={18} aria-hidden="true" />
              <p>
                Browsing shows products with the most reviews first. Use search to match specific product names,
                or filters to narrow the catalog.
              </p>
            </div>
          )}
        </section>
      </div>

      <section className="feature-strip" aria-labelledby="feature-strip-heading">
        <div className="page-shell feature-strip__inner">
          <h2 id="feature-strip-heading" className="sr-only">What you can explore</h2>
          <div className="feature">
            <span className="feature__icon" aria-hidden="true"><Star size={19} /></span>
            <div>
              <h3>Rating distributions</h3>
              <p>See how many reviews sit at each star level, with missing ratings called out separately.</p>
            </div>
          </div>
          <div className="feature">
            <span className="feature__icon" aria-hidden="true"><TrendingUp size={19} /></span>
            <div>
              <h3>Marketplace comparisons</h3>
              <p>Compare positive sentiment shares when each marketplace has at least 30 reviews.</p>
            </div>
          </div>
          <div className="feature">
            <span className="feature__icon" aria-hidden="true"><ArrowRight size={19} /></span>
            <div>
              <h3>Read the reviews</h3>
              <p>Open any product to read review text, filter by sentiment, and inspect the evidence.</p>
            </div>
          </div>
        </div>
      </section>

    </>
  );
}
