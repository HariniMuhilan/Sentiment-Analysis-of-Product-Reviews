import { formatNumber, formatPercent } from '../format.js';

export function RatingDistribution({ distribution, ratedCount, missingRatingCount }) {
  const label = ratedCount > 0
    ? `Rating distribution for ${formatNumber(ratedCount)} rated reviews.`
    : 'No rated reviews in this scope.';
  return (
    <div className="rating-distribution">
      <div className="rating-distribution__chart" role="img" aria-label={label}>
        {distribution.map((item) => {
          const width = item.percent === null ? 0 : Math.max(item.percent, item.count > 0 ? 2 : 0);
          return (
            <div key={item.rating} className="rating-distribution__row">
              <span className="rating-distribution__label">{item.rating} star</span>
              <span className="rating-distribution__track">
                <span
                  className="rating-distribution__fill"
                  style={{ width: `${width}%` }}
                />
              </span>
              <span className="rating-distribution__count">
                {formatNumber(item.count)}
                <span className="rating-distribution__percent">{formatPercent(item.percent)}</span>
              </span>
            </div>
          );
        })}
      </div>
      <p className="rating-distribution__note">
        {ratedCount > 0
          ? `${formatNumber(ratedCount)} rated ${ratedCount === 1 ? 'review' : 'reviews'}`
          : 'No rated reviews in this scope'}
        {missingRatingCount > 0 && ` · ${formatNumber(missingRatingCount)} without a rating`}
      </p>
    </div>
  );
}
