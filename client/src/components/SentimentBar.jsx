import { formatNumber, formatPercent } from '../format.js';

const ORDER = [
  { key: 'positive', label: 'Positive', glyph: '▲' },
  { key: 'neutral', label: 'Neutral', glyph: '●' },
  { key: 'negative', label: 'Negative', glyph: '▼' },
];

export function SentimentBar({ sentiment, compact = false, showLegend = true }) {
  const total = ORDER.reduce((sum, item) => sum + (sentiment?.[item.key]?.count || 0), 0);
  const summary = ORDER
    .map((item) => {
      const value = sentiment?.[item.key] || { count: 0, percent: null };
      return `${item.label}: ${formatNumber(value.count)} (${formatPercent(value.percent)})`;
    })
    .join(', ');

  return (
    <div className={`sentiment ${compact ? 'sentiment--compact' : ''}`.trim()}>
      <div
        className="sentiment__bar"
        role="img"
        aria-label={total > 0 ? `Sentiment distribution. ${summary}.` : 'No reviews in this scope.'}
      >
        {total > 0 ? ORDER.map((item) => {
          const value = sentiment?.[item.key] || { count: 0, percent: null };
          if (!value.count || value.percent === null) return null;
          return (
            <span
              key={item.key}
              className={`sentiment__segment sentiment__segment--${item.key}`}
              style={{ width: `${value.percent}%` }}
              title={`${item.label}: ${formatNumber(value.count)} (${formatPercent(value.percent)})`}
            />
          );
        }) : <span className="sentiment__empty" />}
      </div>
      {showLegend && (
        <ul className="sentiment__legend">
          {ORDER.map((item) => {
            const value = sentiment?.[item.key] || { count: 0, percent: null };
            return (
              <li key={item.key} className={`sentiment__legend-item sentiment__legend-item--${item.key}`}>
                <span className="sentiment__dot" aria-hidden="true">{item.glyph}</span>
                <span className="sentiment__label">{item.label}</span>
                <span className="sentiment__value">
                  {formatNumber(value.count)}
                  <span className="sentiment__percent">{formatPercent(value.percent)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
