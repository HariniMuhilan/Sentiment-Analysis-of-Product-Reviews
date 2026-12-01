import { useEffect, useState } from 'react';
import { BarChart3, LoaderCircle } from 'lucide-react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AboutDialog, Footer, Header } from './components/Layout.jsx';
import { ErrorState } from './components/Feedback.jsx';
import { useData } from './data.jsx';
import { ProductPage } from './pages/ProductPage.jsx';
import { SearchPage } from './pages/SearchPage.jsx';

function useScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);
}

function BootScreen() {
  return (
    <div className="boot-screen" role="status">
      <span className="brand__mark brand__mark--large" aria-hidden="true"><BarChart3 size={30} /></span>
      <h1>Sentiment Explorer</h1>
      <p>Connecting to the review catalog…</p>
      <LoaderCircle className="spin" size={22} aria-hidden="true" />
    </div>
  );
}

function NotFound() {
  return (
    <div className="page-shell page-shell--narrow">
      <div className="state-card state-card--empty">
        <h2>Page not found</h2>
        <p>The page you requested does not exist.</p>
        <a href="/" className="button button--primary">Back to search</a>
      </div>
    </div>
  );
}

export function App() {
  const { meta, loading, error, reload } = useData();
  const [aboutOpen, setAboutOpen] = useState(false);
  useScrollToTop();

  if (loading && !meta) return <BootScreen />;

  if (error && !meta) {
    return (
      <div className="boot-screen boot-screen--error">
        <h1>Sentiment Explorer is unavailable</h1>
        <ErrorState
          title="The review catalog could not be reached"
          message={error.message}
          onRetry={reload}
        />
      </div>
    );
  }

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <Header meta={meta} onAbout={() => setAboutOpen(true)} />
      <main id="main-content" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<SearchPage />} />
          <Route path="/products/:publicId" element={<ProductPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer onAbout={() => setAboutOpen(true)} />
      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} meta={meta} />
    </>
  );
}
