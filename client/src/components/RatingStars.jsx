import { Star } from 'lucide-react';

export function RatingStars({ rating, size = 15, showValue = true, className = '' }) {
  if (rating === null || rating === undefined) {
    return <span className={`rating rating--missing ${className}`.trim()}>No rating</span>;
  }
  const numeric = Number(rating);
  const filled = Math.round(numeric);
  return (
    <span
      className={`rating ${className}`.trim()}
      aria-label={`${numeric.toFixed(1)} out of 5 stars`}
    >
      <span className="rating__stars" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            size={size}
            strokeWidth={1.8}
            className={star <= filled ? 'rating__star rating__star--filled' : 'rating__star'}
            fill={star <= filled ? 'currentColor' : 'none'}
          />
        ))}
      </span>
      {showValue && <span className="rating__value">{numeric.toFixed(1)}</span>}
    </span>
  );
}
