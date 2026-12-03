import { describe, expect, it } from 'vitest';
import { defaultCategoryId } from '../model/defaults.ts';
import { SETTINGS_ID } from '../model/types.ts';
import { MemoryStorage } from '../storage/memory.ts';
import { setUpVault } from './setup.ts';

describe('setUpVault', () => {
  it('creates settings and the default categories in a new vault', async () => {
    const storage = new MemoryStorage();
    expect(await setUpVault(storage, { locale: 'uk', preferredLanguages: ['uk-UA'] })).toBe(true);
    expect(await storage.collection('settings').get(SETTINGS_ID)).toMatchObject({
      mainCurrency: 'UAH',
      monthStartDay: 1,
    });
    const groceries = await storage.collection('categories').get(defaultCategoryId('groceries'));
    expect(groceries?.name).toBe('Продукти');
  });

  it('guesses the main currency by region, not language', async () => {
    const storage = new MemoryStorage();
    await setUpVault(storage, { locale: 'uk', preferredLanguages: ['uk', 'en-LT'] });
    expect((await storage.collection('settings').get(SETTINGS_ID))?.mainCurrency).toBe('EUR');
  });

  it('does nothing in a vault that is already set up', async () => {
    const storage = new MemoryStorage();
    await setUpVault(storage, { locale: 'en', preferredLanguages: ['en'] });
    const categories = storage.collection('categories');
    await categories.delete(defaultCategoryId('gifts'));

    expect(await setUpVault(storage, { locale: 'en', preferredLanguages: ['en'] })).toBe(false);
    expect(await categories.get(defaultCategoryId('gifts'))).toBeUndefined();
  });
});
