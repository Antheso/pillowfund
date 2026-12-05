import { describe, expect, it } from 'vitest';
import {
  cellReader,
  cellValue,
  currencyCode,
  joinKey,
  parseBankAmount,
  parseBankDate,
  supportedCurrency,
} from './values.ts';

describe('cellValue', () => {
  it('trims, and reads dashes as empty', () => {
    expect(cellValue('  Rimi ')).toBe('Rimi');
    expect(cellValue('—')).toBe('');
    expect(cellValue(' – ')).toBe('');
  });
});

describe('cellReader', () => {
  it('reads cells by header name, with missing cells as empty', () => {
    const cell = cellReader(['Date', 'Amount', 'Note'], ['2026-11-02', ' -3.20 ']);
    expect(cell('Amount')).toBe('-3.20');
    expect(cell('Note')).toBe('');
    expect(cell('Nope')).toBe('');
  });
});

describe('parseBankAmount', () => {
  it('reads dot decimals', () => {
    expect(parseBankAmount('-18.57', '.')).toBe(-1857);
    expect(parseBankAmount('1000', '.')).toBe(100000);
    expect(parseBankAmount('5594.6', '.')).toBe(559460);
    expect(parseBankAmount('1,234.50', '.')).toBe(123450);
  });

  it('reads comma decimals with dot or space grouping', () => {
    expect(parseBankAmount('-3,20', ',')).toBe(-320);
    expect(parseBankAmount('2 400,00', ',')).toBe(240000);
    expect(parseBankAmount('2\u00a0400,00', ',')).toBe(240000);
    expect(parseBankAmount('1.240,5', ',')).toBe(124050);
    expect(parseBankAmount('−3,20', ',')).toBe(-320);
  });

  it('refuses what is not an amount', () => {
    expect(parseBankAmount('', '.')).toBeNull();
    expect(parseBankAmount('12.345', '.')).toBeNull();
    expect(parseBankAmount('abc', '.')).toBeNull();
    expect(parseBankAmount('1.2.3', '.')).toBeNull();
    expect(parseBankAmount('-0', '.')).toBe(0);
  });

  it('reads the other separator as grouping, so a wrong mapping shows in the preview', () => {
    expect(parseBankAmount('3,20', '.')).toBe(32000);
  });
});

describe('parseBankDate', () => {
  it('reads both formats and ignores a time', () => {
    expect(parseBankDate('2026-09-01 12:46:54', 'YYYY-MM-DD')).toBe('2026-09-01');
    expect(parseBankDate('11.11.2026 14:15:18', 'DD.MM.YYYY')).toBe('2026-11-11');
    expect(parseBankDate('2026-09-01', 'YYYY-MM-DD')).toBe('2026-09-01');
  });

  it('refuses dates that do not exist or do not fit the format', () => {
    expect(parseBankDate('2026-02-30', 'YYYY-MM-DD')).toBeNull();
    expect(parseBankDate('2026-09-01', 'DD.MM.YYYY')).toBeNull();
    expect(parseBankDate('', 'YYYY-MM-DD')).toBeNull();
  });
});

describe('currency codes', () => {
  it('reads letter and numeric codes', () => {
    expect(currencyCode('eur')).toBe('EUR');
    expect(currencyCode('980')).toBe('UAH');
    expect(currencyCode('985')).toBe('PLN');
    expect(currencyCode('—')).toBe('');
  });

  it('knows which are supported', () => {
    expect(supportedCurrency('UAH')).toBe('UAH');
    expect(supportedCurrency('PLN')).toBeNull();
    expect(supportedCurrency('')).toBeNull();
  });
});

describe('joinKey', () => {
  it('joins with a separator no bank text contains', () => {
    expect(joinKey('a', 'b')).toBe('a\u001fb');
  });
});
