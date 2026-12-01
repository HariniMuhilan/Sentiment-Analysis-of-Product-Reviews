import { useRef, useState } from 'react';
import { CornerDownLeft, LoaderCircle, Search, X } from 'lucide-react';
import { formatNumber } from '../format.js';
import { useSuggestions } from '../hooks.js';

export function SearchBox({
  value,
  onChange,
  onSubmit,
  onSelectSuggestion,
  marketplace,
  category,
  id = 'product-search',
  placeholder = 'Search by product name…',
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapperRef = useRef(null);
  const inputRef = useRef(null);
  const { items, pending, error } = useSuggestions({
    q: value,
    marketplace,
    category,
    enabled: open,
  });
  const listId = `${id}-suggestions`;
  const showPanel = open && value.trim().length >= 2;

  function handleChange(event) {
    onChange(event.target.value);
    setOpen(true);
    setActiveIndex(-1);
  }

  function selectSuggestion(item) {
    onChange(item.name);
    setOpen(false);
    setActiveIndex(-1);
    if (onSelectSuggestion) {
      onSelectSuggestion(item);
    } else {
      onSubmit(item.name);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    setOpen(false);
    setActiveIndex(-1);
    onSubmit(value);
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!showPanel) {
        setOpen(true);
        return;
      }
      if (items.length === 0) return;
      setActiveIndex((index) => (index + 1) % items.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!showPanel || items.length === 0) return;
      setActiveIndex((index) => (index <= 0 ? items.length - 1 : index - 1));
      return;
    }
    if (event.key === 'Enter' && showPanel && activeIndex >= 0 && items[activeIndex]) {
      event.preventDefault();
      selectSuggestion(items[activeIndex]);
    }
  }

  function handleBlur(event) {
    if (!wrapperRef.current?.contains(event.relatedTarget)) {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  function clear() {
    onChange('');
    setOpen(false);
    setActiveIndex(-1);
    onSubmit('');
    inputRef.current?.focus();
  }

  return (
    <form className="searchbox" role="search" onSubmit={handleSubmit} ref={wrapperRef} onBlur={handleBlur}>
      <div className="searchbox__field">
        <Search className="searchbox__icon" size={21} aria-hidden="true" />
        <input
          ref={inputRef}
          id={id}
          className="searchbox__input"
          type="search"
          value={value}
          onChange={handleChange}
          onFocus={() => { if (value.trim().length >= 2) setOpen(true); }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          maxLength={120}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-activedescendant={activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined}
          aria-label="Search product names"
        />
        {value && (
          <button type="button" className="searchbox__clear" onClick={clear} aria-label="Clear search">
            <X size={17} aria-hidden="true" />
          </button>
        )}
        <button type="submit" className="button button--primary searchbox__submit">
          <Search size={17} aria-hidden="true" />
          <span>Search</span>
        </button>
      </div>

      {showPanel && (
        <div className="searchbox__panel" id={listId} role="listbox" aria-label="Product name suggestions">
          <div className="searchbox__panel-head">
            <span>Product names</span>
            {pending && <LoaderCircle className="spin" size={15} aria-label="Loading suggestions" />}
          </div>
          {error && (
            <p className="searchbox__status searchbox__status--error">
              Suggestions are unavailable right now. You can still press Search.
            </p>
          )}
          {!error && !pending && items.length === 0 && (
            <p className="searchbox__status">No product names found. Try a different word.</p>
          )}
          {!error && items.length > 0 && (
            <ul className="searchbox__list">
              {items.map((item, index) => (
                <li key={item.publicId}>
                  <button
                    type="button"
                    id={`${id}-option-${index}`}
                    className={`searchbox__option ${index === activeIndex ? 'is-active' : ''}`.trim()}
                    role="option"
                    aria-selected={index === activeIndex}
                    tabIndex={-1}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => selectSuggestion(item)}
                  >
                    <span className="searchbox__option-main">
                      <span className="searchbox__option-name">{item.name}</span>
                      <span className="searchbox__option-meta">
                        {item.categoryLabel} · {formatNumber(item.reviewCount)} reviews
                      </span>
                    </span>
                    <CornerDownLeft size={15} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
