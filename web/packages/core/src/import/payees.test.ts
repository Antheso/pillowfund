import { describe, expect, it } from 'vitest';
import type { PayeeRule } from '../model/types.ts';
import { cleanUpPayee, normalizeBankText, payeeRuleId, resolvePayee } from './payees.ts';

describe('normalizeBankText', () => {
  // Payee rule IDs come from this output: these lines must keep passing unchanged.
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

describe('payeeRuleId', () => {
  it('is a stable hash of the normalized text', async () => {
    const id = await payeeRuleId('rimi hyper');
    expect(id).toMatch(/^payee:[0-9a-f]{32}$/);
    expect(await payeeRuleId('rimi hyper')).toBe(id);
    expect(await payeeRuleId('maxima')).not.toBe(id);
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
  const rule: PayeeRule = {
    id: 'payee:1',
    match: 'kavos namai',
    payee: 'Kavos',
    categoryId: 'default:eatingOut',
  };
  const rules = new Map([[rule.match, rule]]);

  it("uses the user's rule first, with its category", () => {
    expect(resolvePayee('KAVOS NAMAI 4169 58** **** 1234', rules)).toEqual({
      match: 'kavos namai',
      payee: 'Kavos',
      categoryId: 'default:eatingOut',
    });
  });

  it('then a known chain, with its default category', () => {
    expect(resolvePayee('RIMI HYPER 01234 VILNIUS', rules)).toEqual({
      match: 'rimi hyper',
      payee: 'Rimi',
      categoryId: 'default:groceries',
    });
  });

  it('then the cleaned-up text, with no category', () => {
    expect(resolvePayee('UAB "KNYGYNAS"', rules)).toEqual({
      match: 'uab knygynas',
      payee: 'Knygynas',
    });
  });
});
