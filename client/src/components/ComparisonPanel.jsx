import { CircleCheck, TriangleAlert } from 'lucide-react';
import {
  formatEffect,
  formatInterval,
  formatNumber,
  formatPercent,
  formatPp,
  formatPValue,
} from '../format.js';

function SampleTable({ marketplaces, threshold }) {
  return (
    <div className="comparison-samples">
      <p className="table-scroll__hint">Scroll sideways to see all columns.</p>
      <div className="table-scroll">
        <table className="data-table">
          <caption>Marketplace samples used for comparison</caption>
          <thead>
            <tr>
              <th scope="col">Marketplace</th>
              <th scope="col">Reviews</th>
              <th scope="col">Positive share</th>
              <th scope="col">Sample status</th>
            </tr>
          </thead>
          <tbody>
            {marketplaces.map((marketplace) => (
              <tr key={marketplace.key}>
                <th scope="row">{marketplace.label}</th>
                <td>{formatNumber(marketplace.reviewCount)}</td>
                <td>{formatPercent(marketplace.positiveRate === null ? null : marketplace.positiveRate * 100)}</td>
                <td>
                  <span className={`status-badge ${marketplace.qualifies ? 'status-badge--ok' : 'status-badge--warn'}`}>
                    {marketplace.qualifies ? (
                      <><CircleCheck size={14} aria-hidden="true" /> Meets {threshold} minimum</>
                    ) : (
                      <><TriangleAlert size={14} aria-hidden="true" /> Below {threshold} minimum</>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ComparisonPanel({ comparison }) {
  if (!comparison) return null;
  const { marketplaces, pairwise, available, threshold, summary, reason, method } = comparison;

  return (
    <section className="panel comparison" aria-labelledby="comparison-heading">
      <div className="panel__head">
        <div>
          <span className="eyebrow">Cross-marketplace</span>
          <h2 id="comparison-heading">Marketplace comparison</h2>
        </div>
        <span className={`status-badge ${available ? 'status-badge--ok' : 'status-badge--neutral'}`}>
          {available ? `${comparison.qualifyingMarketplaceCount} comparable` : 'Not available'}
        </span>
      </div>

      <p className="comparison__summary">{summary}</p>
      <p className="comparison__scope">
        Compares the share of positive reviews. Uses all reviews for this product, independent of the filters above.
      </p>

      {marketplaces.length > 0 && <SampleTable marketplaces={marketplaces} threshold={threshold} />}

      {available && pairwise.length > 0 && (
        <div className="comparison__pairs">
          {pairwise.map((pair) => {
            const aWins = pair.higher === pair.marketplaceA.key;
            return (
              <article
                className={`comparison-card ${pair.significant ? 'comparison-card--significant' : ''}`.trim()}
                key={`${pair.marketplaceA.key}-${pair.marketplaceB.key}`}
              >
                <div className="comparison-card__head">
                  <h3>
                    {pair.marketplaceA.label} <span className="muted">vs</span> {pair.marketplaceB.label}
                  </h3>
                  <span className={`status-badge ${pair.significant ? 'status-badge--ok' : 'status-badge--neutral'}`}>
                    {pair.significant ? 'Statistically significant' : 'Not statistically significant'}
                  </span>
                </div>

                <div className="comparison-card__rates">
                  <div className="comparison-rate">
                    <span className="comparison-rate__label">{pair.marketplaceA.label}</span>
                    <strong className="comparison-rate__value">
                      {formatPercent(pair.marketplaceA.positiveRate * 100)}
                    </strong>
                    <span className="comparison-rate__meta">
                      {formatNumber(pair.marketplaceA.sampleSize)} reviews
                    </span>
                  </div>
                  <div className="comparison-rate">
                    <span className="comparison-rate__label">{pair.marketplaceB.label}</span>
                    <strong className="comparison-rate__value">
                      {formatPercent(pair.marketplaceB.positiveRate * 100)}
                    </strong>
                    <span className="comparison-rate__meta">
                      {formatNumber(pair.marketplaceB.sampleSize)} reviews
                    </span>
                  </div>
                </div>

                <dl className="comparison-card__stats">
                  <div>
                    <dt>Difference</dt>
                    <dd>{formatPp(pair.differencePp)}</dd>
                  </div>
                  <div>
                    <dt>95% confidence interval</dt>
                    <dd>{formatInterval(pair.ciLowPp, pair.ciHighPp)}</dd>
                  </div>
                  <div>
                    <dt>p-value</dt>
                    <dd>{formatPValue(pair.pValue)}</dd>
                  </div>
                  <div>
                    <dt>Effect size (Cohen’s h)</dt>
                    <dd>
                      {formatEffect(pair.effectSize)}
                      {pair.effectMagnitude && <span className="muted"> · {pair.effectMagnitude}</span>}
                    </dd>
                  </div>
                </dl>

                <p className="comparison-card__read">
                  {pair.significant && pair.higher
                    ? `${aWins ? pair.marketplaceA.label : pair.marketplaceB.label} has a higher positive share in this sample.`
                    : pair.significant
                      ? 'The positive shares differ in this sample.'
                      : 'The observed difference is within what could occur by chance in this sample.'}
                </p>
              </article>
            );
          })}
        </div>
      )}

      {!available && reason && (
        <div className="callout callout--info">
          <TriangleAlert size={18} aria-hidden="true" />
          <p>{reason}</p>
        </div>
      )}

      <p className="comparison__method">{method}</p>
    </section>
  );
}
