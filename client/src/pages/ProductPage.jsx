import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarRange,
  Layers,
  MessageSquareText,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  TrendingUp,
} from 'lucide-react';
import { ActiveFilters } from '../components/ActiveFilters.jsx';
import { ComparisonPanel } from '../components/ComparisonPanel.jsx';
import {
  AnalysisSkeleton,
  EmptyState,
  ErrorState,
  LoadingBar,
  ReviewsSkeleton,
} from '../components/Feedback.jsx';
import { FilterPanel } from '../components/FilterPanel.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { RatingDistribution } from '../components/RatingDistribution.jsx';
import { ReviewCard, MarketplaceTable } from '../components/ReviewCard.jsx';
import { SentimentBar } from '../components/SentimentBar.jsx';
import { StatCard } from '../components/StatCard.jsx';
import { useData } from '../data.jsx';
import {
  formatDateRange,
  formatNumber,
  formatPercent,
  formatRating,
  pluralize,
} from '../format.js';
import { useAnalysis, useReviews } from '../hooks.js';
import {
  apiFilters,
  backToSearch,
  filtersFromParams,
  reviewPage,
  reviewPageSize,
  updateParams,
} from '../urlState.js';

export function ProductPage() {
  const { publicId } = useParams();
  const { meta } = useData();
  const [params, setParams] = useSearchParams();
  const reviewsRef = useRef(null);
  const filters = useMemo(() => filtersFromParams(params), [params]);
  const apiFilterValues = useMemo(() => apiFilters(filters), [filters]);
  const page = reviewPage(params);
  const pageSize = reviewPageSize(params);

  const analysisState = useAnalysis(publicId, apiFilterValues);
  const reviewsState = useReviews(publicId, apiFilterValues, page, pageSize);
  const { data, loading, refreshing, error, retry } = analysisState;
  const analysis = data?.analysis;
  const product = data?.product;

  useEffect(() => {
    document.title = product ? `${product.name} · Sentiment Explorer` : 'Sentiment Explorer';
  }, [product]);

  useEffect(() => {
    if (!analysis) return;
    const region = document.getElementById('analysis-announcement');
    if (!region) return;
    region.textContent = analysis.hasMatchingReviews
      ? `${formatNumber(analysis.matchingReviewCount)} matching ${pluralize(analysis.matchingReviewCount, 'review')}. ${formatNumber(analysis.sentiment.positive.count)} positive, ${formatNumber(analysis.sentiment.neutral.count)} neutral, ${formatNumber(analysis.sentiment.negative.count)} negative.`
      : 'No reviews match the active filters.';
  }, [analysis]);

  const scrollToReviews = useCallback(() => {
    const node = reviewsRef.current;
    if (!node) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    node.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }, []);

  function changeFilter(key, value) {
    setParams(updateParams(params, { [key]: value, reviewPage: undefined }));
  }

  function resetFilters() {
    setParams(updateParams(params, {
      marketplace: undefined,
      category: undefined,
      sentiment: undefined,
      minRating: undefined,
      includeAccessories: undefined,
      reviewPage: undefined,
    }));
  }

  function removeFilter(key) {
    changeFilter(key, undefined);
  }

  function changeReviewPage(nextPage) {
    setParams(updateParams(params, { reviewPage: nextPage === 1 ? undefined : nextPage }));
    scrollToReviews();
  }

  function changeReviewPageSize(nextSize) {
    setParams(updateParams(params, {
      reviewPageSize: nextSize === 10 ? undefined : nextSize,
      reviewPage: undefined,
    }));
  }

  if (error && !data) {
    if (error.status === 404) {
      return (
        <div className="page-shell page-shell--narrow">
          <EmptyState
            title="Product not found"
            message="This product may not exist in the catalog, or it has no reviews to analyze."
            action={<Link to="/" className="button button--primary">Back to search</Link>}
          />
        </div>
      );
    }
    return (
      <div className="page-shell page-shell--narrow">
        <ErrorState
          title="This product could not be loaded"
          message={error.message}
          onRetry={retry}
        />
        <p className="center"><Link to="/" className="link-button">Back to search</Link></p>
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="page-shell">
        <div className="breadcrumb">
          <Link to={backToSearch(params)} className="breadcrumb__link">
            <ArrowLeft size={15} aria-hidden="true" />
            Back to results
          </Link>
        </div>
        <AnalysisSkeleton />
      </div>
    );
  }

  if (!product || !analysis) return null;

  const filtered = analysis.matchingReviewCount !== product.overall.reviewCount;
  const reviewPagination = reviewsState.data?.pagination;

  return (
    <div className="page-shell product-page">
      <div className="breadcrumb">
        <Link to={backToSearch(params)} className="breadcrumb__link">
          <ArrowLeft size={15} aria-hidden="true" />
          Back to results
        </Link>
      </div>

      <header className="product-hero">
        <div className="product-hero__main">
          <div className="product-hero__chips">
            <span className="chip chip--category">{product.categoryLabel}</span>
            {product.listingCount > 1 && (
              <span className="chip chip--quiet">
                <Layers size={13} aria-hidden="true" />
                {product.listingCount} listings combined
              </span>
            )}
            <span className="chip chip--quiet">
              <CalendarRange size={13} aria-hidden="true" />
              {formatDateRange(product.firstReviewDate, product.lastReviewDate)}
            </span>
          </div>
          <h1 className="product-hero__title">{product.name}</h1>
          <p className="product-hero__meta">
            <span>{formatNumber(product.overall.reviewCount)} total {pluralize(product.overall.reviewCount, 'review')}</span>
            <span aria-hidden="true">·</span>
            <span>{product.overall.marketplaceCount} {pluralize(product.overall.marketplaceCount, 'marketplace')}</span>
            <span aria-hidden="true">·</span>
            <span>{formatRating(product.overall.avgRating)} overall</span>
          </p>
        </div>
        {meta && (
          <div className="product-hero__aside">
            <Sparkles size={16} aria-hidden="true" />
            <span>Analysis over a fixed review corpus</span>
          </div>
        )}
      </header>

      {refreshing && <LoadingBar />}

      <div className="product-layout">
        <FilterPanel
          filters={filters}
          onChange={changeFilter}
          onReset={resetFilters}
          marketplaces={meta?.data.marketplaces || []}
          showCategory={false}
          idPrefix="analysis-filters"
          resultCount={analysis.matchingReviewCount}
        />

        <div className="product-content">
          <div className="scope-banner">
            <div>
              <strong>{filtered ? 'Filtered view' : 'All reviews'}</strong>
              <p>
                {filtered
                  ? `Showing ${formatNumber(analysis.matchingReviewCount)} of ${formatNumber(product.overall.reviewCount)} reviews. Rating and sentiment stats below use only the matching reviews.`
                  : `Analyzing all ${formatNumber(product.overall.reviewCount)} reviews for this product.`}
              </p>
            </div>
            {filtered && (
              <button type="button" className="button button--secondary button--small" onClick={resetFilters}>
                <SlidersHorizontal size={15} aria-hidden="true" />
                Show all reviews
              </button>
            )}
          </div>

          <ActiveFilters filters={data.filters} onRemove={removeFilter} onClearAll={resetFilters} />

          <p className="sr-only" aria-live="polite" id="analysis-announcement" />

          {analysis.notes.map((note) => (
            <p className="inline-note" key={note}>{note}</p>
          ))}

          <div className="stat-grid">
            <StatCard
              label="Matching reviews"
              value={formatNumber(analysis.matchingReviewCount)}
              detail={filtered ? `of ${formatNumber(product.overall.reviewCount)} total` : 'all reviews'}
              icon={MessageSquareText}
            />
            <StatCard
              label="Average rating"
              value={analysis.avgRating === null ? 'No rating' : `${analysis.avgRating.toFixed(2)} / 5`}
              detail={
                analysis.ratedCount > 0
                  ? `${formatNumber(analysis.ratedCount)} rated · ${formatNumber(analysis.missingRatingCount)} without a rating`
                  : 'No matching reviews include a rating'
              }
              icon={Star}
            />
            <StatCard
              label="Positive sentiment"
              value={formatPercent(analysis.sentiment.positive.percent)}
              detail={`${formatNumber(analysis.sentiment.positive.count)} of ${formatNumber(analysis.matchingReviewCount)} matching reviews`}
              icon={TrendingUp}
              tone="positive"
            />
            <StatCard
              label="Marketplaces"
              value={formatNumber(analysis.marketplaceResults.length)}
              detail="with matching reviews"
              icon={Store}
            />
          </div>

          {!analysis.hasMatchingReviews ? (
            <EmptyState
              title="No reviews match these filters"
              message={`Clear the filters to analyze all ${formatNumber(product.overall.reviewCount)} reviews for this product.`}
              action={<button type="button" className="button button--secondary button--small" onClick={resetFilters}>Reset filters</button>}
            />
          ) : (
            <>
              <div className="analysis-columns">
                <section className="panel" aria-labelledby="sentiment-heading">
                  <div className="panel__head">
                    <div>
                      <span className="eyebrow">Sentiment</span>
                      <h2 id="sentiment-heading">How customers feel</h2>
                    </div>
                  </div>
                  <SentimentBar sentiment={analysis.sentiment} />
                  <p className="panel__note">
                    Percentages use all {formatNumber(analysis.matchingReviewCount)} matching reviews. Sentiment labels are precomputed.
                  </p>
                </section>

                <section className="panel" aria-labelledby="ratings-heading">
                  <div className="panel__head">
                    <div>
                      <span className="eyebrow">Ratings</span>
                      <h2 id="ratings-heading">Star distribution</h2>
                    </div>
                  </div>
                  <RatingDistribution
                    distribution={analysis.ratingDistribution}
                    ratedCount={analysis.ratedCount}
                    missingRatingCount={analysis.missingRatingCount}
                  />
                </section>
              </div>

              <MarketplaceTable rows={analysis.marketplaceResults} />

              <section className="panel" aria-labelledby="examples-heading">
                <div className="panel__head">
                  <div>
                    <span className="eyebrow">Evidence</span>
                    <h2 id="examples-heading">In their words</h2>
                  </div>
                  <span className="muted">One recent example per sentiment</span>
                </div>
                {analysis.examples.length > 0 ? (
                  <div className="review-list review-list--examples">
                    {analysis.examples.map((review, index) => (
                      <ReviewCard key={`${review.marketplace.key}-${review.date}-${index}`} review={review} />
                    ))}
                  </div>
                ) : (
                  <p className="panel__note">No review text is available for this scope.</p>
                )}
              </section>
            </>
          )}

          <ComparisonPanel comparison={analysis.comparison} />

          <section className="panel reviews-panel" aria-labelledby="reviews-heading" ref={reviewsRef} id="reviews">
            <div className="panel__head">
              <div>
                <span className="eyebrow">Source reviews</span>
                <h2 id="reviews-heading">Reviews</h2>
                <p className="panel__subhead">
                  {reviewsState.data
                    ? `${formatNumber(reviewsState.data.pagination.totalItems)} ${pluralize(reviewsState.data.pagination.totalItems, 'review')} match the active filters`
                    : 'Loading reviews…'}
                </p>
              </div>
              <label className="inline-field">
                <span className="inline-field__label">Per page</span>
                <select
                  className="field__select field__select--compact"
                  value={pageSize}
                  onChange={(event) => changeReviewPageSize(Number(event.target.value))}
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </label>
            </div>

            {reviewsState.refreshing && <LoadingBar />}

            {reviewsState.error && (
              <ErrorState
                compact
                title="Reviews could not be loaded"
                message={reviewsState.error.message}
                onRetry={reviewsState.retry}
              />
            )}

            {!reviewsState.error && reviewsState.loading && !reviewsState.data && <ReviewsSkeleton count={3} />}

            {!reviewsState.error && reviewsState.data && reviewsState.data.reviews.length === 0 && (
              <p className="panel__note">No reviews match the active filters.</p>
            )}

            {!reviewsState.error && reviewsState.data && reviewsState.data.reviews.length > 0 && (
              <>
                <div className="review-list">
                  {reviewsState.data.reviews.map((review, index) => (
                    <ReviewCard key={`${review.marketplace.key}-${review.date}-${index}-${review.text.slice(0, 24)}`} review={review} />
                  ))}
                </div>
                {reviewsState.data.notes.filter((note) => !note.includes('No reviews match')).map((note) => (
                  <p className="inline-note" key={note}>{note}</p>
                ))}
                <div className="results__footer">
                  <span className="results__range">
                    {reviewPagination && reviewPagination.totalItems > 0 && (
                      <>
                        Showing {formatNumber((reviewPagination.page - 1) * reviewPagination.pageSize + 1)}–
                        {formatNumber(Math.min(reviewPagination.page * reviewPagination.pageSize, reviewPagination.totalItems))}
                        {' '}of {formatNumber(reviewPagination.totalItems)}
                      </>
                    )}
                  </span>
                  <Pagination
                    pagination={reviewPagination}
                    onPageChange={changeReviewPage}
                    label="Review pages"
                  />
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
