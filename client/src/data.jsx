import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const DataContext = createContext(null);

export function DataProvider({ children }) {
  const [state, setState] = useState({ meta: null, loading: true, error: null });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setState((previous) => ({ ...previous, loading: true, error: null }));
    api.getMeta(controller.signal)
      .then((meta) => {
        if (active) setState({ meta, loading: false, error: null });
      })
      .catch((error) => {
        if (!active || error.name === 'AbortError') return;
        setState({ meta: null, loading: false, error });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [nonce]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);
  return (
    <DataContext.Provider value={{ ...state, reload }}>
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const value = useContext(DataContext);
  if (!value) throw new Error('useData must be used inside DataProvider');
  return value;
}
