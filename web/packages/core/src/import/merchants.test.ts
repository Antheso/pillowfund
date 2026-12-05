import { describe, expect, it } from 'vitest';
import { findMerchant, mccCategory, merchants } from './merchants.ts';
import { normalizeBankText } from './payees.ts';

describe('findMerchant', () => {
  it('finds a chain by whole words in normalized bank text', () => {
    expect(findMerchant('rimi hyper')?.name).toBe('Rimi');
    expect(findMerchant('сільпо київ')?.name).toBe('Silpo');
    expect(findMerchant('ikimokyklinis darzelis')).toBeUndefined();
  });

  it('prefers the specific name over a shorter one', () => {
    expect(findMerchant('bolt food vilnius')?.name).toBe('Bolt Food');
    expect(findMerchant('bolt.eu bolt')?.name).toBe('Bolt');
  });

  it('lists words as normalized text', () => {
    for (const merchant of merchants) {
      for (const word of merchant.match) expect(normalizeBankText(word)).toBe(word);
    }
  });
});

describe('mccCategory', () => {
  it('maps common merchant category codes to default categories', () => {
    expect(mccCategory('5411')).toBe('groceries');
    expect(mccCategory('5812')).toBe('eatingOut');
    expect(mccCategory('0000')).toBeUndefined();
  });
});
