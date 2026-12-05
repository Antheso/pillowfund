# CSV import 6.4: transfers — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An imported row that is the other side of a transaction already in another account is linked to it as a transfer, so it never counts as spending. Links between currencies are suggested, not made.

**Architecture:**

- **Core:**
  - `matchTransfers` runs in the worker right after `nameDrafts` and adds a `transfer` to the drafts that match.
  - `linkSides` turns an imported row and an existing transaction into the two sides of a transfer.
- **Web:**
  - Review shows a "Transfer to Savings (+€50.00)" tick in place of the payee and category.
  - Saving writes the new rows and the updated existing sides.
  - Undo removes the new rows and puts the existing sides back from a snapshot.

**Tech Stack:** TypeScript strict, Vitest, React 19 with the React Compiler, the import worker.

**Spec:** `docs/superpowers/specs/2026-12-04-csv-import-design.md` (section 6.4, the Undo line in 6.2)

## Global Constraints

- `packages/core` stays pure: no DOM types, no browser APIs.
- Every string goes through i18n, in English and Ukrainian. Sentence case; no "please", "successfully" or exclamation marks.
- Colors come only from theme tokens.
- No narrating comments; comments explain why.
- A transfer is two transactions sharing a `transferId`, with `payee: ''` and `categoryId: null`, as `transferRecords` makes them. It never counts as spending.
- Fixtures are invented.
- No commit until Bohdan approves. 6.4 is one commit: "Link transfers on import".
- Shell: `source ~/.nvm/nvm.sh && nvm use`. Tests run with `pnpm exec vitest run <path>` from `web/`. Run `just check` from the repo root. Format `docs/` files with `pnpm exec prettier --config .prettierrc.json` from `web/`.

## Spec changes

- **Each side keeps its own date.** The spec says linking "uses `transferRecords` with the existing side passed as `existing`". That function gives both sides one date and replaces the note, but banks often post the two sides a day apart, so linking would quietly move the existing transaction's date. Instead, a small `linkSides` sets the shared `transferId`, clears payee and category, and keeps each side's date, amount, note, ID and import hashes. The Transactions list already shows sides on different days separately (`listItems` joins only same-day sides).
- **No pairing rows within one file.** The wizard imports one part of a file (one Revolut product) into one account at a time, so two rows of the same import never belong to different accounts. Importing the other part later links it to the rows of the first import, which the "Only one side yet" rule already covers.
- **Ambiguous matches stay unlinked.** When two existing transactions fit a row equally well (same distance in days), the row is left unlinked. A wrong link is worse than a missing one. Between currencies, a suggestion needs exactly one candidate.

Write these into the spec's 6.4 section in the same commit.

## Matching rules (from the spec, made exact)

A draft is a candidate when its `reason` is undefined, which leaves out duplicates and rows in other currencies. Existing transactions are candidates when they are in another active account, have no `transferId`, and haven't been taken by an earlier draft. Drafts are matched in file order.

- **Same currency (linked by default):**
  - The other account has the same currency as the target account.
  - The amount is exactly the opposite.
  - The dates are at most three days apart.
  - The closest date wins; a tie leaves the draft unlinked.
- **Different currencies (suggested, unticked):**
  - The bank's hints say transfer (`row.hints?.transfer`: Monobank MCC 4829, Revolut transfer and top-up types).
  - The other account is in the other supported currency.
  - Its transaction has the opposite sign and the same date.
  - Exactly one candidate, else none.

To stay fast at 20,000 by 20,000, index the existing candidates once: same-currency ones by amount, and other-currency ones by date.

---

### Task 1: Matching drafts to existing transactions

**Files:**

- Create: `web/packages/core/src/import/transfers.ts`
- Modify: `web/packages/core/src/import/names.ts` (`NamedDraft` gains `transfer?: DraftTransfer`)
- Modify: `web/packages/core/src/index.ts`
- Test: `web/packages/core/src/import/transfers.test.ts`

**Interfaces:**

```ts
/** The existing transaction a draft looks like the other side of. */
export interface DraftTransfer {
  transactionId: string;
  accountId: string;
  /** Linked on import. Same-currency matches start linked; matches across currencies don't. */
  link: boolean;
}

export interface TransferMatchInput {
  /** The account the file goes into. */
  accountId: string;
  accounts: readonly Account[];
  /** Every transaction (the worker already has them as `NameInput.history`). */
  transactions: readonly Transaction[];
}

export function matchTransfers(
  drafts: readonly NamedDraft[],
  input: TransferMatchInput,
): NamedDraft[];

/** Ticks or unticks a draft's transfer link. */
export function linkTransfer(
  drafts: readonly NamedDraft[],
  index: number,
  link: boolean,
): NamedDraft[];
```

```ts
const maxDays = 3;

export function matchTransfers(
  drafts: readonly NamedDraft[],
  input: TransferMatchInput,
): NamedDraft[] {
  const accounts = new Map(input.accounts.map((account) => [account.id, account]));
  const target = accounts.get(input.accountId);
  if (!target) return [...drafts];
  // Indexed once, so 20,000 rows against 20,000 transactions stay fast.
  const byAmount = new Map<Cents, Transaction[]>();
  const byDate = new Map<IsoDate, Transaction[]>();
  for (const transaction of input.transactions) {
    const account = accounts.get(transaction.accountId);
    if (!account || account.archived || account.id === target.id) continue;
    if (transaction.transferId !== undefined) continue;
    if (account.currency === target.currency) push(byAmount, transaction.amount, transaction);
    else push(byDate, transaction.date, transaction);
  }
  const taken = new Set<string>();

  return drafts.map((draft) => {
    if (draft.reason !== undefined) return draft;
    const { amount, date, hints } = draft.row;
    const near = (byAmount.get(-amount) ?? [])
      .filter((candidate) => !taken.has(candidate.id))
      .map((candidate) => ({ candidate, days: daysBetween(candidate.date, date) }))
      .filter(({ days }) => days <= maxDays)
      .sort((a, b) => a.days - b.days);
    const [best, second] = near;
    if (best && best.days !== second?.days) {
      taken.add(best.candidate.id);
      return { ...draft, transfer: side(best.candidate, true) };
    }
    if (!hints?.transfer) return draft;
    const across = (byDate.get(date) ?? []).filter(
      (candidate) => !taken.has(candidate.id) && Math.sign(candidate.amount) === -Math.sign(amount),
    );
    if (across.length !== 1 || !across[0]) return draft;
    taken.add(across[0].id);
    return { ...draft, transfer: side(across[0], false) };
  });
}
```

The helpers. `model/dates.ts` has no day difference yet, so add `daysBetween` there with a test:

```ts
function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

const side = (transaction: Transaction, link: boolean): DraftTransfer => ({
  transactionId: transaction.id,
  accountId: transaction.accountId,
  link,
});

// model/dates.ts
/** Whole days between two dates, either order: `daysBetween('2026-11-30', '2026-12-02')` is 2. */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  const day = (date: IsoDate) =>
    Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
  return Math.abs(day(a) - day(b)) / 86_400_000;
}
```

- [ ] **Step 1:** Write the failing tests. Fixtures: a target account `card` (EUR), `savings` (EUR), `hryvnia` (UAH), and an archived `old` (EUR).
  - **Same currency:**
    - −€50 on 2 Nov in `card` links to +€50 on 3 Nov in `savings` (`link: true`).
    - +€50 four days away doesn't link.
    - +€49.99 doesn't link.
  - **Closest wins:** +€50 on 2 Nov and on 4 Nov → the 2 Nov one. Two at the same distance (1 Nov and 3 Nov) → no link.
  - **Excluded candidates:**
    - an existing transaction that already has a `transferId`;
    - one in the target account;
    - one in an archived account;
    - a draft with a `reason`.
  - **Each existing transaction links once:** two −€50 drafts and one +€50 → only the first draft links.
  - **Across currencies:**
    - a −€50 draft with `hints.transfer` and one +₴2,300 on the same day in `hryvnia` → `link: false`;
    - without the hint → nothing;
    - two UAH candidates that day → nothing.
  - **`linkTransfer`** flips `link` on the one row only.
  - **Speed:** 20,000 drafts against 20,000 transactions finish in under a second (`Date.now()`).
- [ ] **Step 2–4:** See them fail, implement, see them pass.

### Task 2: Making the sides

**Files:**

- Modify: `web/packages/core/src/import/transfers.ts`
- Test: `transfers.test.ts`

**Interfaces:**

```ts
/**
 * Two transactions as the sides of one transfer: a shared new `transferId`, no payee and no
 * category, as every transfer has. Each keeps its own date, amount, note, ID and import
 * hashes, since banks often post the two sides a day apart.
 */
export function linkSides(imported: Transaction, existing: Transaction): [Transaction, Transaction];
```

```ts
export function linkSides(
  imported: Transaction,
  existing: Transaction,
): [Transaction, Transaction] {
  const transferId = newId();
  const asSide = (transaction: Transaction): Transaction => ({
    ...transaction,
    payee: '',
    categoryId: null,
    transferId,
  });
  return [asSide(imported), asSide(existing)];
}
```

- [ ] **Step 1:** Write the failing test: both sides share a new `transferId`, have an empty payee and no category, and keep their own `id`, `date`, `amount`, `note`, `importHash` and `importId`.
- [ ] **Step 2–4:** See it fail, implement, see it pass.

### Task 3: The worker matches; saving links; Undo restores

**Files:**

- Modify: `web/apps/web/src/screens/import/importClient.ts`:
  - the `draft` request gains `accountId: string` and `accounts: Account[]`;
  - it answers with `matchTransfers(nameDrafts(await draftImport(input), names), { accountId, accounts, transactions: names.history })`.
- Modify: `web/apps/web/src/screens/import/importRecords.ts`:

```ts
export interface ImportChanges {
  /** Everything to save: the new transactions and the existing sides they link to. */
  save: Transaction[];
  /** The new transactions' IDs, which Undo removes. */
  added: string[];
  /** The existing sides as they were, which Undo puts back. */
  before: Transaction[];
}

export function importChanges(
  drafts: readonly NamedDraft[],
  accountId: string,
  transactions: readonly Transaction[],
): ImportChanges;
```

- Ticked drafts become transactions as before.
- A ticked draft with `transfer.link` whose existing transaction is still in `transactions` and still has no `transferId` goes through `linkSides`. Both results go into `save`, and the existing transaction as it was goes into `before`.
- A link whose existing side changed meanwhile, for example linked elsewhere, is dropped, and the row imports plain.
- Modify: `ImportWizard.tsx`:
  - `review` passes `accountId` and `accounts`;
  - `save` uses `importChanges`, then saves `save`;
  - the toast count is `added.length`;
  - Undo runs `writer.remove('transactions', added)` and then `writer.save('transactions', before)`.
- Tests:
  - `importRecords.test.ts`: a linked draft produces two linked sides; `before` holds the untouched existing side; an existing side that already has a `transferId` makes the row import plain; an unticked link imports plain.
  - `importClient.test.ts`: the draft answer carries `transfer` for a matching fixture.

- [ ] **Step 1–4:** Write failing tests, see them fail, implement, see them pass. Run all web tests.

### Task 4: Transfers in Review

**Files:**

- Modify: `web/apps/web/src/screens/import/ReviewStep.tsx`
- Modify: `en.ts`, `uk.ts`
- Test: `ImportWizard.test.tsx`

**Behavior:**

- **The link tick.** A row with a `transfer` shows a labelled checkbox under its fields: "Transfer to {{account}} ({{amount}})" for money out, "Transfer from {{account}} ({{amount}})" for money in. The amount is the other side's, in its own currency, with its sign, so a link across currencies shows "+₴2,300.00". Ticking it calls `linkTransfer`.
- **What a linked row shows.** While linked, the payee field and category select are hidden: transfers have neither. The muted line still shows the date.
- **Summary:** adds "{{count}} linked as transfers" when not zero. "Need a category" leaves linked rows out.
- **Links follow the row's tick.** A link on an unticked row is ignored when saving, since the row isn't imported.

**Copy:**

| Key                          | English                                                                           | Ukrainian                                                                                                                            |
| ---------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `import.review.transferTo`   | Transfer to {{account}} ({{amount}})                                              | Переказ на {{account}} ({{amount}})                                                                                                  |
| `import.review.transferFrom` | Transfer from {{account}} ({{amount}})                                            | Переказ з {{account}} ({{amount}})                                                                                                   |
| `import.review.transfers`    | `_one` "{{count}} linked as a transfer", `_other` "{{count}} linked as transfers" | `_one` "{{count}} повʼязано як переказ", `_few`/`_many` "{{count}} повʼязано як перекази", `_other` "{{count}} повʼязано як переказ" |

- [ ] **Step 1:** Write the failing tests. Seed `revolut` (EUR), `savings` (EUR) and `hryvnia` (UAH).
  - **Same currency, linked:**
    - `savings` holds +€50 on 2 Nov, "From current", filed under Other income.
    - Importing `revolutTwoPartsCsv` (Current part) into `revolut` shows a ticked "Transfer to Savings (+€50.00)", with no payee field or category on that row.
    - The summary shows "1 linked as a transfer".
    - After import, both sides share a `transferId` and have an empty payee and no category, and the `savings` side keeps its ID and date.
    - Undo removes the imported side and restores the `savings` transaction exactly, category included.
  - **Unticked link:** unticking the link shows the payee and category again, and the import saves a plain transaction while `savings` is untouched.
  - **Across currencies, suggested:**
    - `hryvnia` holds +₴2,300 on 2 Nov.
    - An invented Revolut file with one `TRANSFER` row of −€50 on 2 Nov into `revolut` (no EUR candidate) shows an unticked "Transfer to Hryvnia card (+₴2,300.00)".
    - Ticking it and importing links the two.
- [ ] **Step 2–4:** See them fail, implement, see them pass.

### Task 5: Full check, browser, review

- [ ] **Step 1:** Run `just check`.
- [ ] **Step 2:** In the browser, with the sample data loaded, import an invented file whose transfer row matches a sample transaction, at desktop and phone widths. Check the row, the import, the Transactions screen showing the transfer, Undo, and the console. Time a 20,000-row file again (matching adds to naming).
- [ ] **Step 3:** Update the spec's 6.4 section ("Spec changes" above).
- [ ] **Step 4:** Show Bohdan, and commit on approval: "Link transfers on import".
