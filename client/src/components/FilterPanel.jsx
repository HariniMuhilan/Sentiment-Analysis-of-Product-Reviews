import { useState } from 'react';
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import { formatCompact } from '../format.js';

function activeFilterCount(filters) {
  return ['marketplace', 'category', 'sentiment', 'minRating', 'includeAccessories']
    .filter((key) => filters[key]).length;
}

export function FilterPanel({
  filters,
  onChange,
  onReset,
  marketplaces = [],
  categories = [],
  showCategory = true,
  idPrefix = 'filters',
  resultCount = null,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const count = activeFilterCount(filters);
  const bodyId = `${idPrefix}-body`;
  return (
    <aside className="filter-panel" aria-labelledby={`${idPrefix}-heading`}>
      <div className="filter-panel__mobile-head">
        <button
          type="button"
          className="filter-panel__toggle"
          aria-expanded={mobileOpen}
          aria-controls={bodyId}
          onClick={() => setMobileOpen((open) => !open)}
        >
          <SlidersHorizontal size={17} aria-hidden="true" />
          <span>Filters</span>
          {count > 0 && <span className="filter-panel__count">{count}</span>}
          <ChevronDown className={mobileOpen ? 'rotate-180' : ''} size={17} aria-hidden="true" />
        </button>
      </div>

      <div className={`filter-panel__body ${mobileOpen ? 'is-open' : ''}`.trim()} id={bodyId}>
        <div className="filter-panel__head">
          <h2 id={`${idPrefix}-heading`}>Filters</h2>
          {resultCount !== null && <span className="filter-panel__result-count">{formatCompact(resultCount)} results</span>}
        </div>

        <label className="field">
          <span className="field__label">Marketplace</span>
          <select
            className="field__select"
            value={filters.marketplace || ''}
            onChange={(event) => onChange('marketplace', event.target.value)}
          >
            <option value="">All marketplaces</option>
            {marketplaces.map((marketplace) => (
              <option key={marketplace.key} value={marketplace.key}>
                {marketplace.label} ({formatCompact(marketplace.reviewCount)})
              </option>
            ))}
          </select>
        </label>

        {showCategory && (
          <label className="field">
            <span className="field__label">Category</span>
            <select
              className="field__select"
              value={filters.category || ''}
              onChange={(event) => onChange('category', event.target.value)}
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="field">
          <span className="field__label">Sentiment</span>
          <select
            className="field__select"
            value={filters.sentiment || ''}
            onChange={(event) => onChange('sentiment', event.target.value)}
          >
            <option value="">Any sentiment</option>
            <option value="POSITIVE">Positive</option>
            <option value="NEUTRAL">Neutral</option>
            <option value="NEGATIVE">Negative</option>
          </select>
        </label>

        <label className="field">
          <span className="field__label">Minimum review rating</span>
          <select
            className="field__select"
            value={filters.minRating || ''}
            onChange={(event) => onChange('minRating', event.target.value)}
          >
            <option value="">Any rating</option>
            <option value="5">5 stars</option>
            <option value="4">4+ stars</option>
            <option value="3">3+ stars</option>
            <option value="2">2+ stars</option>
            <option value="1">1+ star</option>
          </select>
        </label>

        <div className="filter-panel__actions">
          <button
            type="button"
            className="button button--ghost button--small"
            onClick={onReset}
            disabled={count === 0}
          >
            <X size={15} aria-hidden="true" />
            Reset filters
          </button>
        </div>
        <p className="filter-panel__hint">
          Filters apply to the reviews behind each product, not just the product name.
        </p>
      </div>
    </aside>
  );
}
