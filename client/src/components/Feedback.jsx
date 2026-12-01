import { AlertTriangle, LoaderCircle, PackageSearch, RefreshCw } from 'lucide-react';

export function Spinner({ label = 'Loading' }) {
  return (
    <span className="spinner" role="status">
      <LoaderCircle className="spin" size={18} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function LoadingBar() {
  return (
    <div className="loading-bar" role="status">
      <span className="loading-bar__track"><span className="loading-bar__fill" /></span>
      <span className="sr-only">Updating results</span>
    </div>
  );
}

export function ProductGridSkeleton({ count = 6 }) {
  return (
    <div className="product-grid" aria-busy="true" aria-label="Loading products">
      {Array.from({ length: count }, (_, index) => (
        <div className="product-card skeleton-card" key={index}>
          <span className="skeleton skeleton--chip" />
          <span className="skeleton skeleton--title" />
          <span className="skeleton skeleton--title skeleton--short" />
          <div className="skeleton-card__row">
            <span className="skeleton skeleton--metric" />
            <span className="skeleton skeleton--metric" />
          </div>
          <span className="skeleton skeleton--bar" />
          <span className="skeleton skeleton--bar skeleton--short" />
        </div>
      ))}
    </div>
  );
}

export function AnalysisSkeleton() {
  return (
    <div className="analysis-skeleton" aria-busy="true" aria-label="Loading product analysis">
      <span className="skeleton skeleton--title" />
      <div className="stat-grid">
        {Array.from({ length: 4 }, (_, index) => (
          <span className="skeleton skeleton--stat" key={index} />
        ))}
      </div>
      <div className="analysis-skeleton__columns">
        <span className="skeleton skeleton--panel" />
        <span className="skeleton skeleton--panel" />
      </div>
    </div>
  );
}

export function ReviewsSkeleton({ count = 3 }) {
  return (
    <div className="reviews-skeleton" aria-busy="true" aria-label="Loading reviews">
      {Array.from({ length: count }, (_, index) => (
        <div className="review-skeleton" key={index}>
          <span className="skeleton skeleton--chip" />
          <span className="skeleton skeleton--title skeleton--short" />
          <span className="skeleton skeleton--line" />
          <span className="skeleton skeleton--line" />
          <span className="skeleton skeleton--line skeleton--short" />
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', message, onRetry, compact = false }) {
  return (
    <div className={`state-card state-card--error ${compact ? 'state-card--compact' : ''}`.trim()} role="alert">
      <span className="state-card__icon" aria-hidden="true"><AlertTriangle size={24} /></span>
      <div className="state-card__body">
        <h3>{title}</h3>
        <p>{message || 'Please try again in a moment.'}</p>
        {onRetry && (
          <button type="button" className="button button--secondary button--small" onClick={onRetry}>
            <RefreshCw size={15} aria-hidden="true" />
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ title, message, action, icon: Icon = PackageSearch }) {
  return (
    <div className="state-card state-card--empty">
      <span className="state-card__icon" aria-hidden="true"><Icon size={26} /></span>
      <div className="state-card__body">
        <h3>{title}</h3>
        <p>{message}</p>
        {action && <div className="state-card__action">{action}</div>}
      </div>
    </div>
  );
}
