import { ChevronLeft, ChevronRight } from 'lucide-react';

function pageWindow(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  if (current <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  }
  if (current >= total - 2) {
    pages.add(total - 1);
    pages.add(total - 2);
    pages.add(total - 3);
  }
  const sorted = [...pages].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
  const result = [];
  for (let index = 0; index < sorted.length; index += 1) {
    if (index > 0 && sorted[index] - sorted[index - 1] > 1) result.push('ellipsis');
    result.push(sorted[index]);
  }
  return result;
}

export function Pagination({ pagination, onPageChange, label = 'Pagination' }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const pages = pageWindow(pagination.page, pagination.totalPages);
  return (
    <nav className="pagination" aria-label={label}>
      <button
        type="button"
        className="pagination__button pagination__button--arrow"
        onClick={() => onPageChange(pagination.page - 1)}
        disabled={!pagination.hasPrevious}
        aria-label="Previous page"
      >
        <ChevronLeft size={17} aria-hidden="true" />
        <span>Previous</span>
      </button>
      <div className="pagination__pages">
        {pages.map((page, index) => page === 'ellipsis' ? (
          <span key={`ellipsis-${index}`} className="pagination__ellipsis" aria-hidden="true">…</span>
        ) : (
          <button
            key={page}
            type="button"
            className={`pagination__button pagination__button--page ${page === pagination.page ? 'is-current' : ''}`.trim()}
            onClick={() => onPageChange(page)}
            aria-label={`Page ${page}`}
            aria-current={page === pagination.page ? 'page' : undefined}
          >
            {page}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="pagination__button pagination__button--arrow"
        onClick={() => onPageChange(pagination.page + 1)}
        disabled={!pagination.hasNext}
        aria-label="Next page"
      >
        <span>Next</span>
        <ChevronRight size={17} aria-hidden="true" />
      </button>
    </nav>
  );
}
