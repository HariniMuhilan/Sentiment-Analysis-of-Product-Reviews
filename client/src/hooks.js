import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

export function useDebouncedValue(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);
  return reduced;
}

function useApiResource(loader, params, { enabled = true } = {}) {
  const [state, setState] = useState({
    data: null,
    loading: enabled,
    refreshing: false,
    error: null,
  });
  const [nonce, setNonce] = useState(0);
  const loaderRef = useRef(loader);
  const paramsRef = useRef(params);
  loaderRef.current = loader;
  paramsRef.current = params;
  const key = JSON.stringify(params);

  useEffect(() => {
    if (!enabled) {
      setState({ data: null, loading: false, refreshing: false, error: null });
      return undefined;
    }
    const controller = new AbortController();
    let active = true;
    setState((previous) => ({
      ...previous,
      loading: previous.data === null,
      refreshing: previous.data !== null,
      error: null,
    }));
    loaderRef.current(paramsRef.current, controller.signal)
      .then((data) => {
        if (!active) return;
        setState({ data, loading: false, refreshing: false, error: null });
      })
      .catch((error) => {
        if (!active || error.name === 'AbortError') return;
        setState((previous) => ({
          ...previous,
          loading: false,
          refreshing: false,
          error,
        }));
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [key, enabled, nonce]);

  const retry = useCallback(() => setNonce((value) => value + 1), []);
  return { ...state, retry };
}

export function useSearchResults(params) {
  return useApiResource(
    (current, signal) => api.getSearch(current, signal),
    params,
  );
}

export function useAnalysis(publicId, filters) {
  return useApiResource(
    (current, signal) => api.getAnalysis(current.publicId, current.filters, signal),
    { publicId, filters },
    { enabled: Boolean(publicId) },
  );
}

export function useReviews(publicId, filters, page, pageSize) {
  return useApiResource(
    (current, signal) => api.getReviews(current.publicId, {
      ...current.filters,
      page: current.page,
      pageSize: current.pageSize,
    }, signal),
    { publicId, filters, page, pageSize },
    { enabled: Boolean(publicId) },
  );
}

export function useSuggestions({ q, marketplace, category, enabled = true }) {
  const debounced = useDebouncedValue(q, 220);
  const [state, setState] = useState({ items: [], loading: false, error: null });

  useEffect(() => {
    const term = debounced.trim();
    if (!enabled || term.length < 2) {
      setState({ items: [], loading: false, error: null });
      return undefined;
    }
    const controller = new AbortController();
    let active = true;
    setState((previous) => ({ ...previous, loading: true, error: null }));
    api.getSuggestions({ q: term, marketplace, category, limit: 7 }, controller.signal)
      .then((data) => {
        if (!active) return;
        setState({ items: data.suggestions || [], loading: false, error: null });
      })
      .catch((error) => {
        if (!active || error.name === 'AbortError') return;
        setState({ items: [], loading: false, error });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [debounced, marketplace, category, enabled]);

  return {
    ...state,
    pending: enabled && q.trim().length >= 2 && (state.loading || q.trim() !== debounced.trim()),
  };
}
