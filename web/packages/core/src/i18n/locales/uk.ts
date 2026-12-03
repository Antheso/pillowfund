// Ukrainian strings: the same keys as en.ts. Plurals use Ukrainian's four forms
// (one: 1, 21; few: 2–4, 22; many: 5–20, 25; other: fractions).
export const uk = {
  app: {
    name: 'Pillowfund',
    pageTitle: '{{page}} · Pillowfund',
  },
  nav: {
    label: 'Головне меню',
    skipToContent: 'Перейти до вмісту',
    home: 'Головна',
    transactions: 'Операції',
    budgets: 'Бюджети',
    categories: 'Категорії',
    accounts: 'Рахунки',
    insights: 'Аналітика',
    settings: 'Налаштування',
    more: 'Більше',
    close: 'Закрити',
  },
  status: {
    savedOnDevice: 'Збережено на цьому пристрої',
  },
  greeting: {
    morning: 'Доброго ранку, {{name}}',
    afternoon: 'Добрий день, {{name}}',
    evening: 'Добрий вечір, {{name}}',
    friend: 'друже',
  },
  dates: {
    today: 'Сьогодні',
    yesterday: 'Учора',
  },
  home: {
    previousMonth: 'Попередній місяць',
    nextMonth: 'Наступний місяць',
    leftToSpend: 'Можна витратити цього місяця',
    spentOfBudgeted: 'Витрачено {{spent}} із {{budgeted}}',
    monthProgress: '{{elapsed}} позаду, ще {{remaining}}',
    days_one: '{{count}} день',
    days_few: '{{count}} дні',
    days_many: '{{count}} днів',
    days_other: '{{count}} дня',
    income: 'Дохід',
    spent: 'Витрачено',
    budgets: 'Бюджети',
    seeAllBudgets: 'Усі',
    noBudgets: 'На цей місяць бюджетів ще немає.',
    recent: 'Останні',
    allTransactions: 'Усі операції',
    noTransactions: 'Цього місяця операцій ще немає.',
    uncounted_one: '{{accounts}} поки не враховується в бюджетах: він в іншій валюті.',
    uncounted_few: '{{accounts}} поки не враховуються в бюджетах: вони в іншій валюті.',
    uncounted_many: '{{accounts}} поки не враховуються в бюджетах: вони в іншій валюті.',
    uncounted_other: '{{accounts}} поки не враховуються в бюджетах: вони в іншій валюті.',
  },
  budget: {
    ofLimit: '{{spent}} / {{limit}}',
    left: 'Залишилось {{amount}}',
    over: '{{amount}} понад бюджет, усе гаразд',
  },
  transactions: {
    count_one: '{{count}} операція',
    count_few: '{{count}} операції',
    count_many: '{{count}} операцій',
    count_other: '{{count}} операції',
  },
  screens: {
    comingSoon: 'Ця частина Pillowfund уже в дорозі.',
  },
  settings: {
    theme: 'Тема',
    themes: {
      system: 'Як на цьому пристрої',
      light: 'Світла',
      dark: 'Темна',
    },
    language: 'Мова',
  },
  languages: {
    en: 'English',
    uk: 'Українська',
  },
} as const;
