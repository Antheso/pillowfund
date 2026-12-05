import { describe, expect, it } from 'vitest';
import { importHash, sha256Hex } from './hash.ts';

describe('sha256Hex', () => {
  it('matches the standard test vector', async () => {
    expect(await sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('importHash', () => {
  it('is stable, short, and tells formats, keys and occurrences apart', async () => {
    const hash = await importHash('revolut', 'k1', 0);
    expect(hash).toHaveLength(32);
    expect(await importHash('revolut', 'k1', 0)).toBe(hash);
    expect(await importHash('revolut', 'k1', 1)).not.toBe(hash);
    expect(await importHash('monobank', 'k1', 0)).not.toBe(hash);
    expect(await importHash('revolut', 'k2', 0)).not.toBe(hash);
  });
});
