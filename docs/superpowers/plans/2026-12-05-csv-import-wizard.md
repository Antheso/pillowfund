# CSV import 6.2: the wizard — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upload → Map columns → Review → Import in `apps/web`, on top of 6.1's core, with close guardrails, Undo, and toasts in the existing quick add and delete flows.

**Architecture:** Two commits. **6.2a** adds the shared pieces the wizard needs and puts them to work where they're useful today: a record writer that works after a component unmounts, a toast provider with Undo, and `ResponsiveDialog` (centered dialog or right drawer on wide screens, full-height sheet on phones, sticky footer, optional discard guard), which the transaction editor moves onto. **6.2b** is the wizard: a Web Worker client around 6.1's `readFile`/`readRows`/`draftImport`, three step components and a small state reducer.

**Tech Stack:** React 19 with the React Compiler, React Router 8 data router (`useBlocker`), TanStack Query, Radix (`radix-ui`: Dialog, Toast), Tailwind with theme tokens, Vitest + Testing Library (jsdom).

**Spec:** `docs/superpowers/specs/2026-12-04-csv-import-design.md` (sections 6.2, Errors and copy, Testing)

## Global Constraints

- Every string through i18n, in English and Ukrainian (`web/packages/core/src/i18n/locales/en.ts`, `uk.ts`). Sentence case; no "please", "successfully" or exclamation marks.
- Colors only from theme tokens. Red (`destructive`) only for form errors (Map step) and delete confirmations; the discard question is not red.
- No narrating comments; comments explain why. No pointless wrapper elements.
- The file's contents never leave the device and are never stored (not in IndexedDB, not in the URL, not in `sessionStorage`).
- No new dependencies: Radix Toast comes with `radix-ui`.
- Phone layout is below `wideScreen` (`(min-width: 48rem)`); tests use the `matchMedia` spy pattern from `MonthPicker.test.tsx`.
- No commits until Bohdan approves; one commit per part (6.2a, 6.2b).
- Shell: `source ~/.nvm/nvm.sh && nvm use`; tests with `pnpm exec vitest run <path>` from `web/`; `just check` from the repo root before review.
- Playwright isn't set up yet; the import flow joins the Playwright suite at the review checkpoint before step 8 (CLAUDE.md).

## Scope note

This plan gives full code for the shared building blocks and the data path, and exact behavior, copy and tests for the step screens. Screen markup is written during implementation, following the mockups in `docs/mockups/Import*.dc.html` and the existing screens' patterns.

---

## Part 6.2a: shared pieces

### Task 1: A record writer that outlives the component

Undo runs from a toast after the editor or wizard has closed, so it can't use a `useMutation` that belongs to an unmounted component.

**Files:**

- Modify: `web/apps/web/src/data/queries.ts`
- Test: `web/apps/web/src/data/queries.test.tsx` (new)

**Interfaces:**

- Produces: `useRecordWriter(): RecordWriter` where

```ts
export interface RecordWriter {
  save<K extends CollectionName>(name: K, records: readonly Entities[K][]): Promise<void>;
  remove(name: CollectionName, ids: readonly string[]): Promise<void>;
}
```

- [ ] **Step 1: Failing test.** Render a component that grabs the writer, unmount it, then call `writer.save('transactions', [t])` and `writer.remove('transactions', [t.id])`; assert storage and the query cache (`queryClient.getQueryData(['collection','transactions'])` after invalidation settles) reflect both. Use `MemoryStorage` and `createQueryClient()` like `test/renderApp.tsx`.
- [ ] **Step 2: Run, see it fail** (`useRecordWriter` not exported).
- [ ] **Step 3: Implement.**

```ts
/**
 * Saves and deletes outside the component lifecycle: for Undo in a toast, which runs after the
 * editor or wizard that made the change has closed.
 */
export function useRecordWriter(): RecordWriter {
  const storage = useStorage();
  const queryClient = useQueryClient();
  return {
    async save(name, records) {
      await storage.collection(name).putMany(records);
      await queryClient.invalidateQueries({ queryKey: collectionKey(name) });
    },
    async remove(name, ids) {
      const collection = storage.collection(name);
      await Promise.all(ids.map((id) => collection.delete(id)));
      await queryClient.invalidateQueries({ queryKey: collectionKey(name) });
    },
  };
}
```

Then make `useSaveRecords` and `useDeleteRecords` use it as their `mutationFn` so there's one write path.

- [ ] **Step 4: Run, pass.**

### Task 2: Toasts

**Files:**

- Create: `web/apps/web/src/components/toast/ToastProvider.tsx`, `web/apps/web/src/components/toast/toastContext.ts`
- Modify: `web/apps/web/src/App.tsx`, `web/apps/web/src/test/renderApp.tsx` (wrap in `ToastProvider`)
- Modify: `web/packages/core/src/i18n/locales/en.ts`, `uk.ts` (`toast.region`, `toast.undo`, `toast.dismiss`)
- Test: `web/apps/web/src/components/toast/ToastProvider.test.tsx`

**Interfaces:**

- Produces: `useToast(): (toast: ToastInput) => void` with

```ts
export interface ToastInput {
  message: string;
  /** Undo, usually. Runs once; the toast closes. */
  action?: { label: string; run: () => void | Promise<void> };
}
```

**Behavior:**

- One toast at a time; a new one replaces the current one (Radix `Toast.Root` keyed by a counter).
- `duration` 6000 ms; Radix pauses it while the pointer or focus is in the viewport. `type="foreground"` when there's an action (assertive enough to be noticed), else `background`.
- Viewport: bottom right on wide screens (`md:bottom-6 md:right-6 md:w-96`), full width above the bottom tabs on phones (`bottom-[calc(4.5rem+env(safe-area-inset-bottom))] inset-x-4`). `Toast.Viewport` gets `label={t('toast.region')}` ("Notifications ({hotkey})", Radix fills the hotkey, F8).
- Card look from tokens: `bg-popover text-popover-foreground border border-border rounded-lg shadow-lg`, message `text-body`, action a `Button variant="outline" size="sm"` inside `Toast.Action` with `altText` = the label, and a ghost icon close button labelled `toast.dismiss`.

- [ ] **Step 1: Failing tests.** (a) Calling `toast({ message: 'Transaction deleted' })` shows it in a `status` region. (b) With an action, clicking "Undo" calls `run` once and the toast disappears. (c) A second toast replaces the first.
- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement** `toastContext.ts` (context + `useToast` that throws outside the provider) and `ToastProvider.tsx` (state `{ id: number; input: ToastInput } | null`, `Toast.Provider` + one `Toast.Root` with `open` and `onOpenChange` clearing state, `Toast.Viewport`). Add `ToastProvider` inside `DataProvider` in `App.tsx` and in `renderApp`.
- [ ] **Step 4: Run, pass.**

### Task 3: `ResponsiveDialog`, with the discard guard

**Files:**

- Create: `web/apps/web/src/components/ResponsiveDialog.tsx`
- Test: `web/apps/web/src/components/ResponsiveDialog.test.tsx`
- Modify: `en.ts`, `uk.ts` only if a generic string is needed (the guard's copy is passed in by the caller)

**Interfaces:**

```ts
interface ResponsiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Wide screens: a centered dialog (import) or a drawer from the right (editor). Phones always get a full-height sheet. */
  wide: 'dialog' | 'drawer';
  title: string;
  description?: string;
  /** Sticks to the bottom; the body scrolls above it. Buttons outside a `<form>` use `form={id}`. */
  footer: ReactNode;
  /** When set, closing (×, Esc) asks first, and clicking outside does nothing. */
  guard?: DiscardGuard;
  /** Width of the centered dialog, e.g. `sm:max-w-3xl`. */
  className?: string;
  children: ReactNode;
}

export interface DiscardGuard {
  question: string; // "Discard this import?"
  detail: string; // "The file and your changes here will be cleared."
  keep: string; // "Keep importing"
  discard: string; // "Discard"
}

/** Lets a caller (the router blocker) open the same question. */
export function useDiscardQuestion(): { asking: boolean; ask: () => Promise<boolean> };
```

`useDiscardQuestion` lives in the dialog's context so `ImportWizard` can ask the same question when `useBlocker` holds a navigation: `ask()` resolves `true` on Discard, `false` on Keep.

**Layout:**

- Phones: `Sheet` `side="bottom"`, `data-[side=bottom]:h-dvh`, `flex flex-col gap-0 p-0`; header `px-6 pt-6`, body `flex-1 overflow-y-auto px-6 py-4`, footer `border-t border-border px-6 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]`.
- Wide drawer: `Sheet` `side="right"`, `w-full sm:max-w-md`, same three rows.
- Wide dialog: `DialogContent` with `max-h-[85dvh] flex flex-col gap-0 p-0`, same three rows, `className` for width.
- When asking, the footer is replaced by the question (`role="group"`, `aria-labelledby` the question), with "Keep" (`autoFocus`) then "Discard" (`variant="outline"`; not red: nothing saved is deleted).

**Guard mechanics:** `onOpenChange(false)` from Radix (Esc, ×) is intercepted: with a guard it opens the question instead of closing. `onInteractOutside` calls `event.preventDefault()` when guarded. Discard calls `props.onOpenChange(false)`.

- [ ] **Step 1: Failing tests** (render with a test harness):
  - unguarded: Esc closes; clicking the overlay closes.
  - guarded: Esc shows the question with "Keep importing" focused; Keep returns to the footer and the dialog stays; × then Discard closes; clicking the overlay leaves it open with no question.
  - phone (matchMedia spy): renders as a dialog role with the title, footer visible.
  - `useDiscardQuestion().ask()` resolves `true` on Discard and `false` on Keep.
- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, pass.**

### Task 4: The editor on `ResponsiveDialog`, with Undo for delete

**Files:**

- Modify: `web/apps/web/src/screens/transactions/TransactionEditor.tsx`
- Modify: `en.ts`, `uk.ts` (`toast.deleted` "Transaction deleted", `toast.deletedTransfer` "Transfer deleted")
- Test: `web/apps/web/src/screens/transactions/TransactionsScreen.test.tsx`

**Behavior:**

- `ResponsiveDialog wide="drawer"`; the form gets an `id`; Save/Add, Cancel and Delete move to `footer` with `form={formId}` on the submit button. The delete confirmation (red, as now) replaces the footer content, as it does today. The old `sticky -bottom-6 -mx-6 -mb-6` wrapper goes away.
- Delete: snapshot `existing`, remove them, close, then `toast({ message, action: { label: t('toast.undo'), run: () => writer.save('transactions', snapshot) } })`.

- [ ] **Step 1: Failing test.** Delete a seeded transaction → "Transaction deleted" toast → Undo → the row is back with the same ID. Same for a transfer (both sides back, "Transfer deleted").
- [ ] **Step 2: Run, see it fail.**
- [ ] **Step 3: Implement.** Existing editor tests must still pass unchanged apart from where they query the footer.
- [ ] **Step 4: Run** `pnpm exec vitest run apps/web/src/screens/transactions`, pass.

### Task 5: Quick add confirms with a toast

**Files:**

- Modify: `web/apps/web/src/components/quickAdd/QuickAddForm.tsx`
- Test: `web/apps/web/src/components/quickAdd/QuickAdd.test.tsx`

**Behavior:** the inline `added` status paragraph is replaced by `toast({ message: t('quickAdd.added', …), action: { label: t('toast.undo'), run: () => writer.remove('transactions', [transaction.id]) } })`. The form still clears and stays focused for the next entry.

- [ ] **Step 1: Update tests**: the two `getByRole('status')` assertions now find the toast text; add one: Undo removes the transaction.
- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, pass; then `just check`; show Bohdan; commit 6.2a on approval** ("Add toasts with Undo and a shared responsive dialog").

---

## Part 6.2b: the wizard

### Task 6: The worker and its client

**Files:**

- Create: `web/apps/web/src/screens/import/import.worker.ts`, `web/apps/web/src/screens/import/importClient.ts`
- Test: `web/apps/web/src/screens/import/importClient.test.ts`

Formats hold functions, which can't cross `postMessage`, so the worker sends back the format's ID and the client looks the format up again when it needs it (presets plus bundled).

**Interfaces:**

```ts
export type ReadResult =
  | { kind: 'problem'; problem: 'tooLarge' | 'empty' | 'unreadable' }
  | { kind: 'unrecognized'; header: string[]; cells: string[][] }
  | {
      kind: 'read';
      header: string[];
      cells: string[][];
      formatId: string;
      rows: ImportRow[];
      skipped: number;
      invalidRows: number[];
    };

export type WorkerRequest =
  | { kind: 'read'; bytes: Uint8Array; presets: ImportPreset[] }
  | { kind: 'reread'; header: string[]; cells: string[][]; preset: ImportPreset }
  | { kind: 'draft'; input: DraftInput };

export function readImport(bytes: Uint8Array, presets: ImportPreset[]): Promise<ReadResult>;
export function rereadImport(
  header: string[],
  cells: string[][],
  preset: ImportPreset,
): Promise<Omit<Extract<ReadResult, { kind: 'read' }>, 'kind' | 'header' | 'cells'>>;
export function draftImportRows(input: DraftInput): Promise<ImportDraft[]>;
```

`importClient.ts`:

```ts
import {
  draftImport,
  importFormats,
  presetFormat,
  readFile,
  readRows,
  type DraftInput,
  type ImportDraft,
  type ImportPreset,
  type ImportRow,
} from '@pillowfund/core';

// (types above)

/** Runs one request, in a worker so a big file doesn't freeze the page. */
export function handle(request: WorkerRequest): Promise<unknown> {
  switch (request.kind) {
    case 'read': {
      const result = readFile(request.bytes, importFormats(request.presets));
      if (result.kind !== 'read') return Promise.resolve(result);
      const { format, ...rest } = result;
      return Promise.resolve({ ...rest, formatId: format.id });
    }
    case 'reread': {
      const { format, ...rest } = readRows(
        presetFormat(request.preset),
        request.header,
        request.cells,
      );
      return Promise.resolve({ ...rest, formatId: format.id });
    }
    case 'draft':
      return draftImport(request.input);
  }
}

/**
 * A fresh worker per request, ended when it answers: requests are rare (a few per import), so
 * there's no queue to manage. Where there are no workers (tests), the request runs here.
 */
function run<T>(request: WorkerRequest): Promise<T> {
  if (typeof Worker === 'undefined') return handle(request) as Promise<T>;
  return new Promise<T>((resolve, reject) => {
    const worker = new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<T>) => {
      worker.terminate();
      resolve(event.data);
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new Error('The import worker failed'));
    };
    worker.postMessage(request);
  });
}

export const readImport = (bytes: Uint8Array, presets: ImportPreset[]) =>
  run<ReadResult>({ kind: 'read', bytes, presets });
// rereadImport and draftImportRows the same way.
```

`import.worker.ts`:

```ts
import { handle, type WorkerRequest } from './importClient';

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  self.postMessage(await handle(event.data));
};
```

(The worker file needs `/// <reference lib="webworker" />` or a typed `self`; use `const scope = self as unknown as DedicatedWorkerGlobalScope` if the app's tsconfig lacks the webworker lib, and check `pnpm typecheck` and `pnpm --filter @pillowfund/web build` both pass, the latter emitting a separate worker chunk.)

- [ ] **Step 1: Failing tests** (jsdom has no `Worker`, so these exercise the in-thread path): a Revolut fixture (invented data, as in core's tests) reads as `{ kind: 'read', formatId: 'revolut', … }` with no `format` key; `rereadImport` with a preset reads the cells; `draftImportRows` returns drafts.
- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, pass; `pnpm --filter @pillowfund/web build` emits a worker asset.**

### Task 7: Wizard state

**Files:**

- Create: `web/apps/web/src/screens/import/wizardState.ts`
- Test: `web/apps/web/src/screens/import/wizardState.test.ts`

**Interfaces:**

```ts
export interface LoadedFile {
  name: string;
  header: string[];
  cells: string[][];
}

export type WizardState =
  | { step: 'upload'; accountId: string; file: null; problem: UploadProblem | null }
  | {
      step: 'upload';
      accountId: string;
      file: LoadedFile;
      read: Extract<ReadResult, { kind: 'read' }>;
      group: string | null;
      problem: UploadProblem | null;
    }
  | { step: 'map'; accountId: string; file: LoadedFile; mapping: Mapping }
  | {
      step: 'review';
      accountId: string;
      file: LoadedFile;
      formatId: string;
      drafts: ImportDraft[];
      skipped: number;
      invalidRows: number[];
      mapped: boolean;
    };

export type UploadProblem =
  | { kind: 'tooLarge' | 'empty' | 'unreadable' }
  | { kind: 'unsupported'; code: string }
  | { kind: 'mismatch'; fileCurrency: Currency };

export interface Mapping {
  date: number | null;
  amount: number | null;
  payee: number | null;
  note: number | null;
  dateFormat: ImportPreset['dateFormat'];
  decimalSeparator: '.' | ',';
  currency: Currency | null;
  remember: boolean;
}

/** Whether closing should ask first: once a file is loaded. */
export function hasWork(state: WizardState): boolean;
/** The first guess at a mapping from the header and the first rows (see below). */
export function guessMapping(
  header: string[],
  cells: string[][],
  accountCurrency: Currency,
): Mapping;
/** Problems that block Continue on the Map step, by field. */
export function mappingProblems(
  mapping: Mapping,
): Partial<Record<'date' | 'amount' | 'payee' | 'currency', 'required' | 'same'>>;
/** The preset a finished mapping saves. */
export function mappingPreset(
  id: string,
  fileName: string,
  header: string[],
  mapping: Mapping,
): ImportPreset;
```

`guessMapping`: date = first column whose first non-empty cells all parse as a date in either format (and sets `dateFormat` from which one); amount = first column whose cells all parse with `.` or `,` (sets the separator; prefers the column whose header contains "amount", "suma", "сума"); payee = first remaining column with mostly non-numeric text; note = null; currency = account currency; remember = true. Everything left `null` is for the user. Keep it simple and test it with two fixtures (a semicolon/comma-decimal Lithuanian-style file and a comma/dot-decimal English one, both invented).

`mappingProblems`: `required` for missing date/amount/payee/currency; `same` when two of date/amount/payee point at one column.

`mappingPreset`: name = the file name without its extension and any trailing date-like part, capped at 60 characters; columns from the mapping (`note` only when set); `header` as written.

- [ ] **Step 1: Failing tests** for `hasWork`, `guessMapping` (both fixtures), `mappingProblems`, `mappingPreset`.
- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement** (pure functions; the screens hold `WizardState` with `useState`).
- [ ] **Step 4: Run, pass.**

### Task 8: Saving an import, and Undo

**Files:**

- Create: `web/apps/web/src/screens/import/importRecords.ts`
- Test: `web/apps/web/src/screens/import/importRecords.test.ts`

**Interfaces:**

```ts
/** The transactions for the ticked drafts, all sharing one new import ID. */
export function importRecords(drafts: readonly ImportDraft[], accountId: string): Transaction[];
```

```ts
export function importRecords(drafts: readonly ImportDraft[], accountId: string): Transaction[] {
  const importId = newId();
  return drafts
    .filter((draft) => draft.include)
    .map(({ row, importHash }) => {
      const note = row.note?.slice(0, maxNoteLength).trim() ?? '';
      return {
        id: newId(),
        accountId,
        date: row.date,
        amount: row.amount,
        payee: row.text.slice(0, maxPayeeLength).trim(),
        categoryId: null,
        ...(note !== '' && { note }),
        importHash,
        importId,
      };
    });
}
```

(6.3 replaces `row.text` with the cleaned payee and fills `categoryId`; 6.4 adds transfer sides.)

- [ ] **Step 1: Failing tests:** only ticked drafts; one shared `importId`, a distinct `id` each; long payee and note truncated; empty note left out.
- [ ] **Step 2–4:** fail, implement, pass.

### Task 9: The wizard shell and Upload

**Files:**

- Create: `web/apps/web/src/screens/import/ImportWizard.tsx`, `web/apps/web/src/screens/import/UploadStep.tsx`, `web/apps/web/src/screens/import/StepIndicator.tsx`
- Modify: `web/apps/web/src/components/accounts/AddAccountDialog.tsx` (optional `currency` prop: the default currency, for "new account in the file's currency")
- Modify: `web/apps/web/src/screens/AccountsScreen.tsx` (an "Import" button beside "Add account"), `web/apps/web/src/screens/home/FirstSteps.tsx` (an "Import CSV" button when there's an account; the history invitation's text already invites it)
- Modify: `en.ts`, `uk.ts` (`import.*`, see Copy below)
- Test: `web/apps/web/src/screens/import/ImportWizard.test.tsx`

**Shell (`ImportWizard`, props `open`, `onOpenChange`, `accountId?`):**

- `ResponsiveDialog wide="dialog" className="sm:max-w-3xl"`, title `import.title`, `guard` set while `hasWork(state)`.
- `StepIndicator`: an ordered list of the three steps; the current one has `aria-current="step"`; Map shows as skipped (`import.steps.skipped`, visually muted, struck through not needed) when the file was recognized.
- `useBlocker(hasWork(state))`: when it blocks, `ask()` the discard question; proceed on Discard, reset on Keep.
- A `beforeunload` listener while `hasWork(state)` that calls `event.preventDefault()`.
- State resets when the dialog closes (mount the body only while open, as `AddAccountDialog` does).

**Upload:**

- "Import into" select of active accounts (default: the `accountId` prop, else the last quick-add account, else the first) plus a "New account…" option that opens `AddAccountDialog`; the new account becomes the selection.
- Drop zone (`label` wrapping a visually hidden `input type="file" accept=".csv,text/csv"`, with drag-over styles) and a "Choose file" button; the file's bytes go to `readImport` with the user's presets (`useCollection('importPresets')`).
- After a read: show the file name and row count. `problem` results show their copy (Copy below) in a calm `note` style, not red. A recognized file runs `checkCurrency` against the selected account: `unsupported` and `mismatch` show their copy; `mismatch` offers "Create a {{currency}} account" (opens `AddAccountDialog` with `currency`). With more than one group, a select "Which part of the file goes into {{account}}?" lists them.
- Changing the account re-runs the currency check without re-reading the file.
- Footer: Cancel (closes, through the guard), Continue (disabled until a file is read without a blocking problem). Continue: unrecognized or currency `unknown` → Map; else `draftImportRows` with the selected group's rows and the account's transactions → Review.
- "Your file is read on this device and never uploaded." under the drop zone.

- [ ] **Step 1: Failing tests** (`renderApp('/accounts', { seed })`, open the wizard, `userEvent.upload` a `File` of an invented Revolut CSV):
  - recognized file → Continue → Review shows "2 new" (fixture with 2 completed rows).
  - Cancel with no file closes at once; after a file, Cancel asks "Discard this import?", Keep stays, Discard closes.
  - an all-PLN file shows "This file is in Polish złoty…", Continue disabled.
  - a UAH file into a EUR account shows the mismatch copy and the create-account button.
  - a Revolut file with Current and Savings rows shows the part select.
- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, pass.**

### Task 10: Map columns

**Files:**

- Create: `web/apps/web/src/screens/import/MapStep.tsx`
- Test: `ImportWizard.test.tsx`

**Behavior (mockup `ImportMap.dc.html`):**

- File name and row count; "Import into" stays visible (read-only text here).
- Selects for Date, Amount, Payee, Note (optional, with "Don't import"); options are the header names, each with the first row's value as a hint ("Data · 29.12.2026"). Date format and decimal separator selects; Currency select only when the file doesn't say.
- "First rows of your file": a table of the first 5 rows, headers show "Data → Date" for mapped columns, parsed through `presetFormat(mappingPreset(…)).read` on the main thread so a wrong separator or date format shows right away (unparsable cells show "Can't read this" in muted text).
- "Remember this format" checkbox, on by default.
- Errors (`mappingProblems`) appear on Continue, red (form errors), via `Field`.
- Continue: `presetId(header)`, `mappingPreset`, save it when `remember`, `rereadImport` with it; if every row is invalid, stay with the error "None of the rows could be read. Check the date format and decimal separator."; else `checkCurrency` → mismatch/unsupported go back to Upload with that problem; else `draftImportRows` → Review with `mapped: true`.
- Back → Upload with the file kept.

- [ ] **Step 1: Failing tests:** an unknown semicolon file → Map with guessed columns → Continue → Review shows its rows; the preset is saved (`importPresets` in storage has the header) and the same file next time goes straight to Review; a wrong decimal separator shows the preview amount ×100 and switching fixes it; missing payee shows the error.
- [ ] **Step 2–4:** fail, implement, pass.

### Task 11: Review and Import

**Files:**

- Create: `web/apps/web/src/screens/import/ReviewStep.tsx`
- Test: `ImportWizard.test.tsx`

**Behavior (mockup `ImportReview.dc.html`, without categories, which are 6.3):**

- Summary line: "{{count}} new", "{{count}} look like duplicates, skipped" (duplicate + addedByHand), "{{count}} in other currencies, skipped", "{{count}} couldn't be read" (invalid rows); only non-zero parts shown.
- Rows: include checkbox (label "Include {{payee}}, {{date}}" for screen readers), date (`useFormatDay`), payee text, amount (`useFormatMoney`, sign always), and a muted reason under the payee: "Already in Pillowfund", "Looks like one you added", "In {{currency}}", "{{currency}} isn't supported". Unsupported rows' checkbox is disabled.
- Long files: first 100 rows, then "Show 100 more ({{count}} left)".
- Footer: Back (to Map when `mapped`, else Upload), "Import {{count}} transactions" (disabled at 0).
- Import: `importRecords` → `writer.save` → close (no guard) → toast "Imported {{count}} transactions" with Undo → `writer.remove` of their IDs.

- [ ] **Step 1: Failing tests:** importing the Revolut fixture saves 2 transactions with `importHash` and one shared `importId`; importing it again shows "2 look like duplicates, skipped" and "Import 0 transactions" disabled; unticking a row lowers the count; Undo after import removes exactly those transactions; a hand-entered seed transaction with the same amount the day before shows "Looks like one you added".
- [ ] **Step 2–4:** fail, implement, pass.

### Task 12: Navigation guard, full check, review

- [ ] **Step 1: Failing test:** with a file loaded, clicking the sidebar's Transactions link shows the discard question; Keep stays on Accounts; Discard navigates.
- [ ] **Step 2: Implement** if anything is missing, run all web tests.
- [ ] **Step 3:** In the browser (Playwright script in the scratchpad, `https://localhost:5173`): import an invented Revolut file into a sample account on desktop and phone widths; check the dialog scrolls with a sticky footer, the toast sits above the bottom tabs on phones, and there are no console errors. `pnpm --filter @pillowfund/web build && pnpm --filter @pillowfund/web preview` once to confirm the worker loads under the production CSP.
- [ ] **Step 4:** `just check`; show Bohdan; commit 6.2b on approval ("Add the CSV import wizard").

---

## Copy (English; Ukrainian written alongside)

| Key                                             | English                                                                                                                             |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `toast.region`                                  | Notifications ({hotkey})                                                                                                            |
| `toast.undo`                                    | Undo                                                                                                                                |
| `toast.dismiss`                                 | Dismiss                                                                                                                             |
| `toast.deleted`                                 | Transaction deleted                                                                                                                 |
| `toast.deletedTransfer`                         | Transfer deleted                                                                                                                    |
| `toast.imported`                                | Imported {{count}} transactions (with `_one`: Imported 1 transaction)                                                               |
| `import.title`                                  | Import transactions                                                                                                                 |
| `import.open`                                   | Import                                                                                                                              |
| `import.openFirst`                              | Import CSV                                                                                                                          |
| `import.steps.upload` / `map` / `review`        | Upload / Map columns / Review                                                                                                       |
| `import.steps.skipped`                          | not needed                                                                                                                          |
| `import.into`                                   | Import into                                                                                                                         |
| `import.newAccount`                             | New account…                                                                                                                        |
| `import.drop`                                   | Drop your bank's CSV here                                                                                                           |
| `import.or`                                     | or                                                                                                                                  |
| `import.choose`                                 | Choose file                                                                                                                         |
| `import.recognized`                             | Most bank exports are recognized automatically. If yours isn't, you'll match a few columns once and we'll remember it.              |
| `import.private`                                | Your file is read on this device and never uploaded.                                                                                |
| `import.fileSummary`                            | {{name}} · {{count}} rows                                                                                                           |
| `import.group`                                  | Which part of the file goes into {{account}}?                                                                                       |
| `import.problems.tooLarge`                      | This file is too big to import at once. Try exporting a shorter period.                                                             |
| `import.problems.empty`                         | This file has no transactions in it.                                                                                                |
| `import.problems.unreadable`                    | This doesn't look like a CSV file. Most banks offer CSV next to PDF and Excel.                                                      |
| `import.problems.unsupported`                   | This file is in {{currency}}. Pillowfund supports euros and hryvnias for now.                                                       |
| `import.problems.mismatch`                      | This file is in {{fileCurrency}}, and {{account}} is in {{accountCurrency}}. Import it into an account in {{fileCurrency}} instead. |
| `import.createAccount`                          | Create a {{currency}} account                                                                                                       |
| `import.map.question`                           | Which column holds what?                                                                                                            |
| `import.map.date` / `amount` / `payee` / `note` | Date / Amount / Payee / Note (optional)                                                                                             |
| `import.map.skip`                               | Don't import                                                                                                                        |
| `import.map.dateFormat`                         | Date format                                                                                                                         |
| `import.map.decimal`                            | Decimal separator                                                                                                                   |
| `import.map.comma` / `dot`                      | Comma (24,80) / Dot (24.80)                                                                                                         |
| `import.map.currency`                           | Currency                                                                                                                            |
| `import.map.preview`                            | First rows of your file                                                                                                             |
| `import.map.unreadable`                         | Can't read this                                                                                                                     |
| `import.map.remember`                           | Remember this format                                                                                                                |
| `import.map.ignored`                            | Unmapped columns are ignored. Your file never leaves this device.                                                                   |
| `import.map.required`                           | Choose a column                                                                                                                     |
| `import.map.same`                               | Pick a different column for each                                                                                                    |
| `import.map.noneRead`                           | None of the rows could be read. Check the date format and decimal separator.                                                        |
| `import.review.new`                             | {{count}} new                                                                                                                       |
| `import.review.duplicates`                      | {{count}} look like duplicates, skipped                                                                                             |
| `import.review.otherCurrency`                   | {{count}} in other currencies, skipped                                                                                              |
| `import.review.invalid`                         | {{count}} couldn't be read                                                                                                          |
| `import.review.include`                         | Include {{payee}}, {{date}}                                                                                                         |
| `import.review.reasons.duplicate`               | Already in Pillowfund                                                                                                               |
| `import.review.reasons.addedByHand`             | Looks like one you added                                                                                                            |
| `import.review.reasons.otherCurrency`           | In {{currency}}                                                                                                                     |
| `import.review.reasons.unsupportedCurrency`     | {{currency}} isn't supported                                                                                                        |
| `import.review.more`                            | Show 100 more ({{count}} left)                                                                                                      |
| `import.review.import`                          | Import {{count}} transactions (with `_one`)                                                                                         |
| `import.back` / `continue` / `cancel`           | Back / Continue / Cancel                                                                                                            |
| `import.discard.question`                       | Discard this import?                                                                                                                |
| `import.discard.detail`                         | The file and your changes here will be cleared.                                                                                     |
| `import.discard.keep`                           | Keep importing                                                                                                                      |
| `import.discard.confirm`                        | Discard                                                                                                                             |

Currency names in copy come from `useFormatCurrencyName` (`Intl.DisplayNames`), so "Polish złoty" needs no string.
