import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { useDayLabel, useFormatDay, useFormatMonthTitle } from './format';
import { i18n } from './i18n';

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(I18nextProvider, { i18n }, children);

describe('date headings', () => {
  it('capitalize the day in Ukrainian, where Intl writes it in lowercase', async () => {
    await i18n.changeLanguage('uk');
    const { result } = renderHook(() => useFormatDay(), { wrapper });
    expect(result.current('2026-12-01')).toBe('Вівторок, 1 грудня');
  });

  it('keep English day headings as Intl writes them', () => {
    const { result } = renderHook(() => useFormatDay(), { wrapper });
    expect(result.current('2026-12-01')).toBe('Tuesday, 1 December');
  });

  it('capitalize the month title in Ukrainian', async () => {
    await i18n.changeLanguage('uk');
    const { result } = renderHook(() => useFormatMonthTitle(), { wrapper });
    expect(result.current('2026-12', '2026-12')).toBe('Грудень');
    expect(result.current('2025-12', '2026-12')).toBe('Грудень 2025 р.');
  });
});

describe('day labels', () => {
  it('say today and yesterday, and the day for anything older', () => {
    const { result } = renderHook(() => useDayLabel('2026-12-02'), { wrapper });
    expect(result.current('2026-12-02')).toBe('Today');
    expect(result.current('2026-12-01')).toBe('Yesterday');
    expect(result.current('2026-11-30')).toBe('Monday, 30 November');
  });
});
