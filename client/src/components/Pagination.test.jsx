import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Pagination } from './Pagination.jsx';

const pagination = (overrides = {}) => ({
  page: 1,
  pageSize: 24,
  totalItems: 480,
  totalPages: 20,
  hasNext: true,
  hasPrevious: false,
  ...overrides,
});

describe('Pagination', () => {
  it('marks the current page and disables unavailable directions', () => {
    render(<Pagination pagination={pagination()} onPageChange={() => {}} />);
    const current = screen.getByRole('button', { name: 'Page 1' });
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
    expect(screen.getByText('…')).toBeInTheDocument();
  });

  it('requests the next page and calls back with the chosen page', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(<Pagination pagination={pagination({ page: 3, hasPrevious: true })} onPageChange={onPageChange} />);
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(4);
    await user.click(screen.getByRole('button', { name: 'Page 20' }));
    expect(onPageChange).toHaveBeenCalledWith(20);
  });

  it('renders nothing for a single page', () => {
    const { container } = render(
      <Pagination pagination={pagination({ totalPages: 1, hasNext: false })} onPageChange={() => {}} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
