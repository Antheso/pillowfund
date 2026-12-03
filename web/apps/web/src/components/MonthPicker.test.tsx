import type { YearMonth } from '@pillowfund/core';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/app/i18n';
import { MonthPicker } from './MonthPicker';

function Harness({ initial }: { initial: YearMonth }) {
  const [month, setMonth] = useState(initial);
  return (
    <I18nextProvider i18n={i18n}>
      <MonthPicker month={month} currentMonth="2026-11" onChange={setMonth} />
      <output>{month}</output>
    </I18nextProvider>
  );
}

const setUp = (initial: YearMonth = '2026-11') => {
  const user = userEvent.setup();
  render(<Harness initial={initial} />);
  return { user, value: () => screen.getByRole('status').textContent };
};

describe('MonthPicker', () => {
  afterEach(() => vi.restoreAllMocks());

  it('jumps to a month in another year, and back to this month', async () => {
    const { user, value } = setUp();
    await user.click(screen.getByRole('button', { name: 'November' }));
    const picker = await screen.findByRole('dialog', { name: 'Choose a month' });
    expect(within(picker).getByRole('button', { name: 'November' })).toHaveFocus();
    expect(within(picker).getByRole('button', { name: 'November' })).toHaveAttribute(
      'aria-current',
      'true',
    );

    await user.click(within(picker).getByRole('button', { name: 'Previous year' }));
    await user.click(within(picker).getByRole('button', { name: 'June' }));
    expect(value()).toBe('2025-06');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'June 2025' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'June 2025' }));
    await user.click(await screen.findByRole('button', { name: 'This month' }));
    expect(value()).toBe('2026-11');
  });

  it('moves between months with the arrow keys', async () => {
    const { user, value } = setUp();
    await user.click(screen.getByRole('button', { name: 'November' }));
    await screen.findByRole('dialog', { name: 'Choose a month' });

    await user.keyboard('{ArrowUp}{ArrowRight}');
    expect(screen.getByRole('button', { name: 'September' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(value()).toBe('2026-09');
  });

  it('opens as a sheet on phones', async () => {
    const desktop = window.matchMedia;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...desktop(query),
      matches: false,
    }));
    const { user, value } = setUp('2026-03');
    await user.click(screen.getByRole('button', { name: 'March' }));
    const sheet = await screen.findByRole('dialog', { name: 'Choose a month' });
    await user.click(within(sheet).getByRole('button', { name: 'This month' }));
    expect(value()).toBe('2026-11');
  });
});
