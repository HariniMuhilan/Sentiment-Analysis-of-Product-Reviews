import { X } from 'lucide-react';

export function ActiveFilters({ filters, onRemove, onClearAll }) {
  const chips = [];
  if (filters?.marketplace) chips.push({ key: 'marketplace', label: filters.marketplace.label });
  if (filters?.category) chips.push({ key: 'category', label: filters.category.label });
  if (filters?.sentiment) chips.push({ key: 'sentiment', label: filters.sentiment.label });
  if (filters?.minRating) chips.push({ key: 'minRating', label: `${filters.minRating}+ star rating` });
  if (filters?.includeAccessories) chips.push({ key: 'includeAccessories', label: 'Accessories included' });
  if (chips.length === 0) return null;
  return (
    <div className="active-filters" aria-label="Active filters">
      <span className="active-filters__label">Active filters</span>
      <ul className="active-filters__list">
        {chips.map((chip) => (
          <li key={chip.key}>
            <button
              type="button"
              className="chip chip--active"
              onClick={() => onRemove(chip.key)}
              aria-label={`Remove filter: ${chip.label}`}
            >
              <span>{chip.label}</span>
              <X size={13} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="link-button" onClick={onClearAll}>
        Clear all
      </button>
    </div>
  );
}
