import { CalendarDays, Frown, Meh, Smile, ThumbsUp } from 'lucide-react';
import { formatDate, formatNumber } from '../format.js';
import { RatingStars } from './RatingStars.jsx';

const SENTIMENT_ICONS = {
  POSITIVE: Smile,
  NEUTRAL: Meh,
  NEGATIVE: Frown,
};

export function SentimentBadge({ sentiment, label }) {
  const Icon = SENTIMENT_ICONS[sentiment] || Meh;
  const text = label || (sentiment === 'POSITIVE' ? 'Positive' : sentiment === 'NEGATIVE' ? 'Negative' : 'Neutral');
  return (
    <span className={`sentiment-badge sentiment-badge--${sentiment?.toLowerCase() || 'neutral'}`}>
      <Icon size={14} aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}

export function ReviewCard({ review }) {
  return (
    <article className="review-card">
      <div className="review-card__head">
        <div className="review-card__meta">
          <SentimentBadge sentiment={review.sentiment} label={review.sentimentLabel} />
          <span className="review-card__marketplace">{review.marketplace.label}</span>
          <span className="review-card__date">
            <CalendarDays size={13} aria-hidden="true" />
            {formatDate(review.date)}
          </span>
        </div>
        <RatingStars rating={review.rating} size={14} />
      </div>
      {review.headline && <h3 className="review-card__headline">{review.headline}</h3>}
      <p className="review-card__text">{review.text}</p>
    </article>
  );
}

export function MarketplaceTable({ rows, title = 'Results by marketplace' }) {
  if (!rows?.length) return null;
  return (
    <div className="panel marketplace-table">
      <div className="panel__head">
        <div>
          <span className="eyebrow">Breakdown</span>
          <h2>{title}</h2>
        </div>
      </div>
      <p className="table-scroll__hint">Scroll sideways to see all columns.</p>
      <div className="table-scroll">
        <table className="data-table">
          <caption className="sr-only">
            Review counts, average ratings, and sentiment percentages by marketplace.
          </caption>
          <thead>
            <tr>
              <th scope="col">Marketplace</th>
              <th scope="col">Reviews</th>
              <th scope="col">Average rating</th>
              <th scope="col">Positive</th>
              <th scope="col">Neutral</th>
              <th scope="col">Negative</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.label}</th>
                <td>{formatNumber(row.reviewCount)}</td>
                <td>{row.avgRating === null ? <span className="muted">No rated reviews</span> : `${row.avgRating.toFixed(2)} / 5`}</td>
                <td>
                  <span className="cell-sentiment cell-sentiment--positive">
                    {formatNumber(row.positiveCount)} <span className="muted">({formatNumber(row.positivePercent ?? 0)}%)</span>
                  </span>
                </td>
                <td>
                  <span className="cell-sentiment cell-sentiment--neutral">
                    {formatNumber(row.neutralCount)} <span className="muted">({formatNumber(row.neutralPercent ?? 0)}%)</span>
                  </span>
                </td>
                <td>
                  <span className="cell-sentiment cell-sentiment--negative">
                    {formatNumber(row.negativeCount)} <span className="muted">({formatNumber(row.negativePercent ?? 0)}%)</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="table-note">
        <ThumbsUp size={14} aria-hidden="true" />
        Percentages use reviews with a sentiment label. Ratings exclude reviews without a rating.
      </p>
    </div>
  );
}
