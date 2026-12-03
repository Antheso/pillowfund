// Sample data for the shell, until local storage arrives in build step 5. Dates are relative
// to today, so Home always has something for "Today" and "Yesterday". Names are data, not
// UI copy, so they aren't translated.
import {
  budgetId,
  defaultSettings,
  monthOf,
  previousDay,
  type Account,
  type Budget,
  type Category,
  type IsoDate,
  type Settings,
  type Transaction,
} from '@pillowfund/core';

export interface SampleData {
  settings: Settings;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
}

export function sampleData(today: IsoDate): SampleData {
  const daysAgo = (count: number) => {
    let date = today;
    for (let i = 0; i < count; i++) date = previousDay(date);
    return date;
  };
  const month = monthOf(today);

  const accounts: Account[] = [
    account('swedbank', 'Swedbank card', 'EUR'),
    account('revolut', 'Revolut', 'EUR'),
    account('monobank', 'Monobank', 'UAH'),
  ];

  const categories: Category[] = [
    category('groceries', 'Groceries', 'Food'),
    category('eating-out', 'Eating out', 'Food'),
    category('transport', 'Transport', 'Getting around'),
    category('home', 'Home', 'Home'),
    category('fun', 'Fun', 'Lifestyle'),
    { id: 'salary', name: 'Income', group: 'Income', kind: 'income', archived: false },
  ];

  let nextId = 0;
  const tx = (
    daysBack: number,
    accountId: string,
    payee: string,
    categoryId: string,
    amount: number,
  ): Transaction => ({
    id: `sample-${++nextId}`,
    accountId,
    date: daysAgo(daysBack),
    amount,
    payee,
    categoryId,
  });

  const transactions: Transaction[] = [
    tx(0, 'swedbank', 'Kofeinas', 'eating-out', -320),
    tx(0, 'swedbank', 'Rimi', 'groceries', -2480),
    tx(1, 'revolut', 'Bolt', 'transport', -640),
    tx(1, 'swedbank', 'Salary', 'salary', 240000),
    tx(2, 'monobank', 'Сільпо', 'groceries', -125000),
    tx(3, 'swedbank', 'Maxima', 'groceries', -8720),
    tx(4, 'revolut', 'Wolt', 'eating-out', -7400),
    tx(5, 'swedbank', 'Ignitis', 'home', -11000),
    tx(6, 'swedbank', 'Lidl', 'groceries', -10000),
    tx(7, 'revolut', 'Lokys', 'eating-out', -6280),
    tx(8, 'swedbank', 'IKEA', 'home', -17000),
    tx(9, 'revolut', 'CityBee', 'transport', -3960),
    tx(10, 'swedbank', 'Forum Cinemas', 'fun', -5200),
    tx(11, 'swedbank', 'Telia', 'home', -3000),
  ];

  const budget = (categoryId: string, amount: number): Budget => ({
    id: budgetId(month, categoryId),
    month,
    categoryId,
    amount,
  });

  return {
    settings: defaultSettings('EUR'),
    accounts,
    categories,
    transactions,
    budgets: [
      budget('groceries', 40000),
      budget('eating-out', 12000),
      budget('transport', 8000),
      budget('home', 35000),
      budget('fun', 10000),
    ],
  };
}

function account(id: string, name: string, currency: Account['currency']): Account {
  return {
    id,
    name,
    type: 'checking',
    currency,
    openingBalance: 0,
    openingDate: '2026-01-01',
    archived: false,
  };
}

function category(id: string, name: string, group: string): Category {
  return { id, name, group, kind: 'expense', archived: false };
}
