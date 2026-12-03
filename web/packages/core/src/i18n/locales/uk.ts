// Ukrainian strings: the same keys as en.ts. Plurals use Ukrainian's four forms
// (one: 1, 21; few: 2–4, 22; many: 5–20, 25; other: fractions).
export const uk = {
  app: {
    name: 'Pillowfund',
  },
  nav: {
    home: 'Головна',
    transactions: 'Операції',
    budgets: 'Бюджети',
    categories: 'Категорії',
    accounts: 'Рахунки',
    insights: 'Аналітика',
    settings: 'Налаштування',
  },
  greeting: {
    morning: 'Доброго ранку, {{name}}',
    afternoon: 'Добрий день, {{name}}',
    evening: 'Добрий вечір, {{name}}',
    friend: 'друже',
  },
  budget: {
    left: 'Залишилось {{amount}}',
    over: '{{amount}} понад бюджет, усе гаразд',
  },
  transactions: {
    count_one: '{{count}} операція',
    count_few: '{{count}} операції',
    count_many: '{{count}} операцій',
    count_other: '{{count}} операції',
  },
} as const;
