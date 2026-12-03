// English strings. The key structure here is the reference: uk.ts must have the same keys
// (plural forms aside), which a test checks. Copy rules: sentence case, no "please",
// no "successfully", no exclamation marks; cozy and calm.
export const en = {
  app: {
    name: 'Pillowfund',
    /** The browser tab title: "Budgets · Pillowfund". */
    pageTitle: '{{page}} · Pillowfund',
  },
  nav: {
    label: 'Main',
    skipToContent: 'Skip to content',
    home: 'Home',
    transactions: 'Transactions',
    budgets: 'Budgets',
    categories: 'Categories',
    accounts: 'Accounts',
    insights: 'Insights',
    settings: 'Settings',
    more: 'More',
    close: 'Close',
  },
  status: {
    savedOnDevice: 'Saved on this device',
  },
  greeting: {
    morning: 'Good morning, {{name}}',
    afternoon: 'Good afternoon, {{name}}',
    evening: 'Good evening, {{name}}',
    /** Used as {{name}} when the user hasn't given one. */
    friend: 'friend',
  },
  dates: {
    today: 'Today',
    yesterday: 'Yesterday',
  },
  home: {
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    leftToSpend: 'Left to spend this month',
    spentOfBudgeted: '{{spent}} spent of {{budgeted}} budgeted',
    /** "29 days in, 2 to go": {{elapsed}} is home.days, {{remaining}} a bare number. */
    monthProgress: '{{elapsed}} in, {{remaining}} to go',
    days_one: '{{count}} day',
    days_other: '{{count}} days',
    income: 'Income',
    spent: 'Spent',
    budgets: 'Budgets',
    seeAllBudgets: 'See all',
    noBudgets: 'No budgets for this month yet.',
    recent: 'Recent',
    allTransactions: 'All transactions',
    noTransactions: 'No transactions this month yet.',
    /** {{accounts}} is a list of account names. */
    uncounted_one: "{{accounts}} isn't counted in budgets yet: it's in another currency.",
    uncounted_other: "{{accounts}} aren't counted in budgets yet: they're in another currency.",
  },
  budget: {
    /** "€212 / €400" */
    ofLimit: '{{spent}} / {{limit}}',
    left: '{{amount}} left',
    over: "{{amount}} over, that's okay",
  },
  transactions: {
    count_one: '{{count}} transaction',
    count_other: '{{count}} transactions',
  },
  screens: {
    comingSoon: 'This part of Pillowfund is on its way.',
  },
  settings: {
    theme: 'Theme',
    /** One per ThemePreference in apps/web/src/app/theme.ts. */
    themes: {
      system: 'Same as this device',
      light: 'Light',
      dark: 'Dark',
    },
    language: 'Language',
  },
  /** Each language's own name, the same in every locale. */
  languages: {
    en: 'English',
    uk: 'Українська',
  },
} as const;
