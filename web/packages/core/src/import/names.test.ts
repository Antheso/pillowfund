import { describe, expect, it } from 'vitest';
import { defaultCategories, defaultCategoryId } from '../model/defaults.ts';
import type { Category, PayeeRule, Transaction } from '../model/types.ts';
import type { ImportDraft } from './drafts.ts';
import {
  chooseCategory,
  nameDrafts,
  payeeRulesFrom,
  renamePayee,
  type NameInput,
  type NamedDraft,
} from './names.ts';
import { payeeRuleId } from './payees.ts';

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
  rules: [],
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
      match: 'rimi hyper',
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

  it("puts the user's rule before history", () => {
    const rule: PayeeRule = {
      id: 'payee:1',
      match: 'rimi hyper',
      payee: 'Rimi',
      categoryId: shopping,
    };
    expect(
      named([draft('RIMI HYPER')], { rules: [rule], history: [spent('Rimi', groceries)] }),
    ).toEqual([{ payee: 'Rimi', categoryId: shopping }]);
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

describe('payeeRulesFrom', () => {
  it('makes one rule per renamed bank text, with a category chosen on its rows', async () => {
    let rows = nameDrafts([draft('UAB "KAVOS NAMAI"'), draft('UAB KAVOS NAMAI', -450)], input());
    rows = renamePayee(rows, 0, '  Kavos ');
    rows = chooseCategory(rows, 1, eatingOut);
    expect(await payeeRulesFrom(rows, [])).toEqual([
      {
        id: await payeeRuleId('uab kavos namai'),
        match: 'uab kavos namai',
        payee: 'Kavos',
        categoryId: eatingOut,
      },
    ]);
  });

  it("keeps an existing rule's category when none was chosen", async () => {
    const existing: PayeeRule = {
      id: await payeeRuleId('rimi hyper'),
      match: 'rimi hyper',
      payee: 'Rimi',
      categoryId: groceries,
    };
    const rows = renamePayee(
      nameDrafts([draft('RIMI HYPER')], input({ rules: [existing] })),
      0,
      'Rimi Hyper',
    );
    expect(await payeeRulesFrom(rows, [existing])).toEqual([{ ...existing, payee: 'Rimi Hyper' }]);
  });

  it("remembers a category changed on a rule's rows, with the name unchanged", async () => {
    const existing: PayeeRule = {
      id: await payeeRuleId('rimi hyper'),
      match: 'rimi hyper',
      payee: 'Rimi',
      categoryId: groceries,
    };
    const rows = chooseCategory(
      nameDrafts([draft('RIMI HYPER')], input({ rules: [existing] })),
      0,
      eatingOut,
    );
    const rules = await payeeRulesFrom(rows, [existing]);
    expect(rules).toEqual([{ ...existing, categoryId: eatingOut }]);
    expect(named([draft('RIMI HYPER')], { rules })).toEqual([
      { payee: 'Rimi', categoryId: eatingOut },
    ]);
  });

  it("remembers a category changed from a known chain's", async () => {
    const rows = chooseCategory(nameDrafts([draft('RIMI HYPER 01234')], input()), 0, eatingOut);
    const rules = await payeeRulesFrom(rows, []);
    expect(rules).toEqual([
      {
        id: await payeeRuleId('rimi hyper'),
        match: 'rimi hyper',
        payee: 'Rimi',
        categoryId: eatingOut,
      },
    ]);
    expect(named([draft('RIMI HYPER 01234')], { rules })).toEqual([
      { payee: 'Rimi', categoryId: eatingOut },
    ]);
  });

  it("leaves a chain's category alone when money in from it gets an income category", async () => {
    const refunds = defaultCategoryId('otherIncome');
    let rows = nameDrafts([draft('RIMI HYPER', -3200), draft('RIMI HYPER', 450)], input());
    rows = chooseCategory(rows, 1, refunds);
    expect(await payeeRulesFrom(rows, [])).toEqual([]);
  });

  it("drops a rule's category when its rows are set to no category", async () => {
    const existing: PayeeRule = {
      id: await payeeRuleId('rimi hyper'),
      match: 'rimi hyper',
      payee: 'Rimi',
      categoryId: groceries,
    };
    const rows = chooseCategory(
      nameDrafts([draft('RIMI HYPER')], input({ rules: [existing] })),
      0,
      null,
    );
    expect(await payeeRulesFrom(rows, [existing])).toEqual([
      { id: existing.id, match: 'rimi hyper', payee: 'Rimi' },
    ]);
  });

  it('makes no rule for a category chosen where nothing suggested one', async () => {
    const rows = chooseCategory(nameDrafts([draft('Book Nook')], input()), 0, shopping);
    expect(await payeeRulesFrom(rows, [])).toEqual([]);
  });

  it('makes no rule for an unchanged or cleared name', async () => {
    const rows = nameDrafts([draft('RIMI HYPER'), draft('Book Nook')], input());
    expect(await payeeRulesFrom(renamePayee(rows, 1, ' '), [])).toEqual([]);
  });
});
