import { describe, expect, it } from 'vitest';
import { defaultCategories, defaultCategoryId } from '../model/defaults.ts';
import type { Category, Transaction } from '../model/types.ts';
import { editTransaction } from '../transactions/transactions.ts';
import type { ImportDraft } from './drafts.ts';
import {
  chooseCategory,
  nameDrafts,
  renamePayee,
  type NameInput,
  type NamedDraft,
} from './names.ts';

const categories = defaultCategories('en');
const groceries = defaultCategoryId('groceries');
const eatingOut = defaultCategoryId('eatingOut');
const shopping = defaultCategoryId('shopping');

const draft = (text: string, amount = -320, mcc?: string): ImportDraft => ({
  row: {
    date: '2026-11-02',
    amount,
    currency: 'EUR',
    text,
    key: text,
    ...(mcc !== undefined && { hints: { mcc } }),
  },
  importHash: `hash-${text}-${amount}`,
  include: true,
});

const spent = (payee: string, categoryId: string, date = '2026-10-01'): Transaction => ({
  id: `${payee}-${date}`,
  accountId: 'other',
  date,
  amount: -500,
  payee,
  categoryId,
  createdAt: '2026-01-01T00:00:00.000Z',
});

const input = (fields: Partial<NameInput> = {}): NameInput => ({
  categories,
  history: [],
  ...fields,
});

const named = (drafts: ImportDraft[], fields?: Partial<NameInput>) =>
  nameDrafts(drafts, input(fields)).map(({ payee, categoryId }) => ({ payee, categoryId }));

describe('nameDrafts', () => {
  it('names a known chain and files it under its default category', () => {
    const [rimi] = nameDrafts([draft('RIMI HYPER 01234 VILNIUS')], input());
    expect(rimi).toMatchObject({
      bankText: 'rimi hyper',
      payee: 'Rimi',
      resolvedPayee: 'Rimi',
      categoryId: groceries,
      categoryChosen: false,
    });
  });

  it('skips an archived category', () => {
    const archived: Category[] = categories.map((category) =>
      category.id === groceries ? { ...category, archived: true } : category,
    );
    expect(named([draft('RIMI HYPER')], { categories: archived })).toEqual([
      { payee: 'Rimi', categoryId: null },
    ]);
  });

  it('learns from history, the latest category for the clean payee winning', () => {
    const history = [
      spent('Kavos Namai', shopping, '2026-09-01'),
      spent('kavos   namai', eatingOut, '2026-10-01'),
    ];
    expect(named([draft('UAB "KAVOS NAMAI"')], { history })).toEqual([
      { payee: 'Kavos Namai', categoryId: eatingOut },
    ]);
  });

  it('never files money in under spending', () => {
    const history = [spent('Darbdavys', shopping)];
    expect(named([draft('Darbdavys', 125000)], { history })).toEqual([
      { payee: 'Darbdavys', categoryId: null },
    ]);
  });

  it('falls back to the merchant category code, then everyday words', () => {
    expect(named([draft('Kavine Saulute', -320, '5812'), draft('Corner Coffee')])).toEqual([
      { payee: 'Kavine Saulute', categoryId: eatingOut },
      { payee: 'Corner Coffee', categoryId: eatingOut },
    ]);
  });

  it('names a big file quickly', () => {
    const drafts = Array.from({ length: 20_000 }, (_, index) => draft(`Shop ${index % 500}`));
    const history = Array.from({ length: 20_000 }, (_, index) =>
      spent(`Shop ${index % 700}`, groceries, `2026-0${1 + (index % 9)}-01`),
    );
    const started = Date.now();
    nameDrafts(drafts, input({ history }));
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe('editing names in Review', () => {
  const drafts = () =>
    nameDrafts(
      [draft('UAB "KAVOS NAMAI"'), draft('RIMI HYPER'), draft('UAB KAVOS NAMAI', -450)],
      input(),
    );

  it('renames every row with the same bank text', () => {
    const renamed = renamePayee(drafts(), 0, 'Kavos');
    expect(renamed.map((row) => row.payee)).toEqual(['Kavos', 'Rimi', 'Kavos']);
  });

  it('fills a chosen category in on same-text rows nobody chose for', () => {
    let rows: NamedDraft[] = drafts();
    rows = chooseCategory(rows, 2, shopping);
    rows = chooseCategory(rows, 0, eatingOut);
    expect(rows.map((row) => [row.categoryId, row.categoryChosen])).toEqual([
      [eatingOut, true],
      [groceries, false],
      [shopping, true],
    ]);
  });

  it('fills a chosen category in only on same-text rows going the same way', () => {
    const gifts = defaultCategoryId('gifts');
    let rows = nameDrafts([draft('JOHN SMITH', -3000), draft('JOHN SMITH', 3000)], input());
    rows = chooseCategory(rows, 0, gifts);
    expect(rows.map((row) => row.categoryId)).toEqual([gifts, null]);
  });
});

describe('names from history', () => {
  const imported = (
    payee: string,
    bankText: string,
    fields: Partial<Transaction> = {},
  ): Transaction => ({
    id: `${payee}-${bankText}`,
    accountId: 'card',
    date: '2026-10-01',
    amount: -500,
    payee,
    categoryId: null,
    createdAt: '2026-10-01T10:00:00.000Z',
    bankText,
    ...fields,
  });
  const payees = (drafts: ImportDraft[], history: Transaction[]) =>
    nameDrafts(drafts, input({ history })).map((row) => row.payee);

  it('names a row after the latest transaction with the same bank text', () => {
    const history = [
      imported('Kavos', 'uab kavos namai', { date: '2026-09-01' }),
      imported('Coffee place', 'uab kavos namai', {
        id: 'later',
        date: '2026-10-05',
        createdAt: '2026-10-05T12:00:00.000Z',
      }),
      imported('Same day, added earlier', 'uab kavos namai', {
        id: 'same-day',
        date: '2026-10-05',
        createdAt: '2026-10-05T09:00:00.000Z',
      }),
    ];
    expect(payees([draft('UAB "KAVOS NAMAI"')], history)).toEqual(['Coffee place']);
  });

  it('puts a name from history before the chain, the cleanup and the raw text', () => {
    const history = [imported('My Rimi', 'rimi hyper')];
    expect(payees([draft('RIMI HYPER 01234 VILNIUS'), draft('UAB "KNYGYNAS"')], history)).toEqual([
      'My Rimi',
      'Knygynas',
    ]);
  });

  it('learns a rename made in the editor', () => {
    const saved = imported('Kavos Namai', 'uab kavos namai');
    const renamed = editTransaction(saved, { ...saved, payee: 'Morning coffee' });
    expect(payees([draft('UAB KAVOS NAMAI')], [renamed])).toEqual(['Morning coffee']);
  });

  it('files a chain under the category last chosen for it in the editor', () => {
    const saved = imported('Rimi', 'rimi hyper', { categoryId: groceries });
    const moved = editTransaction(saved, { ...saved, categoryId: eatingOut });
    expect(named([draft('RIMI HYPER 01234 VILNIUS')], { history: [moved] })).toEqual([
      { payee: 'Rimi', categoryId: eatingOut },
    ]);
  });

  it('never learns from transfer sides, hand-added transactions or empty payees', () => {
    const history = [
      imported('', 'rimi hyper', { transferId: 'x' }),
      imported('  ', 'rimi hyper', { id: 'blank' }),
      { ...spent('Corner shop', groceries), payee: 'Not from a file' },
    ];
    expect(payees([draft('RIMI HYPER')], history)).toEqual(['Rimi']);
  });
});
