import { MemoryStorage, setUpVault, SETTINGS_ID, type YearMonth } from '@pillowfund/core';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/app/i18n';
import { DataProvider } from '@/data/DataProvider';
import { preloadCollections } from '@/data/queries';
import { createQueryClient } from '@/data/queryClient';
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

/** The picker in a vault whose month start day is `monthStartDay`. */
const setUp = async (initial: YearMonth = '2026-11', monthStartDay = 1) => {
  const storage = new MemoryStorage();
  await setUpVault(storage, { locale: 'en', preferredLanguages: ['en-IE'] });
  const settings = await storage.collection('settings').get(SETTINGS_ID);
  if (!settings) throw new Error('setUpVault creates settings');
  await storage.write({ save: { settings: [{ ...settings, monthStartDay }] } });
  const queryClient = createQueryClient();
  await preloadCollections(queryClient, storage);
  const user = userEvent.setup();
  render(
    <DataProvider storage={storage} queryClient={queryClient}>
      <Harness initial={initial} />
    </DataProvider>,
  );
  return { user, value: () => screen.getByRole('status').textContent };
};

describe('MonthPicker', () => {
  afterEach(() => vi.restoreAllMocks());

  it('jumps to a month in another year, and back to this month', async () => {
    const { user, value } = await setUp();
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
    const { user, value } = await setUp();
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
    const { user, value } = await setUp('2026-03');
    await user.click(screen.getByRole('button', { name: 'March' }));
    const sheet = await screen.findByRole('dialog', { name: 'Choose a month' });
    await user.click(within(sheet).getByRole('button', { name: 'This month' }));
    expect(value()).toBe('2026-11');
  });

  it('shows each month with its dates when the month starts on payday', async () => {
    const { user } = await setUp('2027-01', 25);
    const trigger = screen.getByRole('button', { name: 'January 2027 25 Dec – 24 Jan' });
    await user.click(trigger);
    const picker = await screen.findByRole('dialog', { name: 'Choose a month' });
    expect(within(picker).getByRole('button', { name: 'March 25 Feb – 24 Mar' })).toBeVisible();
  });
});
