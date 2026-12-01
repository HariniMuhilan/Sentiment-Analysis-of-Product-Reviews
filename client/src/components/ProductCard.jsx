import { ArrowUpRight, Layers, MessageSquareText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatNumber } from '../format.js';
import { RatingStars } from './RatingStars.jsx';
import { SentimentBar } from './SentimentBar.jsx';

export function ProductCard({ product, search = '' }) {
  const filtered = product.reviewCount !== product.overallReviewCount;
  const titleId = `product-${product.publicId}`;
  const linkSearch = search ? `?${search.replace(/^\?/, '')}` : '';
  return (
    <article className="product-card" aria-labelledby={titleId}>
      <div className="product-card__top">
        <span className="chip chip--category">{product.categoryLabel}</span>
        {product.listingCount > 1 && (
          <span className="chip chip--quiet" title={`${product.listingCount} catalog listings share this name`}>
            <Layers size={13} aria-hidden="true" />
            {product.listingCount} listings combined
          </span>
        )}
      </div>

      <h3 className="product-card__title" id={titleId}>
        <Link
          to={{ pathname: `/products/${product.publicId}`, search: linkSearch }}
          className="product-card__link"
        >
          {product.name}
        </Link>
      </h3>

      <div className="product-card__metrics">
        <div className="product-card__metric">
          <span className="product-card__metric-label">
            <MessageSquareText size={14} aria-hidden="true" />
            {filtered ? 'Matching reviews' : 'Reviews'}
          </span>
          <span className="product-card__metric-value">{formatNumber(product.reviewCount)}</span>
          {filtered && (
            <span className="product-card__metric-sub">of {formatNumber(product.overallReviewCount)} total</span>
          )}
        </div>
        <div className="product-card__metric">
          <span className="product-card__metric-label">Average rating</span>
          <RatingStars rating={product.avgRating} />
          {product.missingRatingCount > 0 && (
            <span className="product-card__metric-sub">
              {formatNumber(product.missingRatingCount)} without a rating
            </span>
          )}
        </div>
      </div>

      <div className="product-card__sentiment">
        <div className="product-card__section-label">Sentiment</div>
        <SentimentBar sentiment={product.sentiment} compact />
      </div>

      <div className="product-card__marketplaces">
        <div className="product-card__section-label">Marketplace coverage</div>
        {product.marketplaces.length > 0 ? (
          <ul className="marketplace-chips" aria-label="Marketplace coverage">
            {product.marketplaces.map((marketplace) => (
              <li key={marketplace.key} className="chip chip--marketplace">
                <span>{marketplace.label}</span>
                <span className="chip__count">{formatNumber(marketplace.reviewCount)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="product-card__missing">No marketplace coverage in this scope.</p>
        )}
      </div>

      <div className="product-card__footer">
        <Link
          to={{ pathname: `/products/${product.publicId}`, search: linkSearch }}
          className="button button--secondary button--small"
          aria-label={`View analysis for ${product.name}`}
        >
          View analysis
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
