import { useEffect, useRef } from 'react';
import {
  BarChart3,
  Database,
  Info,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { formatCompact, formatDate } from '../format.js';

export function Header({ meta, onAbout }) {
  return (
    <header className="site-header">
      <div className="site-header__inner">
        <NavLink to="/" className="brand" aria-label="Sentiment Explorer home">
          <span className="brand__mark" aria-hidden="true"><BarChart3 size={21} /></span>
          <span className="brand__text">
            <span className="brand__name">Sentiment Explorer</span>
            <span className="brand__tagline">Product review intelligence</span>
          </span>
        </NavLink>
        <nav className="site-nav" aria-label="Main navigation">
          <NavLink to="/" end className={({ isActive }) => `site-nav__link ${isActive ? 'is-active' : ''}`.trim()}>
            Explore products
          </NavLink>
          <button type="button" className="site-nav__link site-nav__button" onClick={onAbout}>
            <Info size={15} aria-hidden="true" />
            About the data
          </button>
        </nav>
        {meta && (
          <span className="header-stat" title="Reviews available in the catalog">
            <Sparkles size={14} aria-hidden="true" />
            {formatCompact(meta.data.mappedReviews)} reviews
          </span>
        )}
        {meta?.source?.isDemo && (
          <span className="header-stat header-stat--demo" title="The bundled reviews are synthetic examples, not real customer feedback.">
            Synthetic demo data
          </span>
        )}
      </div>
    </header>
  );
}

export function Footer({ onAbout }) {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div className="site-footer__brand">
          <ShieldCheck size={18} aria-hidden="true" />
          <span>Read-only review data</span>
        </div>
        <p>
          Sentiment labels are precomputed. Comparisons describe this sample and require at least 30 reviews per marketplace.
        </p>
        <button type="button" className="link-button" onClick={onAbout}>
          About the data
        </button>
      </div>
    </footer>
  );
}

export function AboutDialog({ open, onClose, meta }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        className="modal__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-dialog-title"
        ref={dialogRef}
      >
        <div className="modal__head">
          <div>
            <span className="eyebrow">Data notes</span>
            <h2 id="about-dialog-title">About the data</h2>
          </div>
          <button ref={closeRef} type="button" className="icon-button" onClick={onClose} aria-label="Close data notes">
            <X size={19} aria-hidden="true" />
          </button>
        </div>

        {meta ? (
          <div className="modal__body">
            <p className="modal__lede">
              Sentiment Explorer searches a fixed, read-only review corpus. It is an analysis tool, not a live marketplace feed.
            </p>

            <div className="about-stats">
              <div>
                <strong>{formatCompact(meta.data.mappedReviews)}</strong>
                <span>reviews indexed</span>
              </div>
              <div>
                <strong>{formatCompact(meta.data.totalProducts)}</strong>
                <span>product groups</span>
              </div>
              <div>
                <strong>{meta.data.marketplaces.length}</strong>
                <span>marketplaces with data</span>
              </div>
            </div>

            <section aria-labelledby="about-marketplaces">
              <h3 id="about-marketplaces">Marketplace coverage</h3>
              <ul className="about-list">
                {meta.data.marketplaces.map((marketplace) => (
                  <li key={marketplace.key}>
                    <span>{marketplace.label}</span>
                    <span>{formatCompact(marketplace.reviewCount)} reviews</span>
                  </li>
                ))}
              </ul>
              <p className="muted">
                Marketplace labels group dataset versions and partitions under the marketplace name. Marketplaces without review data are omitted.
              </p>
            </section>

            <section aria-labelledby="about-notes">
              <h3 id="about-notes">Things to keep in mind</h3>
              <ul className="about-notes">
                {meta.data.dataNotes.map((note) => <li key={note}>{note}</li>)}
              </ul>
            </section>

            <div className="about-callout">
              <Database size={18} aria-hidden="true" />
              <div>
                <strong>Read-only by design</strong>
                <p>
                  The source database is opened in read-only, query-only mode. Review text is never sent to external services.
                  {meta.cache?.builtAt && ` The local search index was built ${formatDate(meta.cache.builtAt)}.`}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <p className="modal__body">Data notes are unavailable.</p>
        )}
      </div>
    </div>
  );
}
