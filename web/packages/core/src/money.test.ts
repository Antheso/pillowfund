import { describe, expect, it } from 'vitest';
import { isCents } from './money';

describe('isCents', () => {
  it('accepts integers, including negative amounts', () => {
    expect(isCents(1250)).toBe(true);
    expect(isCents(-2000)).toBe(true);
    expect(isCents(0)).toBe(true);
  });

  it('rejects fractions and non-finite numbers', () => {
    expect(isCents(12.5)).toBe(false);
    expect(isCents(Number.NaN)).toBe(false);
    expect(isCents(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isCents(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
  });
});
