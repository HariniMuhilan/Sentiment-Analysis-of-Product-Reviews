import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataProvider } from '../data.jsx';
import { ProductPage } from './ProductPage.jsx';
import {
  PRODUCT_ID,
  analysisResponse,
  installFetchMock,
  meta,
  reviewsResponse,
} from '../test/fixtures.js';

function renderProduct(entry = `/products/${PRODUCT_ID}`) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <DataProvider>
        <Routes>
          <Route path="/products/:publicId" element={<ProductPage />} />
        </Routes>
      </DataProvider>
    </MemoryRouter>,
  );
}

function baseRoutes(analysis = analysisResponse) {
  return {
    '/api/meta': meta,
    [`/api/products/${PRODUCT_ID}`]: analysis,
    [`/api/products/${PRODUCT_ID}/reviews`]: reviewsResponse,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ProductPage', () => {
  it('renders the analysis, marketplace breakdown, comparison, and reviews', async () => {
    installFetchMock(baseRoutes());
    renderProduct();

    expect(await screen.findByRole('heading', { level: 1, name: 'Samsung 55 Inch 4K Smart TV' })).toBeInTheDocument();
    expect(screen.getByText('0.0000')).toBeInTheDocument();
    expect(screen.getByText(/statistically significant difference/)).toBeInTheDocument();
    expect(screen.getAllByText('Best Buy').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Marketplace comparison' })).toBeInTheDocument();
    expect(screen.getAllByText('Review text for product 1. positive experience.').length).toBeGreaterThan(0);
    expect(screen.getAllByText('No rating').length).toBeGreaterThan(0);
    expect(screen.getByText(/85 reviews match the active filters/)).toBeInTheDocument();
  });

  it('re-scopes analysis and reviews when a filter changes, and paginates reviews', async () => {
    const filteredAnalysis = {
      ...analysisResponse,
      filters: {
        ...analysisResponse.filters,
        sentiment: { value: 'NEGATIVE', label: 'Negative' },
      },
      analysis: {
        ...analysisResponse.analysis,
        matchingReviewCount: 12,
        avgRating: 1.4,
        sentiment: {
          positive: { count: 0, percent: 0 },
          neutral: { count: 0, percent: 0 },
          negative: { count: 12, percent: 100 },
        },
      },
    };
    const calls = installFetchMock({
      ...baseRoutes(),
      [`/api/products/${PRODUCT_ID}`]: (url) => (
        url.searchParams.get('sentiment') === 'NEGATIVE' ? filteredAnalysis : analysisResponse
      ),
    });
    const user = userEvent.setup();
    renderProduct();
    await screen.findByRole('heading', { level: 1, name: 'Samsung 55 Inch 4K Smart TV' });

    await user.selectOptions(screen.getByLabelText('Sentiment'), 'NEGATIVE');

    await waitFor(() => {
      expect(calls.some((url) => (
        url.pathname === `/api/products/${PRODUCT_ID}`
        && url.searchParams.get('sentiment') === 'NEGATIVE'
      ))).toBe(true);
    });
    expect(await screen.findByRole('button', { name: 'Show all reviews' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Page 2' }));
    await waitFor(() => {
      expect(calls.some((url) => (
        url.pathname === `/api/products/${PRODUCT_ID}/reviews`
        && url.searchParams.get('page') === '2'
        && url.searchParams.get('sentiment') === 'NEGATIVE'
      ))).toBe(true);
    });
  });

  it('explains why a comparison is unavailable instead of showing zeros', async () => {
    const unavailable = {
      ...analysisResponse,
      analysis: {
        ...analysisResponse.analysis,
        comparison: {
          ...analysisResponse.analysis.comparison,
          available: false,
          qualifyingMarketplaceCount: 0,
          pairwise: [],
          significantPairCount: 0,
          summary: 'At least 30 reviews per marketplace are required for inferential comparison. 0 of 3 marketplaces meet that threshold.',
          reason: 'At least 30 reviews per marketplace are required for inferential comparison. 0 of 3 marketplaces meet that threshold.',
          marketplaces: analysisResponse.analysis.comparison.marketplaces.map((marketplace) => ({
            ...marketplace,
            qualifies: false,
          })),
        },
      },
    };
    installFetchMock(baseRoutes(unavailable));
    renderProduct();
    await screen.findByRole('heading', { level: 1, name: 'Samsung 55 Inch 4K Smart TV' });
    expect(screen.getByText('Not available')).toBeInTheDocument();
    expect(screen.getAllByText(/At least 30 reviews per marketplace/).length).toBeGreaterThan(0);
    expect(screen.queryByText('p-value')).not.toBeInTheDocument();
  });
});
