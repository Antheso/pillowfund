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
    /** First time, in place of the summary cards (docs/mockups/HomeEmpty.dc.html). */
    empty: {
      accountTitle: 'Start with an account',
      accountText:
        'An account is where your money lives: a card, savings or cash. Add one to begin; you can add more any time.',
      historyTitle: 'Bring in your history',
      historyText:
        'Import a CSV from your bank to see where your money went. Up to six months fills Insights right away, and your file never leaves this device.',
      budgetsText:
        'Pick a few categories and set a monthly limit. You can start with groceries and see how it feels.',
      setBudgets: 'Set budgets',
    },
  },
  budget: {
    /** "€212 / €400" */
    ofLimit: '{{spent}} / {{limit}}',
    left: '{{amount}} left',
    over: "{{amount}} over, that's okay",
  },
  monthPicker: {
    title: 'Choose a month',
    previousYear: 'Previous year',
    nextYear: 'Next year',
    thisMonth: 'This month',
  },
  transactions: {
    count_one: '{{count}} transaction',
    count_other: '{{count}} transactions',
    add: 'Add transaction',
    search: 'Search',
    searchPlaceholder: 'Search payee or note',
    account: 'Account',
    allAccounts: 'All accounts',
    category: 'Category',
    allCategories: 'All categories',
    uncategorized: 'No category',
    groupBy: 'Group by',
    /** One per GroupBy in packages/core/src/transactions/list.ts. */
    groupings: {
      day: 'Day',
      account: 'Account',
      category: 'Category',
    },
    in: 'In',
    out: 'Out',
    net: 'Net',
    shown_one: 'For the {{count}} transaction shown',
    shown_other: 'For the {{count}} transactions shown',
    empty: 'No transactions this month yet.',
    noMatches: 'Nothing matches these filters.',
    clearFilters: 'Clear filters',
    transfer: 'Transfer',
    /** {{account}} is the other account's name. */
    transferTo: 'Transfer to {{account}}',
    transferFrom: 'Transfer from {{account}}',
    transfers: 'Transfers',
    filters: 'Filters',
    filtersOn: 'Filters, {{count}} on',
    done: 'Done',
  },
  /** The transaction editor: a side drawer, full screen on phones. */
  editor: {
    addTitle: 'Add transaction',
    editTitle: 'Edit transaction',
    description: "Amounts are in the account's currency.",
    direction: 'Money',
    out: 'Money out',
    in: 'Money in',
    amount: 'Amount',
    amountRequired: 'Add an amount, like 12.50.',
    amountInvalid: "That doesn't look like an amount. Try something like 12.50.",
    payee: 'Payee',
    payeeRequired: 'Add who it was paid to or from, like "Rimi".',
    category: 'Category',
    uncategorized: 'No category',
    account: 'Account',
    date: 'Date',
    dateInvalid: 'Pick a date.',
    note: 'Note',
    noteHint: 'Optional, only you see it.',
    noteTooLong: 'Keep the note under 500 characters.',
    save: 'Save',
    add: 'Add transaction',
    cancel: 'Cancel',
    delete: 'Delete',
    deleteConfirm: 'Delete this transaction?',
    deleteYes: 'Delete',
    deleteNo: 'Keep it',
    transfer: 'Transfer',
    fromAccount: 'From',
    toAccount: 'To',
    received: 'Amount received',
    receivedRequired: 'Add how much arrived, like 2300.00.',
    sameAccount: 'Pick two different accounts.',
    transferNeedsAccounts: 'Add a second account to move money between them.',
    deleteTransferConfirm: 'Delete this transfer from both accounts?',
  },
  accounts: {
    add: 'Add account',
    empty: 'No accounts yet. Add the card or account you use most.',
    /** Shown next to an account in a currency other than the main one. */
    otherCurrency: 'Not in budgets yet',
  },
  quickAdd: {
    label: 'Quick add',
    /** An example line; the amount may come first or last. */
    placeholder: '12.50 coffee',
    add: 'Add',
    dialogDescription: 'An amount and what it was for. Enter adds it.',
    needAmount: 'Start with an amount, like 12.50 coffee.',
    needPayee: 'Add what it was for, like 12.50 coffee.',
    category: 'Category',
    account: 'Account',
    uncategorized: 'No category',
    /** Announced to screen readers after adding: "Added −€12.50, Coffee". */
    added: 'Added {{amount}}, {{payee}}',
    /** After Undo: "Removed −€12.50, Coffee". */
    removed: 'Removed {{amount}}, {{payee}}',
    undo: 'Undo',
    noAccount: 'Quick add needs an account to put things in.',
  },
  /** One per Account['type']. */
  toast: {
    /** The toast area's label for screen readers; Radix fills in the hotkey (F8). */
    region: 'Notifications ({hotkey})',
    undo: 'Undo',
    dismiss: 'Dismiss',
    deleted: 'Transaction deleted',
    deletedTransfer: 'Transfer deleted',
  },
  accountTypes: {
    checking: 'Card or current account',
    savings: 'Savings',
    credit: 'Credit card',
    cash: 'Cash',
  },
  accountForm: {
    title: 'Add account',
    description: 'Amounts in this account will be in its currency.',
    name: 'Name',
    nameRequired: 'Give it a name, like "Swedbank card".',
    type: 'Type',
    currency: 'Currency',
    balance: 'Balance today',
    balanceHint: 'What your bank shows right now. Leave it empty to start from zero.',
    balanceInvalid: "That doesn't look like an amount. Try something like 1250.50.",
    save: 'Add account',
    cancel: 'Cancel',
  },
  /** The default categories, named in the language the vault was created in. */
  defaults: {
    groups: {
      food: 'Food',
      home: 'Home',
      gettingAround: 'Getting around',
      health: 'Health',
      lifestyle: 'Lifestyle',
      income: 'Income',
    },
    categories: {
      groceries: 'Groceries',
      eatingOut: 'Eating out',
      homeAndBills: 'Home and bills',
      transport: 'Transport',
      health: 'Health',
      shopping: 'Shopping',
      fun: 'Fun',
      subscriptions: 'Subscriptions',
      travel: 'Travel',
      gifts: 'Gifts',
      salary: 'Salary',
      otherIncome: 'Other income',
    },
  },
  errors: {
    storageUnavailable:
      "This browser isn't letting Pillowfund save data on this device. Private windows sometimes block it; a regular window should work.",
  },
  /** Developer tools in Settings, only in development builds. */
  dev: {
    title: 'Developer tools',
    note: 'Only in development builds.',
    loadSample: 'Load sample data',
    clear: 'Clear data on this device',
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
