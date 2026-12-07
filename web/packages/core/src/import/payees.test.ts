import { describe, expect, it } from 'vitest';
import { cleanUpPayee, normalizeBankText, resolvePayee } from './payees.ts';

describe('normalizeBankText', () => {
  // Imported transactions store this output: these lines must keep passing unchanged.
  it.each([
    ['MAXIMA LT, UAB', 'maxima lt uab'],
    ['Kavos namai 4169 58** **** 1234', 'kavos namai'],
    ['TAXI +370 612 34567', 'taxi'],
    ['RIMI HYPER 01234 VILNIUS', 'rimi hyper'],
    ['RIMI HYPER LT-01234 VILNIUS', 'rimi hyper'],
    ['Сільпо  Київ', 'сільпо київ'],
    ['APPLE.COM/BILL', 'apple.com/bill'],
    ['UAB "Kavos namai"', 'uab kavos namai'],
    ['Terminal 00012345 Green Grocer', 'terminal green grocer'],
    ['01234 Kaunas', 'kaunas'],
  ])('%s → %s', (text, expected) => {
    expect(normalizeBankText(text)).toBe(expected);
  });
});

describe('cleanUpPayee', () => {
  it.each([
    ['UAB "KAVOS NAMAI"', 'Kavos Namai'],
    ['SIA Green Grocer', 'Green Grocer'],
    ['ТОВ "ЗЕЛЕНИЙ КУТОЧОК"', 'Зелений Куточок'],
    ['KAVINE 4169 58** **** 1234', 'Kavine'],
    ['Book Nook', 'Book Nook'],
    ['1234', '1234'],
  ])('%s → %s', (text, expected) => {
    expect(cleanUpPayee(text)).toBe(expected);
  });
});

describe('resolvePayee', () => {
  const names = new Map([
    ['kavos namai', 'Kavos'],
    ['rimi hyper', 'My Rimi'],
  ]);

  it('uses the name last given to the same bank text first', () => {
    expect(resolvePayee('KAVOS NAMAI 4169 58** **** 1234', names)).toEqual({
      bankText: 'kavos namai',
      payee: 'Kavos',
    });
  });

  it("keeps a known chain's category under a name from history", () => {
    expect(resolvePayee('RIMI HYPER 01234 VILNIUS', names)).toEqual({
      bankText: 'rimi hyper',
      payee: 'My Rimi',
      categoryId: 'default:groceries',
    });
  });

  it('then a known chain, with its default category', () => {
    expect(resolvePayee('RIMI HYPER 01234 VILNIUS', new Map())).toEqual({
      bankText: 'rimi hyper',
      payee: 'Rimi',
      categoryId: 'default:groceries',
    });
  });

  it('then the cleaned-up text, then the raw text', () => {
    expect(resolvePayee('UAB "KNYGYNAS"', names)).toEqual({
      bankText: 'uab knygynas',
      payee: 'Knygynas',
    });
    expect(resolvePayee('UAB', names)).toEqual({ bankText: 'uab', payee: 'UAB' });
  });
});
