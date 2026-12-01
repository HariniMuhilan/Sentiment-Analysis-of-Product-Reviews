import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SearchBox } from './SearchBox.jsx';
import { installFetchMock } from '../test/fixtures.js';

const suggestions = {
  suggestions: [
    { publicId: 'prd_aaaaaaaaaaaaaaaa', name: 'Samsung 55 Inch 4K Smart TV', category: 'Electronics', categoryLabel: 'Electronics', reviewCount: 85 },
    { publicId: 'prd_bbbbbbbbbbbbbbbb', name: 'TCL 65 Inch Roku TV', category: 'Electronics', categoryLabel: 'Electronics', reviewCount: 63 },
  ],
};

function Harness({ onSubmit, onSelectSuggestion }) {
  const [value, setValue] = useState('');
  return (
    <SearchBox
      value={value}
      onChange={setValue}
      onSubmit={onSubmit}
      onSelectSuggestion={onSelectSuggestion}
      id="test-search"
    />
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SearchBox', () => {
  it('shows debounced suggestions and selects one with the keyboard', async () => {
    installFetchMock({ '/api/suggest': suggestions });
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onSelectSuggestion = vi.fn();
    render(<Harness onSubmit={onSubmit} onSelectSuggestion={onSelectSuggestion} />);

    const input = screen.getByRole('combobox', { name: 'Search product names' });
    await user.type(input, 'TV');

    const option = await screen.findByRole('option', { name: /Samsung 55 Inch/ });
    expect(option).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('option', { name: /Samsung 55 Inch/ })).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{Enter}');
    expect(onSelectSuggestion).toHaveBeenCalledWith(
      expect.objectContaining({ publicId: 'prd_aaaaaaaaaaaaaaaa', name: 'Samsung 55 Inch 4K Smart TV' }),
    );
    expect(onSubmit).not.toHaveBeenCalled();
    await waitFor(() => expect(input).toHaveValue('Samsung 55 Inch 4K Smart TV'));
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes suggestions with Escape and clears the field', async () => {
    installFetchMock({ '/api/suggest': suggestions });
    const user = userEvent.setup();
    render(<Harness onSubmit={() => {}} />);
    const input = screen.getByRole('combobox', { name: 'Search product names' });
    await user.type(input, 'TV');
    await screen.findByRole('option', { name: /Samsung 55 Inch/ });
    await user.keyboard('{Escape}');
    expect(input).toHaveAttribute('aria-expanded', 'false');

    await user.type(input, 'samsung');
    const clear = screen.getByRole('button', { name: 'Clear search' });
    await user.click(clear);
    expect(input).toHaveValue('');
  });
});
