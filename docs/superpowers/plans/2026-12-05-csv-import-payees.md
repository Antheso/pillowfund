# CSV import 6.3: payees and categories — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Imported rows arrive with clean payee names and a guessed category, both editable in Review, and a rename is remembered as a `PayeeRule` for the next import.

**Architecture:** Pure functions in `packages/core/src/import/`. They normalize the bank text, resolve a clean name (rule, merchant dictionary, cleanup, raw text) and guess a category (rule, history, dictionary, MCC, everyday words). The worker's draft request runs them right after `draftImport`, so a 20,000-row file is named off the main thread. Review gets a payee field and a category select per row. Saving the import also saves the rules that renames produce.

**Tech Stack:** TypeScript strict, Vitest, React 19 with the React Compiler, the existing import worker.

**Spec:** `docs/superpowers/specs/2026-12-04-csv-import-design.md` (section 6.3, Errors and copy, Testing)

## Global Constraints

- `packages/core` stays pure: no DOM types, no browser APIs except `crypto.subtle` (already declared in `import/hash.ts`).
- Every string goes through i18n, in English and Ukrainian. Sentence case; no "please", "successfully" or exclamation marks.
- Colors come only from theme tokens. Red only for form errors.
- No narrating comments; comments explain why. No pointless wrapper elements.
- Test fixtures use invented payees and numbers. Public chain names (Rimi, Maxima, Silpo…) are fine, since the dictionary is built from them. Never use a person's name, a real card number or a phone number from a statement.
- `normalizeBankText` decides payee-rule IDs, so its output must not change once released. Its tests pin the exact output.
- No new dependencies.
- No commit until Bohdan approves. 6.3 is one commit: "Clean up payees and guess categories on import".
- Shell: `source ~/.nvm/nvm.sh && nvm use`. Tests run with `pnpm exec vitest run <path>` from `web/`. Run `just check` from the repo root before review.

## Spec changes

- **History lookup:** "the category most recently used for the same clean payee in the account history" becomes **the user's whole history, across accounts**. Shopping at Rimi with a different card is still Groceries.
- **One more guess at the end of the list:** after the MCC comes **the quick-add everyday words** (`categoryKeywords`), so "Corner Coffee" lands in Eating out. Quick add already does this, and it costs nothing.
- **Renames apply to every row with the same bank text.** Renaming one row renames all rows whose normalized text matches, since that's what the rule will do next time. Choosing a category also fills it in on same-text rows whose category hasn't been picked by hand.

Update the spec's 6.3 section with these three points in the same commit.

## Scope note

This plan gives full code for the core functions and the data path. For the Review screen it gives the exact behavior, copy and tests. Markup follows `docs/mockups/ImportReview.dc.html` and the existing Review step.

---

### Task 1: Shared pieces of category guessing

**Files:**

- Modify: `web/packages/core/src/transactions/quickAdd.ts` (extract three helpers from `guessCategory`, behavior unchanged)
- Modify: `web/packages/core/src/index.ts` (export them)
- Test: existing `quickAdd.test.ts` still passes; add tests for the helpers

**Interfaces:**

- Produces:

```ts
/** Active categories of the kind an amount needs: income for money in, expense otherwise. */
export function usableCategories(
  categories: readonly Category[],
  amount: Cents,
): Map<string, Category>;
/** How payees are compared: trimmed, lowercased, single spaces. */
export function payeeKey(text: string): string;
/** A default category whose everyday words appear in the payee (see `categoryKeywords`). */
export function keywordCategory(
  payee: string,
  usable: ReadonlyMap<string, Category>,
): string | null;
```

`guessCategory` is rewritten to use these three, with the same order and results. `payeeKey` replaces the private `normalize`.

- [ ] **Step 1:** Add tests: `usableCategories` drops archived categories and those of the wrong kind; `payeeKey('  Corner   COFFEE ')` is `'corner coffee'`; `keywordCategory('corner coffee', usable)` is `'default:eatingOut'`, and `null` when Eating out isn't usable.
- [ ] **Step 2:** Run them and see them fail.
- [ ] **Step 3:** Extract the helpers and export them.
- [ ] **Step 4:** Run `quickAdd.test.ts` plus the new tests; all pass.

### Task 2: Normalizing bank text, and the payee-rule ID

**Files:**

- Create: `web/packages/core/src/import/payees.ts`
- Test: `web/packages/core/src/import/payees.test.ts`

**Interfaces:**

- Consumes: `sha256Hex` from `./hash.ts`
- Produces:

```ts
/** Bank text as a payee rule matches it. Never change the output: rule IDs depend on it. */
export function normalizeBankText(text: string): string;
/** `payee:` plus the first 32 hex characters of SHA-256 of the normalized text. */
export function payeeRuleId(match: string): Promise<string>;
```

```ts
const phone = /\+?\d[\d\s()-]{7,}\d/g;
// "4169 58** **** 1234", "*1234": masked card numbers.
const cardMask = /[\d*]*\*{2,}[\d*]*|\*\d{2,4}\b/g;
// A postcode (optionally "LT-") near the end, with at most two words (the city) after it.
const trailingPostcode = /^(\S.*?)\s+(?:lt-?)?\d{4,}(?:\s+\p{L}+){0,2}$/iu;
const longNumber = /\d{4,}/g;
const quotes = /["'«»„“”]/g;
const separators = /[,;:]/g;

/**
 * Bank text without the parts that change between payments to the same place: phone
 * numbers, masked card numbers, postcodes with the city after them, and other runs of four
 * or more digits (terminal IDs). Keeps the case; callers lowercase when they need to.
 */
export function stripNoise(text: string): string {
  const cleaned = text
    .replace(quotes, ' ')
    .replace(separators, ' ')
    .replace(phone, ' ')
    .replace(cardMask, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const withoutCity = trailingPostcode.exec(cleaned)?.[1] ?? cleaned;
  return withoutCity
    .replace(longNumber, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.\-/]+|[\s.\-/]+$/g, '');
}

export function normalizeBankText(text: string): string {
  return stripNoise(text.toLowerCase());
}

export async function payeeRuleId(match: string): Promise<string> {
  return `payee:${(await sha256Hex(match)).slice(0, 32)}`;
}
```

- [ ] **Step 1:** Write the failing tests. Each line pins an exact output:

| Input                               | `normalizeBankText`                                         |
| ----------------------------------- | ----------------------------------------------------------- |
| `'MAXIMA LT, UAB'`                  | `'maxima lt uab'`                                           |
| `'Kavos namai 4169 58** **** 1234'` | `'kavos namai'`                                             |
| `'TAXI +370 612 34567'`             | `'taxi'`                                                    |
| `'RIMI HYPER 01234 VILNIUS'`        | `'rimi hyper'`                                              |
| `'RIMI HYPER LT-01234 VILNIUS'`     | `'rimi hyper'`                                              |
| `'Сільпо  Київ'`                    | `'сільпо київ'`                                             |
| `'APPLE.COM/BILL'`                  | `'apple.com/bill'`                                          |
| `'UAB "Kavos namai"'`               | `'uab kavos namai'`                                         |
| `'Terminal 00012345 Green Grocer'`  | `'terminal green grocer'`                                   |
| `'01234 Kaunas'`                    | `'kaunas'` (nothing before the postcode, so the city stays) |

Also: `payeeRuleId('rimi hyper')` matches `/^payee:[0-9a-f]{32}$/` and is stable across calls.

- [ ] **Step 2:** Run them and see them fail.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run them; they pass. Adjust the regexes, not the table, if a line fails, unless the table itself is wrong; in that case say so in the review.

### Task 3: The merchant dictionary and MCC defaults

**Files:**

- Create: `web/packages/core/src/import/merchants.ts`
- Test: `web/packages/core/src/import/merchants.test.ts`

**Interfaces:**

- Produces:

```ts
type CategoryKey = keyof (typeof messages)['en']['defaults']['categories'];

export interface Merchant {
  /** The clean name: "Rimi". */
  name: string;
  /** Whole words in normalized bank text: `'rimi'`, `'bolt food'`. */
  match: readonly string[];
  category: CategoryKey;
}

/** Public chains in Lithuania and Ukraine. Order matters: specific names before short ones. */
export const merchants: readonly Merchant[];
/** The first merchant whose words appear, as whole words, in normalized bank text. */
export function findMerchant(normalized: string): Merchant | undefined;
/** A default category for a card payment's merchant category code. */
export function mccCategory(mcc: string): CategoryKey | undefined;
```

Matching is by whole words: `` ` ${normalized} `.includes(` ${word} `) ``. So `'iki'` matches `'iki express'` and not `'ikimokyklinis'`.

The starting list. Bohdan can add to it later; each entry is public chain data:

```ts
export const merchants: readonly Merchant[] = [
  { name: 'Bolt Food', match: ['bolt food'], category: 'eatingOut' },
  { name: 'Uber Eats', match: ['uber eats'], category: 'eatingOut' },
  { name: 'Wolt', match: ['wolt'], category: 'eatingOut' },
  { name: 'Glovo', match: ['glovo'], category: 'eatingOut' },
  { name: "McDonald's", match: ['mcdonalds', 'mcdonald s', 'mcdonald'], category: 'eatingOut' },
  { name: 'Rimi', match: ['rimi'], category: 'groceries' },
  { name: 'Maxima', match: ['maxima'], category: 'groceries' },
  { name: 'Lidl', match: ['lidl'], category: 'groceries' },
  { name: 'Iki', match: ['iki'], category: 'groceries' },
  { name: 'Norfa', match: ['norfa'], category: 'groceries' },
  { name: 'Silpo', match: ['silpo', 'сільпо'], category: 'groceries' },
  { name: 'ATB', match: ['atb', 'атб'], category: 'groceries' },
  { name: 'Novus', match: ['novus'], category: 'groceries' },
  { name: 'Varus', match: ['varus'], category: 'groceries' },
  { name: 'Auchan', match: ['auchan', 'ашан'], category: 'groceries' },
  { name: 'Bolt', match: ['bolt'], category: 'transport' },
  { name: 'Uber', match: ['uber'], category: 'transport' },
  { name: 'Circle K', match: ['circle k'], category: 'transport' },
  { name: 'Viada', match: ['viada'], category: 'transport' },
  { name: 'Neste', match: ['neste'], category: 'transport' },
  { name: 'WOG', match: ['wog'], category: 'transport' },
  { name: 'OKKO', match: ['okko'], category: 'transport' },
  { name: 'Ukrzaliznytsia', match: ['ukrzaliznytsia', 'укрзалізниця'], category: 'travel' },
  { name: 'Telia', match: ['telia'], category: 'homeAndBills' },
  { name: 'Kyivstar', match: ['kyivstar', 'київстар'], category: 'homeAndBills' },
  { name: 'Ignitis', match: ['ignitis'], category: 'homeAndBills' },
  { name: 'Nova Poshta', match: ['nova poshta', 'нова пошта'], category: 'shopping' },
  { name: 'Rozetka', match: ['rozetka', 'розетка'], category: 'shopping' },
  { name: 'IKEA', match: ['ikea'], category: 'shopping' },
  { name: 'Pigu.lt', match: ['pigu.lt', 'pigu'], category: 'shopping' },
  { name: 'Eurovaistinė', match: ['eurovaistine', 'eurovaistinė'], category: 'health' },
  { name: 'Camelia', match: ['camelia'], category: 'health' },
  { name: 'Benu', match: ['benu'], category: 'health' },
  { name: 'Netflix', match: ['netflix', 'netflix.com'], category: 'subscriptions' },
  { name: 'Spotify', match: ['spotify'], category: 'subscriptions' },
  { name: 'Apple', match: ['apple.com/bill'], category: 'subscriptions' },
];
```

MCC defaults (public ISO 18245 codes), as a `Record<string, CategoryKey>`:

- groceries: 5411, 5422, 5441, 5451, 5462, 5499
- eatingOut: 5812, 5813, 5814
- transport: 4111, 4121, 4131, 5541, 5542, 7523
- homeAndBills: 4814, 4900
- subscriptions: 4899, 5815, 5817, 5818
- health: 5912, 8011, 8021, 8062, 8099
- shopping: 5311, 5651, 5691, 5732, 5942, 5945, 5999
- fun: 7832, 7922, 7991, 7997
- travel: 4411, 4511, 4722, 7011
- gifts: 5992

- [ ] **Step 1:** Write the failing tests:
  - `findMerchant('rimi hyper')?.name` is `'Rimi'`;
  - `'bolt food vilnius'` gives `'Bolt Food'`, not `'Bolt'`;
  - `'ikimokyklinis darzelis'` gives `undefined`;
  - `'сільпо київ'` gives `'Silpo'`;
  - `mccCategory('5411')` is `'groceries'`, and `mccCategory('0000')` is `undefined`;
  - every entry's `match` words are already normalized: `normalizeBankText(word) === word`.
- [ ] **Step 2–4:** See them fail, implement, see them pass.

### Task 4: Clean payee names

**Files:**

- Modify: `web/packages/core/src/import/payees.ts`
- Test: `payees.test.ts`

**Interfaces:**

- Consumes: `stripNoise`, `normalizeBankText`, `findMerchant`
- Produces:

```ts
export interface ResolvedPayee {
  /** The bank text normalized: what a payee rule matches. */
  match: string;
  /** The clean name: "Rimi". */
  payee: string;
  /** The rule's or the dictionary's category, when either gives one. */
  categoryId?: string;
}

/**
 * A payee name from bank text, in order: the user's rule for the normalized text, the
 * merchant dictionary, cleanup (legal forms dropped, capitals fixed), the raw text.
 */
export function resolvePayee(text: string, rules: ReadonlyMap<string, PayeeRule>): ResolvedPayee;
/** Bank text tidied for display: noise and legal forms out, ALL CAPS in title case. */
export function cleanUpPayee(text: string): string;
```

```ts
// Legal forms in Lithuania, Latvia, Estonia, Ukraine and common English ones, as whole words.
const legalForms = new Set([
  'uab',
  'ab',
  'mb',
  'iį',
  'vši',
  'všį',
  'vsi',
  'sia',
  'oü',
  'tov',
  'тов',
  'фоп',
  'пп',
  'llc',
  'ltd',
  'inc',
  'gmbh',
]);

export function cleanUpPayee(text: string): string {
  const words = stripNoise(text)
    .split(' ')
    .filter((word) => word !== '' && !legalForms.has(word.toLowerCase().replace(/\.$/, '')));
  const joined = words.join(' ');
  if (joined === '') return text.trim();
  const shouting = /\p{Lu}/u.test(joined) && !/\p{Ll}/u.test(joined);
  return shouting ? titleCase(joined) : joined;
}

function titleCase(text: string): string {
  return text
    .toLowerCase()
    .replace(
      /(^|[\s-])(\p{L})/gu,
      (_, before: string, letter: string) => before + letter.toUpperCase(),
    );
}

export function resolvePayee(text: string, rules: ReadonlyMap<string, PayeeRule>): ResolvedPayee {
  const match = normalizeBankText(text);
  const rule = rules.get(match);
  if (rule)
    return { match, payee: rule.payee, ...(rule.categoryId && { categoryId: rule.categoryId }) };
  const merchant = findMerchant(match);
  if (merchant)
    return { match, payee: merchant.name, categoryId: defaultCategoryId(merchant.category) };
  return { match, payee: cleanUpPayee(text) };
}
```

`rules` is keyed by `rule.match`; the caller builds the map once per import.

- [ ] **Step 1:** Write the failing tests. `cleanUpPayee`:

| Input                          | Output                                   |
| ------------------------------ | ---------------------------------------- |
| `'UAB "KAVOS NAMAI"'`          | `'Kavos Namai'`                          |
| `'SIA Green Grocer'`           | `'Green Grocer'`                         |
| `'ТОВ "ЗЕЛЕНИЙ КУТОЧОК"'`      | `'Зелений Куточок'`                      |
| `'KAVINE 4169 58** **** 1234'` | `'Kavine'`                               |
| `'Book Nook'`                  | `'Book Nook'`                            |
| `'1234'`                       | `'1234'` (nothing left, so the raw text) |

`resolvePayee`:

- a rule for `'kavos namai'` wins over cleanup and carries its category;
- `'RIMI HYPER 01234 VILNIUS'` gives `{ match: 'rimi hyper', payee: 'Rimi', categoryId: 'default:groceries' }`;
- unknown text gives the cleaned name and no category.
- [ ] **Step 2–4:** See them fail, implement, see them pass.

### Task 5: Naming drafts, guessing categories, and rules from renames

**Files:**

- Create: `web/packages/core/src/import/names.ts`
- Modify: `web/packages/core/src/index.ts` (export Tasks 2–5)
- Test: `web/packages/core/src/import/names.test.ts`

**Interfaces:**

- Consumes: `ImportDraft`, `resolvePayee`, `payeeRuleId`, `mccCategory`, `usableCategories`, `payeeKey`, `keywordCategory`, `defaultCategoryId`
- Produces:

```ts
export interface NameInput {
  rules: readonly PayeeRule[];
  categories: readonly Category[];
  /** Every transaction, across accounts: what this payee was filed under before. */
  history: readonly Transaction[];
}

/** A draft as Review shows it: with a clean payee and a category to edit. */
export interface NamedDraft extends ImportDraft {
  /** The bank text normalized: what a payee rule matches. */
  match: string;
  /** The name to save; starts as resolved, the user may rename it. */
  payee: string;
  /** The name resolution gave, to tell a rename from the start. */
  resolvedPayee: string;
  categoryId: string | null;
  /** The user picked it; renames and choices on other rows leave it alone. */
  categoryChosen: boolean;
}

export function nameDrafts(drafts: readonly ImportDraft[], input: NameInput): NamedDraft[];
/** Renames this row and every row with the same bank text. */
export function renamePayee(
  drafts: readonly NamedDraft[],
  index: number,
  payee: string,
): NamedDraft[];
/** Sets this row's category, and fills it in on same-text rows nobody chose for yet. */
export function chooseCategory(
  drafts: readonly NamedDraft[],
  index: number,
  categoryId: string | null,
): NamedDraft[];
/**
 * The rules an import saves: one per renamed bank text, carrying a category chosen on one of
 * its rows, else the existing rule's. Unchanged names make no rule.
 */
export function payeeRulesFrom(
  drafts: readonly NamedDraft[],
  existing: readonly PayeeRule[],
): Promise<PayeeRule[]>;
```

`nameDrafts` guesses a category in this order, keeping only `usableCategories(categories, row.amount)`:

1. the rule's or dictionary's category from `resolvePayee`;
2. the latest categorized transaction in `history` with the same `payeeKey` as the resolved payee;
3. `mccCategory(row.hints?.mcc)`;
4. `keywordCategory(payeeKey(resolved payee))`;
5. otherwise `null`.

The rule's category counts only when it's usable. A dictionary category is a default category's ID, which may be archived; it is skipped then.

History lookup has to be fast for 20,000 rows against 20,000 transactions. Build a map once:

```ts
/** `${kind}\u001f${payeeKey}` → the latest usable category for that payee. */
function categoryHistory(history: readonly Transaction[], categories: readonly Category[]) {
  const active = new Map(
    categories.filter((category) => !category.archived).map((category) => [category.id, category]),
  );
  const latest = new Map<string, { categoryId: string; date: IsoDate }>();
  for (const transaction of history) {
    const category =
      transaction.categoryId === null ? undefined : active.get(transaction.categoryId);
    if (!category || transaction.transferId !== undefined) continue;
    const key = joinKey(category.kind, payeeKey(transaction.payee));
    const seen = latest.get(key);
    if (!seen || transaction.date >= seen.date)
      latest.set(key, { categoryId: category.id, date: transaction.date });
  }
  return latest;
}
```

Transfers (`transferId` set) never count as spending, so they don't teach categories.

- [ ] **Step 1:** Write the failing tests:
  - a Rimi row is named `'Rimi'` with Groceries;
  - with an archived Groceries, the Rimi row has no category;
  - a row whose cleaned payee matches a history transaction gets that transaction's category, the latest one when there are several;
  - an income row (+1250.00, `'Darbdavys'`) never gets an expense category from history or keywords;
  - MCC `5812` on unknown text gives Eating out;
  - `'Corner Coffee'` with no history gives Eating out (keywords);
  - a rule's category wins over history;
  - `renamePayee` renames every row with the same `match` and no others;
  - `chooseCategory` fills same-match rows that aren't `categoryChosen` and leaves chosen ones alone;
  - `payeeRulesFrom`:
    - one rule per renamed match, with the ID from `payeeRuleId`;
    - the category chosen on a row of that match goes on the rule;
    - an existing rule's category is kept when none was chosen;
    - no rule for a name cleared to `''` or unchanged.
  - A 20,000-row by 20,000-transaction run finishes in under a second (a plain timing assertion with generous slack, to catch an accidental quadratic loop).
- [ ] **Step 2–4:** See them fail, implement, see them pass. Run all core tests.

### Task 6: The worker names drafts; saving uses the names

**Files:**

- Modify: `web/apps/web/src/screens/import/importClient.ts`: the `draft` request becomes `{ kind: 'draft'; input: DraftInput; names: NameInput }`, answered with `nameDrafts(await draftImport(input), names)`. `draftImportRows(input, names)` returns `Promise<NamedDraft[]>`.
- Modify: `wizardState.ts`: Review's `drafts` becomes `NamedDraft[]`.
- Modify: `importRecords.ts`: the payee comes from `draft.payee.trim() || draft.resolvedPayee` and the category from `draft.categoryId`.
- Modify: `ImportWizard.tsx`:
  - `review` passes `{ rules: useCollection('payeeRules'), categories: useCollection('categories'), history: transactions }`;
  - `save` saves the transactions, then `payeeRulesFrom(drafts, rules)`, then the toast;
  - Undo still removes only the transactions (spec: rules are preferences, not data).
- Tests: `importClient.test.ts` (drafts come back named), `importRecords.test.ts` (payee and category taken from the draft; a cleared payee falls back to `resolvedPayee`).

- [ ] **Step 1–4:** Write failing tests, see them fail, implement, see them pass. Then run all web tests, since the existing wizard tests now see cleaned names: the Revolut fixtures' "Coffee Corner" stays "Coffee Corner".

### Task 7: Payee and category in Review

**Files:**

- Modify: `web/apps/web/src/screens/import/ReviewStep.tsx`
- Modify: `en.ts`, `uk.ts`
- Test: `ImportWizard.test.tsx`

**Behavior (mockup `ImportReview.dc.html`):**

- **Each row:**
  - the include tick;
  - a payee text field (`Input`, `maxLength={maxPayeeLength}`, label "Payee, {{date}}, {{amount}}" for screen readers);
  - a category select (`NativeSelect` with `CategoryOptions`, only usable categories for the row's sign, `noneLabel` "Pick a category", label "Category for {{payee}}");
  - the date and the reason in muted text;
  - the amount.
- **Layout:** on wide screens the payee and category sit side by side. On phones they stack under the payee line, full width, with the amount at the top right.
- **Editing:** typing in a payee calls `renamePayee`, and choosing a category calls `chooseCategory`, so rows with the same bank text follow.
- **Skipped rows** (any `reason`) keep their fields editable, since ticking one brings it in.
- **Summary:** adds "{{count}} need a category", counting ticked rows without a category, shown only when not zero.
- **Under the list:** "Categories are guessed from what you've filed before. Renamed payees are remembered for next time."

**Copy:**

| Key                           | English                                                                                            | Ukrainian                                                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `import.review.needCategory`  | `_one` "{{count}} needs a category", `_other` "{{count}} need a category"                          | `_one` "{{count}} потребує категорії", `_few`/`_many` "{{count}} потребують категорії", `_other` "{{count}} потребує категорії" |
| `import.review.payeeLabel`    | Payee, {{date}}, {{amount}}                                                                        | Отримувач, {{date}}, {{amount}}                                                                                                 |
| `import.review.categoryLabel` | Category for {{payee}}                                                                             | Категорія для {{payee}}                                                                                                         |
| `import.review.pickCategory`  | Pick a category                                                                                    | Виберіть категорію                                                                                                              |
| `import.review.hint`          | Categories are guessed from what you've filed before. Renamed payees are remembered for next time. | Категорії підбираються за тим, як ви записували раніше. Перейменованих отримувачів буде запамʼятано.                            |

- [ ] **Step 1:** Write the failing tests. Each uses an invented Revolut-format file with these descriptions: `'UAB "KAVOS NAMAI"'` twice, `'RIMI HYPER 01234 VILNIUS'`, and `'Green Grocer'`.
  - Review shows "Kavos Namai" twice with "Pick a category"; "Rimi" with Groceries; "Green Grocer" with Groceries (keyword `grocer`); and "2 need a category".
  - Renaming the first Kavos row to "Kavos" renames both. Choosing Eating out on one fills both. Importing saves 4 transactions with those payees and categories, plus one `PayeeRule` `{ match: 'uab kavos namai', payee: 'Kavos', categoryId: 'default:eatingOut' }`.
  - A second import of a new file with the same Kavos text, after the first import is undone, shows "Kavos" with Eating out (the rule survives Undo).
  - An income row offers only income categories.
- [ ] **Step 2–4:** See them fail, implement, see them pass.

### Task 8: Full check, browser, review

- [ ] **Step 1:** Run `just check`.
- [ ] **Step 2:** In the browser (Playwright script in the scratchpad), import an invented 150-row file with merchant names, legal forms and masked card numbers, at desktop and phone widths. Check the Review rows' layout at both widths, that renaming is quick with 150 rows shown, and that there are no console errors. Time a 20,000-row invented file from Continue to Review.
- [ ] **Step 3:** Update the spec's 6.3 section ("Spec changes" above).
- [ ] **Step 4:** Show Bohdan, and commit on approval: "Clean up payees and guess categories on import".
