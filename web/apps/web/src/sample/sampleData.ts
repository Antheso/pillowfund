// Sample records for development (Settings → Developer tools) and tests. Dates are relative
// to today, so Home always has something for "Today" and "Yesterday". Uses the default
// categories, which every vault starts with. Names are data, not UI copy: not translated.
import {
  budgetId,
  defaultCategoryId,
  budgetMonthOf,
  SETTINGS_ID,
  previousDay,
  type Account,
  type Budget,
  type IsoDate,
  type Storage,
  type Transaction,
} from '@pillowfund/core';

export interface SampleRecords {
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
}

/** Sample records as of `today`; budgets go in today's budget month for `monthStartDay`. */
export function sampleRecords(today: IsoDate, monthStartDay = 1): SampleRecords {
  const daysAgo = (count: number) => {
    let date = today;
    for (let i = 0; i < count; i++) date = previousDay(date);
    return date;
  };
  const month = budgetMonthOf(today, monthStartDay);
  const category = defaultCategoryId;

  const accounts: Account[] = [
    account('sample-swedbank', 'Swedbank card', 'EUR', 120_000),
    account('sample-revolut', 'Revolut', 'EUR', 35_000),
    account('sample-monobank', 'Monobank', 'UAH', 1_850_000),
  ];

  let nextId = 0;
  // Within a day, the later rows in the list below were added later.
  const start = Date.now();
  const tx = (
    daysBack: number,
    accountId: string,
    payee: string,
    categoryId: string,
    amount: number,
  ): Transaction => ({
    id: `sample-${++nextId}`,
    createdAt: new Date(start + nextId).toISOString(),
    accountId: `sample-${accountId}`,
    date: daysAgo(daysBack),
    amount,
    payee,
    categoryId,
  });

  const transactions: Transaction[] = [
    tx(0, 'swedbank', 'Kofeinas', category('eatingOut'), -320),
    tx(0, 'swedbank', 'Rimi', category('groceries'), -2480),
    tx(1, 'revolut', 'Bolt', category('transport'), -640),
    tx(1, 'swedbank', 'Salary', category('salary'), 240000),
    tx(2, 'monobank', 'Сільпо', category('groceries'), -125000),
    tx(3, 'swedbank', 'Maxima', category('groceries'), -8720),
    tx(4, 'revolut', 'Wolt', category('eatingOut'), -7400),
    tx(5, 'swedbank', 'Ignitis', category('homeAndBills'), -11000),
    tx(6, 'swedbank', 'Lidl', category('groceries'), -10000),
    tx(7, 'revolut', 'Lokys', category('eatingOut'), -6280),
    tx(8, 'swedbank', 'IKEA', category('homeAndBills'), -17000),
    tx(9, 'revolut', 'CityBee', category('transport'), -3960),
    tx(10, 'swedbank', 'Forum Cinemas', category('fun'), -5200),
    tx(11, 'swedbank', 'Telia', category('homeAndBills'), -3000),
  ];

  const budget = (categoryId: string, amount: number): Budget => ({
    id: budgetId(month, categoryId),
    month,
    categoryId,
    amount,
  });

  return {
    accounts,
    transactions,
    budgets: [
      budget(category('groceries'), 40000),
      budget(category('eatingOut'), 12000),
      budget(category('transport'), 8000),
      budget(category('homeAndBills'), 35000),
      budget(category('fun'), 10000),
    ],
  };

  function account(id: string, name: string, currency: Account['currency'], balance: number) {
    // Opened before the oldest sample transaction, so all of them count towards the balance.
    return {
      id,
      name,
      type: 'checking',
      currency,
      openingBalance: balance,
      openingDate: daysAgo(30),
      archived: false,
    } satisfies Account;
  }
}

/** Writes the sample records into a vault, next to whatever is already there. */
export async function loadSampleData(storage: Storage, today: IsoDate): Promise<void> {
  const settings = await storage.collection('settings').get(SETTINGS_ID);
  const records = sampleRecords(today, settings?.monthStartDay);
  await storage.write({
    save: {
      accounts: records.accounts,
      transactions: records.transactions,
      budgets: records.budgets,
    },
  });
}
