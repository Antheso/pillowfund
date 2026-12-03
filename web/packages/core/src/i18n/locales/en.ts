// English strings. The key structure here is the reference: uk.ts must have the same keys
// (plural forms aside), which a test checks. Copy rules: sentence case, no "please",
// no "successfully", no exclamation marks; cozy and calm.
export const en = {
  app: {
    name: 'Pillowfund',
  },
  nav: {
    home: 'Home',
    transactions: 'Transactions',
    budgets: 'Budgets',
    categories: 'Categories',
    accounts: 'Accounts',
    insights: 'Insights',
    settings: 'Settings',
  },
  greeting: {
    morning: 'Good morning, {{name}}',
    afternoon: 'Good afternoon, {{name}}',
    evening: 'Good evening, {{name}}',
    /** Used as {{name}} when the user hasn't given one. */
    friend: 'friend',
  },
  budget: {
    left: '{{amount}} left',
    over: "{{amount}} over, that's okay",
  },
  transactions: {
    count_one: '{{count}} transaction',
    count_other: '{{count}} transactions',
  },
} as const;
