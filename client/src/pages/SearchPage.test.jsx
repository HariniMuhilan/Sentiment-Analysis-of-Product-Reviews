import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataProvider } from '../data.jsx';
import { SearchPage } from './SearchPage.jsx';
import {
  emptySearchResponse,
  installFetchMock,
  meta,
  searchResponse,
} from '../test/fixtures.js';

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}{location.search}</output>;
}

function renderSearch(entry = '/?q=TV') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <DataProvider>
        <SearchPage />
        <LocationProbe />
      </DataProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SearchPage', () => {
  it('renders ranked products, result counts, and accessory suppression messaging', async () => {
    installFetchMock({
      '/api/meta': meta,
      '/api/search': searchResponse,
      '/api/suggest': { suggestions: [] },
    });
    renderSearch();

    expect(await screen.findByText('Samsung 55 Inch 4K Smart TV')).toBeInTheDocument();
    expect(screen.getByText('TCL 65 Inch Roku TV')).toBeInTheDocument();
    expect(screen.getByText(/18 products/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Results for/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Include accessories' })).toBeInTheDocument();
    expect(screen.getByText(/2 listings combined/)).toBeInTheDocument();
  });

  it('applies a sentiment filter to the URL and shows the empty state', async () => {
    const calls = installFetchMock({
      '/api/meta': meta,
      '/api/search': (url) => (
        url.searchParams.get('sentiment') === 'NEGATIVE' ? emptySearchResponse : searchResponse
      ),
      '/api/suggest': { suggestions: [] },
    });
    const user = userEvent.setup();
    renderSearch();
    await screen.findByText('Samsung 55 Inch 4K Smart TV');

    await user.selectOptions(screen.getByLabelText('Sentiment'), 'NEGATIVE');

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('sentiment=NEGATIVE');
    });
    expect(await screen.findByText('No products match these filters')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove filter: Negative' })).toBeInTheDocument();
    expect(calls.some((url) => (
      url.pathname === '/api/search' && url.searchParams.get('sentiment') === 'NEGATIVE'
    ))).toBe(true);
    expect(calls.some((url) => (
      url.pathname === '/api/search' && url.searchParams.get('page') === '1'
    ))).toBe(true);
  });

  it('submits a new query and resets to the first page', async () => {
    const calls = installFetchMock({
      '/api/meta': meta,
      '/api/search': searchResponse,
      '/api/suggest': { suggestions: [] },
    });
    const user = userEvent.setup();
    renderSearch('/?q=TV&page=3');
    await screen.findByText('Samsung 55 Inch 4K Smart TV');

    const input = screen.getByRole('combobox', { name: 'Search product names' });
    await user.clear(input);
    await user.type(input, 'headphones{Enter}');

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('q=headphones');
    });
    expect(screen.getByTestId('location')).not.toHaveTextContent('page=3');
    expect(calls.some((url) => (
      url.pathname === '/api/search' && url.searchParams.get('q') === 'headphones'
    ))).toBe(true);
  });

  it('opens a selected suggestion on the product page and keeps active filters', async () => {
    installFetchMock({
      '/api/meta': meta,
      '/api/search': searchResponse,
      '/api/suggest': {
        suggestions: [{
          publicId: 'prd_aaaaaaaaaaaaaaaa',
          name: 'Samsung 55 Inch 4K Smart TV',
          category: 'Electronics',
          categoryLabel: 'Electronics',
          reviewCount: 85,
        }],
      },
    });
    const user = userEvent.setup();
    renderSearch('/?q=TV&sentiment=NEGATIVE');
    await screen.findByText('Samsung 55 Inch 4K Smart TV');

    const input = screen.getByRole('combobox', { name: 'Search product names' });
    await user.clear(input);
    await user.type(input, 'samsung');
    await user.click(await screen.findByRole('option', { name: /Samsung 55 Inch/ }));

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('/products/prd_aaaaaaaaaaaaaaaa');
    });
    expect(screen.getByTestId('location')).toHaveTextContent('sentiment=NEGATIVE');
    expect(screen.getByTestId('location')).not.toHaveTextContent('q=TV');
  });

  it('toggles accessory inclusion without crashing and updates the live region', async () => {
    const withAccessories = {
      ...searchResponse,
      query: { ...searchResponse.query, accessoriesSuppressed: false, includeAccessories: true },
      filters: { ...searchResponse.filters, includeAccessories: true },
      resultCount: 25,
      pagination: { ...searchResponse.pagination, totalItems: 25 },
      notes: [],
    };
    installFetchMock({
      '/api/meta': meta,
      '/api/search': (url) => (
        url.searchParams.get('includeAccessories') === 'true' ? withAccessories : searchResponse
      ),
      '/api/suggest': { suggestions: [] },
    });
    const user = userEvent.setup();
    renderSearch();
    await screen.findByText('Samsung 55 Inch 4K Smart TV');
    expect(document.getElementById('search-announcement')).toHaveTextContent('18 products found');
    expect(document.getElementById('search-announcement')).toHaveTextContent('accessories hidden');

    await user.click(screen.getByRole('button', { name: 'Include accessories' }));

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('includeAccessories=true');
    });
    await waitFor(() => {
      expect(document.getElementById('search-announcement')).toHaveTextContent('25 products found');
    });
    expect(document.getElementById('search-announcement')).not.toHaveTextContent('accessories hidden');
    expect(screen.getByRole('button', { name: 'Remove filter: Accessories included' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset filters' })).toBeEnabled();
  });
});
