# CSV import (build step 6)

Status: agreed in conversation on 2026-12-04, awaiting review.
Source of truth stays `docs/design.md`; this spec adds the details step 6 needs and lists the
changes it makes there.

## Goal

Someone picks a bank's CSV export, checks what will be imported, and gets clean transactions in
the right account: recognized bank formats skip straight to review, unknown ones are mapped once
and remembered, duplicates are skipped, payees are cleaned up, likely transfers are linked, and the
whole import can be undone.

## Parts

Each part is its own commit, approved separately.

| Part                      | Scope                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 6.1 Parse and match       | `packages/core`: CSV reader, bundled bank formats, user presets, drafts, currency checks, import hashes, duplicate detection |
| 6.2 Wizard                | `apps/web`: Upload, Map columns, Review, Import; Web Worker; close guardrails; toasts, with Undo here and in existing flows  |
| 6.3 Payees and categories | `packages/core` resolution and guessing, plus renaming and categories in Review                                              |
| 6.4 Transfers             | `packages/core` matching, plus transfer chips in Review                                                                      |

## Changes to `docs/design.md`

- Bundled bank formats are code in `packages/core`, not stored records. Each one has a header
  signature and a row reader, so a bank's quirks (fee columns, a separate sign column, row types,
  times in dates) don't become preset options.
- `ImportPreset` gains `header: string[]`, the file's header row as written. Its `id` is a hash of
  the normalized header, so two devices that map the same format sync one preset. A user preset
  whose header matches wins over a bundled format.
- `Transaction` gains `importId?: string`, shared by every transaction from one import, for Undo.
- Toasts: quick add, delete and import confirm with a toast that offers Undo.

## 6.1 Parse and match (`packages/core/src/import/`)

Everything here is pure: no DOM and no browser APIs except Web Crypto (`crypto.subtle`), which
exists in workers, Node and, with a polyfill, React Native.

### Reading the file

- **Encoding:** decode as UTF-8 (fatal); if that fails, decode as windows-1257 (older Baltic
  exports). Strip a BOM.
- **CSV:** RFC 4180 quoting (quoted fields, `""` escapes, newlines inside quotes); the delimiter is
  sniffed from the header line among `,` `;` and tab. Rows may be ragged (Swedbank omits trailing
  fields) and the header may end with an empty column; missing cells read as `''`.
- **Limits:** files over 5 MB or 20,000 rows stop at Upload with a kind message. A file with
  NUL characters (a spreadsheet or PDF picked by mistake) stops as unreadable.

### Formats

```ts
interface BankFormat {
  id: string; // 'revolut', 'swedbank-lt', 'monobank'
  matches(header: string[]): boolean;
  currency(header: string[]): Currency | null; // when the header tells (Monobank's "(UAH)")
  read(row: Record<string, string>): ReadRow;
}
type ReadRow =
  | {
      kind: 'row';
      date: IsoDate;
      amount: Cents;
      currency: string;
      text: string;
      note?: string;
      key: string;
      group?: string;
      hints?: { transfer?: boolean; mcc?: string };
    }
  | { kind: 'skip' };
```

- `text` is the bank's payee text before cleanup. `key` is what identifies the row for the import
  hash. `group` splits one file into several accounts (Revolut's Product).
- **Revolut:** date from Started Date; amount = Amount − Fee; only State COMPLETED; group =
  Product; currency from the Currency column; key = started timestamp, description, amount, fee,
  balance, product; transfer hint for its transfer and top-up types.
- **Swedbank (LT):** only row type `20`; sign from D/K (D out, K in); currency column; key = Record
  ID; text = Beneficiary; note = Details only when it isn't a card-payment line.
- **Monobank:** recognized by column position (MCC third, a `(CODE)` hint in the fourth), so
  English and Ukrainian exports both match; `DD.MM.YYYY HH:MM:SS`; amount = card currency
  amount; currency from the header hint; `—` reads as empty; key = date and time, description,
  amount, balance; MCC kept as a hint (4829 = transfer).
- **User presets** (`ImportPreset`): columns by index, the design's two date formats (any time
  after the date is ignored), decimal separator, signed amounts; key = date, amount, text, note.
  Separate debit/credit or D/K columns for unknown banks are out of scope.

### Drafts, currency and duplicates

- Rows become drafts: the read row plus `importHash`, `include` (ticked or not) and `reason`
  (`duplicate`, `addedByHand`, `otherCurrency`, `unsupportedCurrency`).
- **importHash** = SHA-256 (hex, first 32 chars) of `formatId`, `key` and the occurrence number of
  that key in the file, so two identical rows in one file stay two and re-importing the same file
  gives the same hashes.
- **Duplicates:** a draft whose hash already exists in the target account is unticked as
  `duplicate` ("Already in Pillowfund"). A draft with no hash match but the same amount within one
  day as a transaction without an `importHash` (entered by hand) is unticked too ("Looks like one
  you added"). Each existing transaction matches at most one draft.
- **Currency:** the file's currency comes from the format, then the header hint, then a
  single-valued currency column, else the user picks it at Map. A whole file in an unsupported
  currency stops at Upload, naming it. In a mixed file, rows in the other supported currency are
  unticked (`otherCurrency`) and rows in an unsupported one can't be ticked, with a count note.
  Letter and numeric ISO codes are read (`978` EUR, `980` UAH).
- **Account mismatch:** a file in a currency other than the chosen account's stops with a kind
  explanation and an offer to import into a new account in the file's currency.

## 6.2 Wizard (`apps/web`)

- **Where:** a dialog about 48rem wide on wide screens and a full-height sheet on phones, opened
  from Accounts and from Home's first-time import invitation. Steps: 1 · Upload, 2 · Map columns,
  3 · Review. Footer sticky on phones, as in the transaction editor.
- **Upload:** "Import into" (accounts plus "New account…"), drop zone and file button, "Your file
  is read on this device and never uploaded." When a file has several groups (Revolut products), a
  select asks which one goes into this account.
- **Map columns:** only for files no bundled format or user preset recognizes, or when the user
  asks to check a user preset's columns. Column selects for date, amount, payee and note
  (optional), date format, decimal separator, currency when unknown, and the first rows of the
  file as a preview. Continuing saves the mapping as a user preset right away ("Remember this
  format", on by default). Recognized formats go straight to Review, with step 2 shown as skipped.
- **Review:** counts ("62 new", "2 look like duplicates, skipped", "4 need a category"), then rows
  with an include tick, date, payee, category and amount. Payee and category are editable (6.3);
  date and amount are read-only. The button says "Import 62 transactions".
- **Filter on Review:** a "Show" menu narrows the rows to all, needs a category, linked as
  transfers, skipped, or one category, each with its count; "4 need a category" in the summary
  applies that filter. The rows a filter shows are fixed when it's picked, so a row stays in view
  while it's filled in; "Refresh list" appears once they no longer match and picks it again.
- **Worker:** decoding, parsing and drafting run in a module Web Worker (same origin, allowed by
  the CSP's `script-src 'self'`). The UI sends file bytes plus the target account's existing
  transactions and gets drafts back.
- **Guardrails:** with no file chosen, ×, Esc and Cancel close at once. Once a file is loaded they
  ask "Discard this import?" with "Keep importing" (focused) and "Discard"; clicking outside does
  nothing; in-app navigation is held by `useBlocker` with the same question; reload and tab close
  get the browser's `beforeunload` prompt. The file is never stored.
- **Import:** one `putMany` of all ticked drafts (and transfer sides, 6.4), all with one fresh
  `importId`, then a toast "Imported 62 transactions" with Undo.
- **Undo:** removes the imported records and puts back, from an in-memory snapshot, any existing
  transactions the import changed (transfer links). Payee rules created during the import stay;
  they are preferences, not data.
- **Toasts:** built on Radix Toast (already in `radix-ui`), announced politely, timer paused on
  hover and focus. Used for import, quick add ("Added −€12.50, Rimi", Undo) and delete in the
  editor ("Transaction deleted", Undo restores every side). Saving in the editor gets no toast.

## 6.3 Payees and categories

- **Normalizing bank text:** lowercase, collapse whitespace, remove phone numbers, masked card
  numbers and runs of four or more digits (postcodes, terminal IDs), drop a trailing city after a
  removed postcode.
- **Clean payee,** in order: the user's `PayeeRule` for the normalized text, a bundled merchant
  dictionary of public chains (small to start: Rimi, Maxima, Lidl, IKI, Bolt, Wolt, Telia,
  Silpo, ATB, Nova Poshta…), cleanup heuristics (strip legal forms such as UAB, AB, SIA, VSI, TOV,
  ФОП; fix all-caps to title case), then the raw text.
- **Category guess,** in order: the rule's or the dictionary's category, the category most
  recently used for the same clean payee anywhere in the history (across accounts: Rimi is
  Groceries whichever card paid), a default for the MCC (a short public list, mapped to the fixed
  default category IDs), quick add's everyday words, else none ("Pick a category"). Only active
  categories count, and money in only gets income categories.
- **Rules:** renaming a payee in Review creates or updates a `PayeeRule` (id = hash of the
  normalized text) when the import runs; choosing a category on a renamed row stores it on the
  rule too. Renaming one row renames every row with the same normalized text, as the rule will
  next time; choosing a category fills it in on those rows unless one was picked by hand.
- **Normalized text is fixed once released:** rule IDs are hashes of it, so changing
  normalization would orphan saved rules. Tests pin its output.

## 6.4 Transfers

- **Same currency:** a draft and a transaction in another active account with the opposite
  amount within three days, not already a transfer, link by default; the closest date wins, and
  a tie stays unlinked (a wrong link is worse than a missing one). The row shows "Transfer to Savings" and the other
  side's amount (+€50.00) in place of its payee and category, with a "Not a transfer" button.
  An unlinked candidate keeps its payee and category and adds "Could be a transfer to Savings
  +€50.00" with a "Link as transfer" button, so each row has only its include tick.
- **Different currencies:** suggested, not linked by default, when the bank's hints say transfer
  (Monobank MCC 4829, Revolut transfer types) and exactly one opposite-sign transaction in an
  account of the other currency exists on the same day. It shows as an unlinked candidate.
- **Only one side yet:** imports as a plain transaction; importing the other side later runs the
  match, so the order of imports doesn't matter. The wizard imports one part of a file (one
  Revolut product) into one account at a time, so rows of one import never pair with each other:
  the second part's import links to the first's.
- **Linking keeps each side's date:** both sides get a shared new `transferId`, no payee and no
  category, and each keeps its own date, amount, note, ID and import hashes, since banks often
  post the two sides a day apart (the Transactions list shows such sides on their own days).
  `transferRecords` isn't used here: it gives both sides one date. Undo puts the existing side
  back from a snapshot.

## Errors and copy

- Kind, specific messages for: a file that isn't CSV or can't be read, an empty file, too large,
  an unsupported currency, a currency mismatch, and a mapping that doesn't parse (shown at Map, with
  the first row that failed).
- All strings through i18n, in English and Ukrainian; sentence case; no "please", "successfully"
  or exclamation marks. Red only for form errors at Map.

## Testing

- **Core:** unit tests for the CSV reader (quotes, delimiters, ragged rows, BOM, windows-1257),
  each bank format, user presets, hashing (occurrences, re-import stability), duplicates, currency
  rules, payee normalization and resolution, category guessing, transfer matching.
- **Fixtures** use invented payees, amounts, IBANs and card digits, never real statements.
- **Web:** component tests for each step, the guardrails, Undo and the toasts; a Playwright test
  for the whole import once the wizard exists.

## Later, not in step 6

- Suggesting an opening balance from Swedbank's opening row or Revolut's Balance column.
- A "Recent imports" list in Settings that can undo an older import by `importId`.
- Sign or debit and credit columns for user presets.
- Opt-in "Share this format".
