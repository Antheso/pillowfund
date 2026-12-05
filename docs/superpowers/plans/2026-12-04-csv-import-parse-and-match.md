# CSV import 6.1: parse and match — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn a bank CSV file's bytes into checked import drafts (rows with import hashes, duplicate and currency flags) in `packages/core`, ready for the wizard in 6.2.

**Architecture:** A pipeline of small pure modules under `packages/core/src/import/`: decode bytes → parse CSV → recognize a format by its header (user presets, then bundled bank formats in code) → read rows into `ImportRow`s → check the currency → draft them against the target account's transactions. Only Web Crypto (`crypto.subtle`) and `TextDecoder`/`TextEncoder` are used beyond ES2023, each declared locally like `crypto.randomUUID` in `model/ids.ts`.

**Tech Stack:** TypeScript strict (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`), Vitest in Node.

**Spec:** `docs/superpowers/specs/2026-12-04-csv-import-design.md`

## Global Constraints

- `packages/core` has no DOM types, `window`, `document` or React; its tsconfig has `"lib": ["ES2023"]` and `"types": []`.
- Money is integer cents (`Cents`); never parse amounts through floats.
- Dates are `'YYYY-MM-DD'` strings (`IsoDate`).
- Test fixtures use invented payees, amounts, IBANs and card digits. Never real statement rows.
- No comments that narrate the change; comments explain why, not what.
- No commits until Bohdan approves. 6.1 is one commit at the end (Task 10), made only after he reviews the diff.
- Every shell starts with `source ~/.nvm/nvm.sh && nvm use`, from `web/`.
- Run one test file with `pnpm exec vitest run <path from web/>`; run everything with `just check` from the repo root.

---

## File structure

| File                                                                                    | Responsibility                                                            |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `packages/core/src/model/types.ts` (modify)                                             | `ImportPreset.header`, `Transaction.importId`                             |
| `packages/core/src/model/dates.ts` (modify)                                             | `nextDay`                                                                 |
| `packages/core/src/transactions/transactions.ts`, `transfers.ts` (modify)               | keep `importId` through edits and transfer changes                        |
| `packages/core/src/storage/contract.ts` (modify)                                        | preset fixtures gain `header`                                             |
| `packages/core/src/import/decode.ts`                                                    | bytes ↔ text (UTF-8, else windows-1257)                                   |
| `packages/core/src/import/csv.ts`                                                       | text → rows of cells; delimiter sniffing                                  |
| `packages/core/src/import/values.ts`                                                    | cell helpers: empty marks, bank amounts, bank dates, currency codes, keys |
| `packages/core/src/import/hash.ts`                                                      | SHA-256 hex, import hashes                                                |
| `packages/core/src/import/types.ts`                                                     | `ImportRow`, `ReadRow`, `BankFormat`                                      |
| `packages/core/src/import/formats/revolut.ts`, `swedbank.ts`, `monobank.ts`, `index.ts` | bundled bank formats                                                      |
| `packages/core/src/import/presets.ts`                                                   | user presets as formats; preset IDs                                       |
| `packages/core/src/import/read.ts`                                                      | file → recognized rows, problems                                          |
| `packages/core/src/import/currency.ts`                                                  | file currency check against an account; groups                            |
| `packages/core/src/import/drafts.ts`                                                    | rows → drafts with hashes, duplicates, currency reasons                   |
| `packages/core/src/index.ts` (modify)                                                   | exports                                                                   |
| `docs/design.md` (modify)                                                               | the agreed model and wording changes                                      |

---

### Task 1: Data model changes and design.md

**Files:**

- Modify: `web/packages/core/src/model/types.ts` (`ImportPreset`, `Transaction`)
- Modify: `web/packages/core/src/transactions/transactions.ts:55-66`
- Modify: `web/packages/core/src/transactions/transfers.ts` (`side` in `transferRecords`, `leaveTransfer`)
- Modify: `web/packages/core/src/storage/contract.ts:84-115`
- Modify: `docs/design.md:167,177-185,213,433`
- Test: `web/packages/core/src/transactions/transactions.test.ts`, `transfers.test.ts`

**Interfaces:**

- Produces: `ImportPreset.header: string[]`, `Transaction.importId?: string`.

- [ ] **Step 1: Write the failing tests**

In `transactions.test.ts`, extend the existing "applies the edits, keeping the ID, import hash and transfer link" test: add `importId: 'i1'` to `original` and to the expected object, and rename it to "applies the edits, keeping the ID, import hash, import and transfer link".

In `transfers.test.ts`:

- In "edits a transfer in place, keeping IDs, the link and import hashes", change `const imported = { ...to, importHash: 'h1' };` to `const imported = { ...to, importHash: 'h1', importId: 'i1' };`. The expectation spreads `imported`, so it now expects `importId` too.
- In "turns a transfer back into a plain transaction and removes the other side", pass `{ ...to, importId: 'i1' }` as the first argument of `leaveTransfer` (instead of `to`) and add `importId: 'i1',` after `categoryId: null,` in the expected saved record.

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec vitest run packages/core/src/transactions`
Expected: 3 failures, `importId` missing from results (and a type error on `importId` until the type exists; Vitest still runs).

- [ ] **Step 3: Implement**

`types.ts`, in `Transaction` after `importHash`:

```ts
  /** Shared by every transaction from one import, so the import can be undone. */
  importId?: string;
```

`types.ts`, `ImportPreset` becomes:

```ts
export interface ImportPreset {
  /** Deterministic: a hash of the normalized header row (`presetId`), so devices merge it. */
  id: string;
  /** "Swedbank CSV" */
  name: string;
  /** The file's header row as written; recognizes the format next time. */
  header: string[];
  /** Zero-based column indexes in the bank's CSV. */
  columns: { date: number; amount: number; payee: number; note?: number };
  dateFormat: 'YYYY-MM-DD' | 'DD.MM.YYYY';
  decimalSeparator: '.' | ',';
  /** The file's currency, when known. */
  currency?: Currency;
}
```

`transactions.ts`, `editTransaction`:

```ts
const { id, importHash, importId, transferId } = original;
return {
  id,
  ...fieldsFrom(input),
  ...(importHash !== undefined && { importHash }),
  ...(importId !== undefined && { importId }),
  ...(transferId !== undefined && { transferId }),
};
```

Update its doc comment: "Keeps its ID, and what the editor doesn't show: the import hash and import, and a transfer link."

`transfers.ts`, in `side`, after the `importHash` spread:

```ts
    ...(old?.importId !== undefined && { importId: old.importId }),
```

and in `leaveTransfer`'s `unlinked`, after the `importHash` spread:

```ts
    ...(side.importId !== undefined && { importId: side.importId }),
```

`contract.ts`: add `header: ['Data', 'Gavėjas', 'Suma'],` after `name: 'Swedbank CSV',` in both preset fixtures.

`docs/design.md`:

- line 167: after `importHash?: string;           // CSV duplicate detection` add the line `  importId?: string;             // shared by one import's transactions, for Undo`.
- `ImportPreset`: change `id: string;` to `id: string;                    // deterministic: hash of the normalized header` and add after `name` the line `  header: string[];              // the file's header row, to recognize it next time`.
- line 213, replace the first sentence with: "**Bank formats are global and curated:** formats for the main Baltic and Ukrainian banks (Swedbank, SEB, Luminor, Revolut, Monobank, PrivatBank) ship with the app as code (a header signature and a row reader each, since banks differ in fee columns, sign columns, row types and dates) and are recognized by the CSV's header row. A user's own preset, a stored `ImportPreset`, is recognized by its saved header and overrides the bundled format." Keep the rest of the paragraph.
- line 433, append to the paragraph: " Quick add, deletes and imports confirm with a toast that offers Undo."

- [ ] **Step 4: Run the tests**

Run: `pnpm exec vitest run packages/core && pnpm --filter @pillowfund/core typecheck`
Expected: all pass. (`apps/web` may fail typecheck where it builds presets; there are none yet, so it should pass too: check with `pnpm typecheck`.)

---

### Task 2: Decoding and the CSV reader

**Files:**

- Create: `web/packages/core/src/import/decode.ts`, `web/packages/core/src/import/csv.ts`
- Test: `web/packages/core/src/import/decode.test.ts`, `web/packages/core/src/import/csv.test.ts`

**Interfaces:**

- Produces: `decodeFile(bytes: Uint8Array): string`; `utf8Bytes(text: string): Uint8Array`; `type Delimiter = ',' | ';' | '\t'`; `sniffDelimiter(text: string): Delimiter`; `parseCsv(text: string, delimiter?: Delimiter): string[][]`.

- [ ] **Step 1: Write the failing tests**

`decode.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { decodeFile, utf8Bytes } from './decode.ts';

describe('decodeFile', () => {
  it('reads UTF-8 and drops a byte order mark', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8Bytes('Gavėjas,Suma')]);
    expect(decodeFile(bytes)).toBe('Gavėjas,Suma');
  });

  it('falls back to windows-1257 for older Baltic exports', () => {
    // "Gavėjas" with ė as 0xEB, which isn't valid UTF-8 on its own
    const bytes = new Uint8Array([0x47, 0x61, 0x76, 0xeb, 0x6a, 0x61, 0x73]);
    expect(decodeFile(bytes)).toBe('Gavėjas');
  });
});
```

`csv.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseCsv, sniffDelimiter } from './csv.ts';

describe('sniffDelimiter', () => {
  it('picks the most common delimiter in the header, ignoring quoted text', () => {
    expect(sniffDelimiter('"Amount, (UAH)",Description,MCC\n1;2;3;4')).toBe(',');
    expect(sniffDelimiter('Data;Suma;"a,b,c"\n')).toBe(';');
    expect(sniffDelimiter('Date\tAmount\tPayee')).toBe('\t');
    expect(sniffDelimiter('Date')).toBe(',');
  });
});

describe('parseCsv', () => {
  it('splits rows and cells', () => {
    expect(parseCsv('a,b\n1,2\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('reads quoted cells with delimiters, doubled quotes and line breaks', () => {
    expect(parseCsv('"Card amount, (UAH)","Say ""hi""","two\nlines"')).toEqual([
      ['Card amount, (UAH)', 'Say "hi"', 'two\nlines'],
    ]);
  });

  it('handles CRLF, semicolons and tabs', () => {
    expect(parseCsv('a;b\r\n1;2\r\n', ';')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('keeps ragged rows and trailing empty cells, and drops blank lines', () => {
    expect(parseCsv('"a","b","c",\n"1","2"\n\n"3",\n')).toEqual([
      ['a', 'b', 'c', ''],
      ['1', '2'],
      ['3', ''],
    ]);
  });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec vitest run packages/core/src/import`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement**

`decode.ts`:

```ts
// Core compiles without DOM or Node types; `TextDecoder` and `TextEncoder` exist in every
// runtime core targets. These declare the parts used here.
declare class TextDecoder {
  constructor(label?: string, options?: { fatal?: boolean });
  decode(input: Uint8Array): string;
}
declare class TextEncoder {
  encode(input: string): Uint8Array;
}

/** Text as UTF-8 bytes; also for tests, which share core's types without `TextEncoder`. */
export function utf8Bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/**
 * A bank file's text. Exports are UTF-8 (a byte order mark is dropped), except older Baltic
 * ones in windows-1257: bytes that aren't valid UTF-8 are read as that instead.
 */
export function decodeFile(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1257').decode(bytes);
  }
}
```

`csv.ts`:

```ts
export type Delimiter = ',' | ';' | '\t';

const delimiters: readonly Delimiter[] = [',', ';', '\t'];

/** The delimiter used most in the first line, outside quotes; `,` when there's none. */
export function sniffDelimiter(text: string): Delimiter {
  const counts = new Map<string, number>();
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && (char === '\n' || char === '\r')) break;
    else if (!quoted) counts.set(char, (counts.get(char) ?? 0) + 1);
  }
  return delimiters.reduce((best, delimiter) =>
    (counts.get(delimiter) ?? 0) > (counts.get(best) ?? 0) ? delimiter : best,
  );
}

/**
 * Rows of cells (RFC 4180): quoted cells may hold the delimiter, line breaks and doubled
 * quotes. Rows keep their own length, since banks omit trailing cells; blank lines are dropped.
 */
export function parseCsv(text: string, delimiter: Delimiter = sniffDelimiter(text)): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    if (row.some((value) => value !== '')) rows.push(row);
    row = [];
    cell = '';
  };
  for (let index = 0; index < text.length; index++) {
    const char = text.charAt(index);
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text.charAt(index + 1) === '"') {
        cell += '"';
        index++;
      } else quoted = false;
    } else if (char === '"' && cell === '') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text.charAt(index + 1) === '\n') index++;
      endRow();
    } else {
      cell += char;
    }
  }
  if (cell !== '' || row.length > 0) endRow();
  return rows;
}
```

- [ ] **Step 4: Run the tests**

Run: `pnpm exec vitest run packages/core/src/import`
Expected: PASS.

---

### Task 3: Cell values

**Files:**

- Create: `web/packages/core/src/import/values.ts`
- Test: `web/packages/core/src/import/values.test.ts`

**Interfaces:**

- Produces:
  - `cellValue(text: string): string`: trimmed, `''` for `—` and `–`.
  - `cellReader(header: readonly string[], cells: readonly string[]): (name: string) => string`.
  - `parseBankAmount(text: string, decimalSeparator: '.' | ','): Cents | null`.
  - `type BankDateFormat = ImportPreset['dateFormat']`; `parseBankDate(text: string, format: BankDateFormat): IsoDate | null`.
  - `currencyCode(text: string): string`: letter code, numeric codes translated, `''` when empty.
  - `supportedCurrency(code: string): Currency | null`.
  - `joinKey(...parts: string[]): string`.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest';
import {
  cellReader,
  cellValue,
  currencyCode,
  joinKey,
  parseBankAmount,
  parseBankDate,
  supportedCurrency,
} from './values.ts';

describe('cellValue', () => {
  it('trims, and reads dashes as empty', () => {
    expect(cellValue('  Rimi ')).toBe('Rimi');
    expect(cellValue('—')).toBe('');
    expect(cellValue(' – ')).toBe('');
  });
});

describe('cellReader', () => {
  it('reads cells by header name, with missing cells as empty', () => {
    const cell = cellReader(['Date', 'Amount', 'Note'], ['2026-11-02', ' -3.20 ']);
    expect(cell('Amount')).toBe('-3.20');
    expect(cell('Note')).toBe('');
    expect(cell('Nope')).toBe('');
  });
});

describe('parseBankAmount', () => {
  it('reads dot decimals', () => {
    expect(parseBankAmount('-18.57', '.')).toBe(-1857);
    expect(parseBankAmount('1000', '.')).toBe(100000);
    expect(parseBankAmount('5594.6', '.')).toBe(559460);
    expect(parseBankAmount('1,234.50', '.')).toBe(123450);
  });

  it('reads comma decimals with dot or space grouping', () => {
    expect(parseBankAmount('-3,20', ',')).toBe(-320);
    expect(parseBankAmount('2 400,00', ',')).toBe(240000);
    expect(parseBankAmount('1.240,5', ',')).toBe(124050);
    expect(parseBankAmount('−3,20', ',')).toBe(-320);
  });

  it('refuses what is not an amount', () => {
    expect(parseBankAmount('', '.')).toBeNull();
    expect(parseBankAmount('12.345', '.')).toBeNull();
    expect(parseBankAmount('3,20', '.')).toBe(32000);
    expect(parseBankAmount('abc', '.')).toBeNull();
    expect(parseBankAmount('-0', '.')).toBe(0);
  });
});

describe('parseBankDate', () => {
  it('reads both formats and ignores a time', () => {
    expect(parseBankDate('2026-09-01 12:46:54', 'YYYY-MM-DD')).toBe('2026-09-01');
    expect(parseBankDate('11.11.2026 14:15:18', 'DD.MM.YYYY')).toBe('2026-11-11');
    expect(parseBankDate('2026-09-01', 'YYYY-MM-DD')).toBe('2026-09-01');
  });

  it('refuses dates that do not exist or do not fit the format', () => {
    expect(parseBankDate('2026-02-30', 'YYYY-MM-DD')).toBeNull();
    expect(parseBankDate('2026-09-01', 'DD.MM.YYYY')).toBeNull();
    expect(parseBankDate('', 'YYYY-MM-DD')).toBeNull();
  });
});

describe('currency codes', () => {
  it('reads letter and numeric codes', () => {
    expect(currencyCode('eur')).toBe('EUR');
    expect(currencyCode('980')).toBe('UAH');
    expect(currencyCode('985')).toBe('PLN');
    expect(currencyCode('—')).toBe('');
  });

  it('knows which are supported', () => {
    expect(supportedCurrency('UAH')).toBe('UAH');
    expect(supportedCurrency('PLN')).toBeNull();
    expect(supportedCurrency('')).toBeNull();
  });
});

describe('joinKey', () => {
  it('joins with a separator no bank text contains', () => {
    expect(joinKey('a', 'b')).toBe('a\u001fb');
  });
});
```

Note `parseBankAmount('3,20', '.')` is 32000 on purpose: with a dot decimal separator the comma groups thousands, so the mapping step shows a nonsense amount and the user switches the separator. The preview makes this visible; guessing would hide it.

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec vitest run packages/core/src/import/values.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement**

```ts
import { isIsoDate } from '../model/dates.ts';
import type { ImportPreset, IsoDate } from '../model/types.ts';
import { currencies, type Currency } from '../money/currency.ts';
import type { Cents } from '../money/money.ts';

/** A cell's text, trimmed. Monobank writes an em dash for "nothing", so dashes read as empty. */
export function cellValue(text: string): string {
  const trimmed = text.trim();
  return trimmed === '—' || trimmed === '–' ? '' : trimmed;
}

/** Reads a row's cells by header name. Missing cells, as in ragged rows, read as `''`. */
export function cellReader(
  header: readonly string[],
  cells: readonly string[],
): (name: string) => string {
  return (name) => cellValue(cells[header.indexOf(name)] ?? '');
}

/**
 * An amount from a bank file, in cents. Stricter than `parseMoney`, which reads what people
 * type: the decimal separator is known, the other one only groups thousands, and at most two
 * decimals are allowed.
 */
export function parseBankAmount(text: string, decimalSeparator: '.' | ','): Cents | null {
  const grouping = decimalSeparator === '.' ? ',' : '.';
  let value = text.replace(/[\s  ']/g, '').replaceAll(grouping, '');
  let sign = 1;
  if (value.startsWith('-') || value.startsWith('−')) {
    sign = -1;
    value = value.slice(1);
  } else if (value.startsWith('+')) {
    value = value.slice(1);
  }
  const [whole = '', fraction = '', ...rest] = value.split(decimalSeparator);
  if (rest.length > 0 || !/^\d+$/.test(whole) || !/^\d{0,2}$/.test(fraction)) return null;
  const cents = Number(whole + fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) return null;
  return cents === 0 ? 0 : sign * cents;
}

export type BankDateFormat = ImportPreset['dateFormat'];

/** A bank date as `'YYYY-MM-DD'`, ignoring any time after it; `null` if it isn't a real date. */
export function parseBankDate(text: string, format: BankDateFormat): IsoDate | null {
  const date = text.trim().split(/[\sT]/)[0] ?? '';
  let iso = date;
  if (format === 'DD.MM.YYYY') {
    const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(date);
    if (!match) return null;
    iso = `${match[3]}-${match[2]}-${match[1]}`;
  }
  return isIsoDate(iso) ? iso : null;
}

/** ISO 4217 numeric codes banks use, for the supported currencies and common neighbors. */
const numericCodes: Readonly<Record<string, string>> = {
  '978': 'EUR',
  '980': 'UAH',
  '840': 'USD',
  '826': 'GBP',
  '985': 'PLN',
  '203': 'CZK',
  '348': 'HUF',
  '946': 'RON',
  '975': 'BGN',
  '752': 'SEK',
  '578': 'NOK',
  '208': 'DKK',
  '756': 'CHF',
};

/** A currency cell as a letter code: `'eur'` → `'EUR'`, `'980'` → `'UAH'`, empty → `''`. */
export function currencyCode(text: string): string {
  const value = cellValue(text).toUpperCase();
  return numericCodes[value] ?? value;
}

export function supportedCurrency(code: string): Currency | null {
  return currencies.find((currency) => currency === code) ?? null;
}

/** Joins the parts of a row key with the unit separator, which bank text never contains. */
export function joinKey(...parts: string[]): string {
  return parts.join('\u001f');
}
```

- [ ] **Step 4: Run the tests**

Run: `pnpm exec vitest run packages/core/src/import/values.test.ts`
Expected: PASS.

---

### Task 4: Format types and Revolut

**Files:**

- Create: `web/packages/core/src/import/types.ts`, `web/packages/core/src/import/formats/revolut.ts`
- Test: `web/packages/core/src/import/formats/revolut.test.ts`, plus `web/packages/core/src/import/formats/testing.ts` (shared test helper)

**Interfaces:**

- Consumes: `parseCsv`, `cellReader`, `parseBankAmount`, `parseBankDate`, `currencyCode`, `joinKey`.
- Produces:

```ts
export interface ImportRow {
  date: IsoDate;
  amount: Cents;
  /** Letter code such as `'EUR'`; `''` when the file doesn't say (the account decides). */
  currency: string;
  /** The bank's payee text, before cleanup. */
  text: string;
  note?: string;
  /** Identifies the row within its format, for the import hash. */
  key: string;
  /** Splits one file between accounts: Revolut's Current and Savings. */
  group?: string;
  hints?: { transfer?: boolean; mcc?: string };
}

export type ReadRow = { kind: 'row'; row: ImportRow } | { kind: 'skip' } | { kind: 'invalid' };

export interface BankFormat {
  /** Stable, since it's part of every import hash: `'revolut'`, or a preset's ID. */
  id: string;
  matches(header: readonly string[]): boolean;
  /** The file's currency when the header names it (Monobank's "(UAH)"). */
  currency(header: readonly string[]): string | null;
  read(cells: readonly string[], header: readonly string[]): ReadRow;
}
```

and `revolut: BankFormat`.

- [ ] **Step 1: Write the test helper and failing tests**

`formats/testing.ts`:

```ts
import { parseCsv } from '../csv.ts';
import type { BankFormat, ImportRow } from '../types.ts';

/** Reads a CSV fixture with one format: what it matched, and the rows it read or skipped. */
export function readWith(format: BankFormat, csv: string) {
  const [header = [], ...rows] = parseCsv(csv);
  const results = rows.map((cells) => format.read(cells, header));
  return {
    matches: format.matches(header),
    currency: format.currency(header),
    rows: results.flatMap((result): ImportRow[] => (result.kind === 'row' ? [result.row] : [])),
    kinds: results.map((result) => result.kind),
  };
}
```

`formats/revolut.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { revolut } from './revolut.ts';
import { readWith } from './testing.ts';

const csv = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
CARD_PAYMENT,Current,2026-11-02 08:15:02,2026-11-03 10:01:44,Coffee Corner,-3.2,0,EUR,COMPLETED,96.8
TRANSFER,Current,2026-11-02 09:00:00,2026-11-02 09:00:01,To EUR Savings,-50,0,EUR,COMPLETED,46.8
TRANSFER,Savings,2026-11-02 09:00:00,2026-11-02 09:00:01,From EUR Current,50,0,EUR,COMPLETED,150
CARD_PAYMENT,Current,2026-11-03 12:00:00,,Book Nook,-12.99,0,EUR,PENDING,
EXCHANGE,Current,2026-11-04 18:30:10,2026-11-04 18:30:10,Exchanged to PLN,-20,0.5,EUR,COMPLETED,26.3
CARD_PAYMENT,Current,2026-11-05 10:00:00,2026-11-05 10:00:00,Bad Row,abc,0,EUR,COMPLETED,26.3
`;

describe('revolut', () => {
  const read = readWith(revolut, csv);

  it('recognizes the header', () => {
    expect(read.matches).toBe(true);
    expect(revolut.matches(['Date', 'Amount'])).toBe(false);
  });

  it('imports completed rows only, and flags rows it cannot read', () => {
    expect(read.kinds).toEqual(['row', 'row', 'row', 'skip', 'row', 'invalid']);
  });

  it('reads a card payment', () => {
    expect(read.rows[0]).toEqual({
      date: '2026-11-02',
      amount: -320,
      currency: 'EUR',
      text: 'Coffee Corner',
      group: 'Current',
      key: ['2026-11-02 08:15:02', 'Coffee Corner', '-3.2', '0', '96.8', 'Current'].join('\u001f'),
    });
  });

  it('takes the fee off the amount', () => {
    expect(read.rows[3]?.amount).toBe(-2050);
  });

  it('hints at transfers and splits by product', () => {
    expect(read.rows[1]).toMatchObject({
      group: 'Current',
      hints: { transfer: true },
    });
    expect(read.rows[2]).toMatchObject({
      group: 'Savings',
      amount: 5000,
      hints: { transfer: true },
    });
    expect(read.rows[0]?.hints).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec vitest run packages/core/src/import/formats`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement**

`types.ts`: the interfaces above, importing `IsoDate` from `../model/types.ts` and `Cents` from `../money/money.ts` (type-only imports).

`formats/revolut.ts`:

```ts
import type { BankFormat } from '../types.ts';
import { cellReader, currencyCode, joinKey, parseBankAmount, parseBankDate } from '../values.ts';

const columns = [
  'Type',
  'Product',
  'Started Date',
  'Completed Date',
  'Description',
  'Amount',
  'Fee',
  'Currency',
  'State',
  'Balance',
];
const transferTypes = new Set(['TRANSFER', 'TOPUP']);

/**
 * Revolut's account statement. Dates come from Started Date, when the money moved; the fee is
 * charged on top, so it comes off the amount; only COMPLETED rows changed the balance. There's
 * no transaction ID, so the key includes the full timestamp and the balance after the row.
 */
export const revolut: BankFormat = {
  id: 'revolut',
  matches: (header) => columns.every((name) => header.includes(name)),
  currency: () => null,
  read(cells, header) {
    const cell = cellReader(header, cells);
    if (cell('State') !== 'COMPLETED') return { kind: 'skip' };
    const date = parseBankDate(cell('Started Date'), 'YYYY-MM-DD');
    const amount = parseBankAmount(cell('Amount'), '.');
    const fee = cell('Fee') === '' ? 0 : parseBankAmount(cell('Fee'), '.');
    if (date === null || amount === null || fee === null) return { kind: 'invalid' };
    const product = cell('Product');
    return {
      kind: 'row',
      row: {
        date,
        amount: amount - fee,
        currency: currencyCode(cell('Currency')),
        text: cell('Description'),
        key: joinKey(
          cell('Started Date'),
          cell('Description'),
          cell('Amount'),
          cell('Fee'),
          cell('Balance'),
          product,
        ),
        ...(product !== '' && { group: product }),
        ...(transferTypes.has(cell('Type')) && { hints: { transfer: true } }),
      },
    };
  },
};
```

- [ ] **Step 4: Run the tests**

Run: `pnpm exec vitest run packages/core/src/import/formats`
Expected: PASS.

---

### Task 5: Swedbank

**Files:**

- Create: `web/packages/core/src/import/formats/swedbank.ts`
- Test: `web/packages/core/src/import/formats/swedbank.test.ts`

**Interfaces:**

- Produces: `swedbankLt: BankFormat` (id `'swedbank-lt'`).

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest';
import { swedbankLt } from './swedbank.ts';
import { readWith } from './testing.ts';

const csv = `"Account No","","Date","Beneficiary","Details","Amount","Currency","D/K","Record ID","Code","Reference No","Doc. No","Code in payer IS","Client code","Originator","Beneficiary party",
"LT001234","10","2026-11-01","","Opening balance","500.00","EUR","K","","AS","","",
"LT001234","20","2026-11-02","RIMI LIETUVA 01234 VILNIUS","PIRKINYS 000000******0000 2026.11.01 24.80 EUR (000000) RIMI LIETUVA 01234 VILNIUS","24.80","EUR","D","2026110200000001","K","","","",
"LT001234","20","2026-11-03","Example Employer UAB","Salary for October","2400.00","EUR","K","2026110300000002","MK","","DOC-1","","","Example Employer UAB","",
"LT001234","20","2026-11-04","","Bank fee","1.50","EUR","D","","K","","",
"LT001234","82","2026-11-30","","Turnover","2424.80","EUR","","","","","",
`;

describe('swedbankLt', () => {
  const read = readWith(swedbankLt, csv);

  it('recognizes the header and imports transaction rows only', () => {
    expect(read.matches).toBe(true);
    expect(read.kinds).toEqual(['skip', 'row', 'row', 'row', 'skip']);
  });

  it('takes the sign from D/K and keys rows by Record ID', () => {
    expect(read.rows[0]).toEqual({
      date: '2026-11-02',
      amount: -2480,
      currency: 'EUR',
      text: 'RIMI LIETUVA 01234 VILNIUS',
      key: '2026110200000001',
    });
    expect(read.rows[1]).toMatchObject({
      amount: 240000,
      key: '2026110300000002',
    });
  });

  it('keeps details as a note unless they repeat a card payment', () => {
    expect(read.rows[0]?.note).toBeUndefined();
    expect(read.rows[1]?.note).toBe('Salary for October');
  });

  it('falls back to the details for the payee, and to a content key without a Record ID', () => {
    expect(read.rows[2]).toMatchObject({ text: 'Bank fee', amount: -150 });
    expect(read.rows[2]?.note).toBeUndefined();
    expect(read.rows[2]?.key).toBe(['2026-11-04', 'D', '1.50', 'Bank fee'].join('\u001f'));
  });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec vitest run packages/core/src/import/formats/swedbank.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement**

```ts
import type { BankFormat } from '../types.ts';
import { cellReader, currencyCode, joinKey, parseBankAmount, parseBankDate } from '../values.ts';

const columns = ['Date', 'Beneficiary', 'Details', 'Amount', 'Currency', 'D/K', 'Record ID'];

/**
 * Swedbank Lithuania's account statement. The unnamed second column is the row type: only
 * `20` is a transaction (`10` opens the balance, the last rows are totals). Amounts are
 * positive and D/K gives the direction. Card payments repeat the payee in Details along with
 * masked card digits, so those details aren't kept as a note.
 */
export const swedbankLt: BankFormat = {
  id: 'swedbank-lt',
  matches: (header) => header[0] === 'Account No' && columns.every((name) => header.includes(name)),
  currency: () => null,
  read(cells, header) {
    if (cells[1]?.trim() !== '20') return { kind: 'skip' };
    const cell = cellReader(header, cells);
    const date = parseBankDate(cell('Date'), 'YYYY-MM-DD');
    const amount = parseBankAmount(cell('Amount'), '.');
    const direction = cell('D/K');
    if (date === null || amount === null || (direction !== 'D' && direction !== 'K')) {
      return { kind: 'invalid' };
    }
    const details = cell('Details');
    const text = cell('Beneficiary') || details;
    const keepNote = details !== '' && details !== text && !details.startsWith('PIRKINYS');
    return {
      kind: 'row',
      row: {
        date,
        amount: direction === 'D' ? -amount : amount,
        currency: currencyCode(cell('Currency')),
        text,
        ...(keepNote && { note: details }),
        key: cell('Record ID') || joinKey(cell('Date'), direction, cell('Amount'), details),
      },
    };
  },
};
```

- [ ] **Step 4: Run the tests**

Run: `pnpm exec vitest run packages/core/src/import/formats/swedbank.test.ts`
Expected: PASS.

---

### Task 6: Monobank and the bundled list

**Files:**

- Create: `web/packages/core/src/import/formats/monobank.ts`, `web/packages/core/src/import/formats/index.ts`
- Test: `web/packages/core/src/import/formats/monobank.test.ts`

**Interfaces:**

- Produces: `monobank: BankFormat` (id `'monobank'`); `bundledFormats: readonly BankFormat[]`.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest';
import { bundledFormats } from './index.ts';
import { monobank } from './monobank.ts';
import { readWith } from './testing.ts';

const english = `"Date and time",Description,MCC,"Card currency amount, (UAH)","Operation amount","Operation currency","Exchange rate","Commission, (UAH)","Cashback amount, (UAH)",Balance
"03.11.2026 14:15:18",Game Store,5816,-520.5,-520.5,UAH,—,—,—,1479.5
"02.11.2026 10:00:00","From EUR card",4829,2000.0,40.0,EUR,50.0,—,—,2000.0
"01.11.2026 09:00:00",Broken,5411,—,—,UAH,—,—,—,0
`;

// Positional match: the header's language doesn't matter.
const ukrainian = `"Дата i час операції","Деталі операції",MCC,"Сума в валюті картки (EUR)","Сума в валюті операції",Валюта,Курс,"Сума комісій (EUR)","Сума кешбеку (EUR)","Залишок після операції"
"04.11.2026 08:00:00",Кав'ярня,5814,-3.5,-3.5,EUR,—,—,—,96.5
`;

describe('monobank', () => {
  const read = readWith(monobank, english);

  it('recognizes the header and reads the card currency from it', () => {
    expect(read.matches).toBe(true);
    expect(read.currency).toBe('UAH');
    expect(read.kinds).toEqual(['row', 'row', 'invalid']);
  });

  it('imports the card currency amount, with the MCC as a hint', () => {
    expect(read.rows[0]).toEqual({
      date: '2026-11-03',
      amount: -52050,
      currency: 'UAH',
      text: 'Game Store',
      key: ['03.11.2026 14:15:18', 'Game Store', '-520.5', '1479.5'].join('\u001f'),
      hints: { mcc: '5816' },
    });
  });

  it('hints at transfers between cards', () => {
    expect(read.rows[1]).toMatchObject({
      amount: 200000,
      hints: { mcc: '4829', transfer: true },
    });
  });

  it('matches a Ukrainian export too', () => {
    const uk = readWith(monobank, ukrainian);
    expect(uk.matches).toBe(true);
    expect(uk.currency).toBe('EUR');
    expect(uk.rows[0]).toMatchObject({
      amount: -350,
      text: "Кав'ярня",
      currency: 'EUR',
    });
  });
});

describe('bundledFormats', () => {
  it('has unique IDs, and no two formats claim the same fixture header', () => {
    const ids = bundledFormats.map((format) => format.id);
    expect(new Set(ids).size).toBe(ids.length);
    const header = english.split('\n')[0] ?? '';
    expect(bundledFormats.filter((format) => readWith(format, header).matches)).toEqual([monobank]);
  });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec vitest run packages/core/src/import/formats/monobank.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement**

`formats/monobank.ts`:

```ts
import type { BankFormat } from '../types.ts';
import { cellValue, joinKey, parseBankAmount, parseBankDate } from '../values.ts';

/** "Card currency amount, (UAH)" → `'UAH'`. */
function cardCurrency(header: readonly string[]): string | null {
  return /\(([A-Z]{3})\)/.exec(header[3] ?? '')?.[1] ?? null;
}

/**
 * Monobank's card statement, one card and currency per file. Recognized by column position,
 * since the header follows the export's language. The card currency amount is what changed the
 * balance; the operation amount and rate only describe a payment in another currency. No ID,
 * so the key includes the time and the balance after the row. MCC 4829 is a money transfer.
 */
export const monobank: BankFormat = {
  id: 'monobank',
  matches: (header) => header.length >= 10 && header[2] === 'MCC' && cardCurrency(header) !== null,
  currency: cardCurrency,
  read(cells, header) {
    const at = (index: number) => cellValue(cells[index] ?? '');
    const date = parseBankDate(at(0), 'DD.MM.YYYY');
    const amount = parseBankAmount(at(3), '.');
    if (date === null || amount === null) return { kind: 'invalid' };
    const mcc = at(2);
    return {
      kind: 'row',
      row: {
        date,
        amount,
        currency: cardCurrency(header) ?? '',
        text: at(1),
        key: joinKey(at(0), at(1), at(3), at(9)),
        ...(mcc !== '' && {
          hints: { mcc, ...(mcc === '4829' && { transfer: true }) },
        }),
      },
    };
  },
};
```

`formats/index.ts`:

```ts
import type { BankFormat } from '../types.ts';
import { monobank } from './monobank.ts';
import { revolut } from './revolut.ts';
import { swedbankLt } from './swedbank.ts';

/** Bank formats that ship with the app. A user's own preset for the same header wins. */
export const bundledFormats: readonly BankFormat[] = [revolut, swedbankLt, monobank];
```

- [ ] **Step 4: Run the tests**

Run: `pnpm exec vitest run packages/core/src/import/formats`
Expected: PASS.

---

### Task 7: Hashes and user presets

**Files:**

- Create: `web/packages/core/src/import/hash.ts`, `web/packages/core/src/import/presets.ts`
- Test: `web/packages/core/src/import/hash.test.ts`, `web/packages/core/src/import/presets.test.ts`

**Interfaces:**

- Consumes: `utf8Bytes` from `decode.ts`.
- Produces: `sha256Hex(text: string): Promise<string>`; `importHash(formatId: string, key: string, occurrence: number): Promise<string>`; `presetId(header: readonly string[]): Promise<string>`; `presetFormat(preset: ImportPreset): BankFormat`; `importFormats(presets: readonly ImportPreset[]): BankFormat[]` (presets first, then bundled).

- [ ] **Step 1: Write the failing tests**

`hash.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { importHash, sha256Hex } from './hash.ts';

describe('sha256Hex', () => {
  it('matches the standard test vector', async () => {
    expect(await sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('importHash', () => {
  it('is stable, short, and tells formats, keys and occurrences apart', async () => {
    const hash = await importHash('revolut', 'k1', 0);
    expect(hash).toHaveLength(32);
    expect(await importHash('revolut', 'k1', 0)).toBe(hash);
    expect(await importHash('revolut', 'k1', 1)).not.toBe(hash);
    expect(await importHash('monobank', 'k1', 0)).not.toBe(hash);
    expect(await importHash('revolut', 'k2', 0)).not.toBe(hash);
  });
});
```

`presets.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { ImportPreset } from '../model/types.ts';
import { parseCsv } from './csv.ts';
import { revolut } from './formats/revolut.ts';
import { importFormats, presetFormat, presetId } from './presets.ts';

const header = ['Data', 'Gavėjas', 'Suma', 'Paskirtis', ''];
const preset: ImportPreset = {
  id: 'preset:1',
  name: 'My bank',
  header,
  columns: { date: 0, payee: 1, amount: 2, note: 3 },
  dateFormat: 'DD.MM.YYYY',
  decimalSeparator: ',',
  currency: 'EUR',
};

describe('presetId', () => {
  it('ignores case, spacing and trailing empty columns', async () => {
    const id = await presetId(header);
    expect(id).toMatch(/^preset:[0-9a-f]{32}$/);
    expect(await presetId([' data', 'GAVĖJAS ', 'Suma', 'Paskirtis'])).toBe(id);
    expect(await presetId(['Data', 'Suma'])).not.toBe(id);
  });
});

describe('presetFormat', () => {
  const format = presetFormat(preset);

  it('recognizes its header the way presetId normalizes it', () => {
    expect(format.id).toBe('preset:1');
    expect(format.matches(['DATA', 'Gavėjas', 'Suma', 'Paskirtis'])).toBe(true);
    expect(format.matches(['Data', 'Suma'])).toBe(false);
    expect(format.currency(header)).toBe('EUR');
  });

  it('reads rows by column index', () => {
    const [row] = parseCsv('29.12.2026;RIMI LIETUVA;-24,80;Kortelės operacija', ';');
    expect(format.read(row ?? [], header)).toEqual({
      kind: 'row',
      row: {
        date: '2026-12-29',
        amount: -2480,
        currency: 'EUR',
        text: 'RIMI LIETUVA',
        note: 'Kortelės operacija',
        key: ['2026-12-29', '-2480', 'RIMI LIETUVA', 'Kortelės operacija'].join('\u001f'),
      },
    });
  });

  it('flags rows that do not fit the mapping', () => {
    expect(format.read(['2026-12-29', 'Rimi', '-24,80'], header)).toEqual({
      kind: 'invalid',
    });
  });
});

describe('importFormats', () => {
  it('puts the user presets before the bundled formats', () => {
    const formats = importFormats([preset]);
    expect(formats[0]?.id).toBe('preset:1');
    expect(formats).toContain(revolut);
  });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec vitest run packages/core/src/import/hash.test.ts packages/core/src/import/presets.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement**

`hash.ts`:

```ts
import { utf8Bytes } from './decode.ts';
import { joinKey } from './values.ts';

// Core compiles without DOM or Node types; Web Crypto exists in every runtime core targets.
// This declares the part used here.
declare const crypto: {
  subtle: {
    digest(algorithm: 'SHA-256', data: Uint8Array): Promise<ArrayBuffer>;
  };
};

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', utf8Bytes(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * What marks an imported transaction, to skip it next time. The occurrence counts earlier rows
 * with the same key in the file, so two identical coffees stay two, and importing the same
 * file again gives the same hashes. 128 bits are plenty for one person's history.
 */
export async function importHash(
  formatId: string,
  key: string,
  occurrence: number,
): Promise<string> {
  return (await sha256Hex(joinKey(formatId, key, String(occurrence)))).slice(0, 32);
}
```

`presets.ts`:

```ts
import type { ImportPreset } from '../model/types.ts';
import { bundledFormats } from './formats/index.ts';
import { sha256Hex } from './hash.ts';
import type { BankFormat } from './types.ts';
import { cellValue, joinKey, parseBankAmount, parseBankDate } from './values.ts';

/** A header as compared: names trimmed and lowercased, trailing empty columns dropped. */
function normalizeHeader(header: readonly string[]): string {
  const names = header.map((name) => name.trim().toLowerCase());
  while (names.at(-1) === '') names.pop();
  return joinKey(...names);
}

/**
 * A user preset's ID, from its header, so two devices that map the same bank's file save one
 * preset and sync merges it.
 */
export async function presetId(header: readonly string[]): Promise<string> {
  return `preset:${(await sha256Hex(normalizeHeader(header))).slice(0, 32)}`;
}

/** A user's preset as a format: columns by index, signed amounts. */
export function presetFormat(preset: ImportPreset): BankFormat {
  const signature = normalizeHeader(preset.header);
  const { columns } = preset;
  return {
    id: preset.id,
    matches: (header) => normalizeHeader(header) === signature,
    currency: () => preset.currency ?? null,
    read(cells) {
      const at = (index: number | undefined) =>
        index === undefined ? '' : cellValue(cells[index] ?? '');
      const date = parseBankDate(at(columns.date), preset.dateFormat);
      const amount = parseBankAmount(at(columns.amount), preset.decimalSeparator);
      if (date === null || amount === null) return { kind: 'invalid' };
      const text = at(columns.payee);
      const note = at(columns.note);
      return {
        kind: 'row',
        row: {
          date,
          amount,
          currency: preset.currency ?? '',
          text,
          ...(note !== '' && { note }),
          key: joinKey(date, String(amount), text, note),
        },
      };
    },
  };
}

/** Every format a file is checked against, the user's own presets first. */
export function importFormats(presets: readonly ImportPreset[]): BankFormat[] {
  return [...presets.map(presetFormat), ...bundledFormats];
}
```

- [ ] **Step 4: Run the tests**

Run: `pnpm exec vitest run packages/core/src/import`
Expected: PASS.

---

### Task 8: Reading a file, and the currency check

**Files:**

- Create: `web/packages/core/src/import/read.ts`, `web/packages/core/src/import/currency.ts`
- Test: `web/packages/core/src/import/read.test.ts`, `web/packages/core/src/import/currency.test.ts`

**Interfaces:**

- Consumes: `decodeFile`, `parseCsv`, `BankFormat`, `ImportRow`, `supportedCurrency`.
- Produces:

```ts
export const maxFileBytes = 5 * 1024 * 1024;
export const maxRows = 20_000;

export interface ReadRowsResult {
  format: BankFormat;
  rows: ImportRow[];
  /** Rows the format leaves out on purpose: pending, opening balances, totals. */
  skipped: number;
  /** 1-based data row numbers (the header isn't counted) the format couldn't read. */
  invalidRows: number[];
}

export type ReadFileResult =
  | { kind: 'problem'; problem: 'tooLarge' | 'empty' | 'unreadable' }
  | { kind: 'unrecognized'; header: string[]; cells: string[][] }
  | ({ kind: 'read'; header: string[]; cells: string[][] } & ReadRowsResult);

export function readFile(bytes: Uint8Array, formats: readonly BankFormat[]): ReadFileResult;
export function readRows(
  format: BankFormat,
  header: readonly string[],
  cells: readonly (readonly string[])[],
): ReadRowsResult;

export type CurrencyCheck =
  | { kind: 'ok' }
  | { kind: 'unknown' }
  | { kind: 'mismatch'; fileCurrency: Currency }
  | { kind: 'unsupported'; code: string };

export function checkCurrency(rows: readonly ImportRow[], accountCurrency: Currency): CurrencyCheck;
export function groupsOf(rows: readonly ImportRow[]): string[];
```

`header` and `cells` are kept in the result so the Map step can show the first rows and re-read with a new preset via `readRows`.

- [ ] **Step 1: Write the failing tests**

`read.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { ImportPreset } from '../model/types.ts';
import { utf8Bytes as bytes } from './decode.ts';
import { importFormats } from './presets.ts';
import { maxFileBytes, readFile, readRows } from './read.ts';

const formats = importFormats([]);

const revolutCsv = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
CARD_PAYMENT,Current,2026-11-02 08:15:02,2026-11-03 10:01:44,Coffee Corner,-3.2,0,EUR,COMPLETED,96.8
CARD_PAYMENT,Current,2026-11-03 12:00:00,,Book Nook,-12.99,0,EUR,PENDING,
CARD_PAYMENT,Current,2026-11-05 10:00:00,2026-11-05 10:00:00,Bad Row,abc,0,EUR,COMPLETED,26.3
`;

describe('readFile', () => {
  it('reads a recognized file', () => {
    const result = readFile(bytes(revolutCsv), formats);
    if (result.kind !== 'read') throw new Error(result.kind);
    expect(result.format.id).toBe('revolut');
    expect(result.rows.map((row) => row.text)).toEqual(['Coffee Corner']);
    expect(result.skipped).toBe(1);
    expect(result.invalidRows).toEqual([3]);
  });

  it('hands back an unknown file for mapping', () => {
    const result = readFile(bytes('Data;Suma\n29.12.2026;-3,20\n'), formats);
    expect(result).toEqual({
      kind: 'unrecognized',
      header: ['Data', 'Suma'],
      cells: [['29.12.2026', '-3,20']],
    });
  });

  it('prefers a user preset over a bundled format for the same header', () => {
    const header = revolutCsv.split('\n')[0]?.split(',') ?? [];
    const preset: ImportPreset = {
      id: 'preset:mine',
      name: 'Mine',
      header,
      columns: { date: 2, payee: 4, amount: 5 },
      dateFormat: 'YYYY-MM-DD',
      decimalSeparator: '.',
      currency: 'EUR',
    };
    const result = readFile(bytes(revolutCsv), importFormats([preset]));
    expect(result.kind === 'read' && result.format.id).toBe('preset:mine');
  });

  it('stops on empty, oversized and binary files', () => {
    expect(readFile(bytes(''), formats)).toEqual({
      kind: 'problem',
      problem: 'empty',
    });
    expect(readFile(bytes('Date,Amount\n'), formats)).toEqual({
      kind: 'problem',
      problem: 'empty',
    });
    expect(readFile(new Uint8Array(maxFileBytes + 1), formats)).toEqual({
      kind: 'problem',
      problem: 'tooLarge',
    });
    expect(readFile(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]), formats)).toEqual({
      kind: 'problem',
      problem: 'unreadable',
    });
  });

  it('stops on too many rows', () => {
    const many = `Date,Amount\n${'2026-11-02,1\n'.repeat(20_001)}`;
    expect(readFile(bytes(many), formats)).toEqual({
      kind: 'problem',
      problem: 'tooLarge',
    });
  });
});

describe('readRows', () => {
  it('re-reads cells with another format, as the Map step does', () => {
    const result = readFile(bytes('Data;Suma;Gavėjas\n29.12.2026;-3,20;Kavinė\n'), formats);
    if (result.kind !== 'unrecognized') throw new Error(result.kind);
    const preset: ImportPreset = {
      id: 'preset:x',
      name: 'X',
      header: result.header,
      columns: { date: 0, amount: 1, payee: 2 },
      dateFormat: 'DD.MM.YYYY',
      decimalSeparator: ',',
      currency: 'EUR',
    };
    const [format] = importFormats([preset]);
    if (!format) throw new Error('no format');
    expect(readRows(format, result.header, result.cells).rows).toMatchObject([
      { date: '2026-12-29', amount: -320, text: 'Kavinė' },
    ]);
  });
});
```

`currency.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { checkCurrency, groupsOf } from './currency.ts';
import type { ImportRow } from './types.ts';

const row = (currency: string, group?: string): ImportRow => ({
  date: '2026-11-02',
  amount: -100,
  currency,
  text: 'x',
  key: 'k',
  ...(group !== undefined && { group }),
});

describe('checkCurrency', () => {
  it('is fine when rows are in the account currency, even mixed with others', () => {
    expect(checkCurrency([row('EUR')], 'EUR')).toEqual({ kind: 'ok' });
    expect(checkCurrency([row('EUR'), row('PLN'), row('UAH')], 'EUR')).toEqual({
      kind: 'ok',
    });
  });

  it('asks when the file does not say', () => {
    expect(checkCurrency([row(''), row('')], 'EUR')).toEqual({
      kind: 'unknown',
    });
  });

  it('stops on a file in the other supported currency', () => {
    expect(checkCurrency([row('UAH'), row('PLN')], 'EUR')).toEqual({
      kind: 'mismatch',
      fileCurrency: 'UAH',
    });
  });

  it('stops on a file in an unsupported currency, naming it', () => {
    expect(checkCurrency([row('PLN'), row('PLN')], 'EUR')).toEqual({
      kind: 'unsupported',
      code: 'PLN',
    });
  });
});

describe('groupsOf', () => {
  it('lists groups in file order, once each', () => {
    expect(groupsOf([row('EUR', 'Current'), row('EUR', 'Savings'), row('EUR', 'Current')])).toEqual(
      ['Current', 'Savings'],
    );
    expect(groupsOf([row('EUR')])).toEqual([]);
  });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec vitest run packages/core/src/import/read.test.ts packages/core/src/import/currency.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement**

`read.ts`:

```ts
import { parseCsv } from './csv.ts';
import { decodeFile } from './decode.ts';
import type { BankFormat, ImportRow } from './types.ts';

export const maxFileBytes = 5 * 1024 * 1024;
export const maxRows = 20_000;

// (ReadRowsResult and ReadFileResult exactly as in Interfaces above, with their doc comments.)

/**
 * A bank file, read with the first format that recognizes its header (pass `importFormats`,
 * so the user's presets come first), or handed back for mapping when none does.
 */
export function readFile(bytes: Uint8Array, formats: readonly BankFormat[]): ReadFileResult {
  if (bytes.length > maxFileBytes) return { kind: 'problem', problem: 'tooLarge' };
  const text = decodeFile(bytes);
  // A spreadsheet or PDF picked by mistake; CSV text never holds NUL.
  if (text.includes('\u0000')) return { kind: 'problem', problem: 'unreadable' };
  const [header, ...cells] = parseCsv(text);
  if (header === undefined || cells.length === 0) return { kind: 'problem', problem: 'empty' };
  if (cells.length > maxRows) return { kind: 'problem', problem: 'tooLarge' };
  const format = formats.find((candidate) => candidate.matches(header));
  if (format === undefined) return { kind: 'unrecognized', header, cells };
  return { kind: 'read', header, cells, ...readRows(format, header, cells) };
}

/** Reads every data row with `format`; also how the Map step re-reads with a new preset. */
export function readRows(
  format: BankFormat,
  header: readonly string[],
  cells: readonly (readonly string[])[],
): ReadRowsResult {
  const rows: ImportRow[] = [];
  const invalidRows: number[] = [];
  let skipped = 0;
  cells.forEach((rowCells, index) => {
    const result = format.read(rowCells, header);
    if (result.kind === 'row') rows.push(result.row);
    else if (result.kind === 'skip') skipped += 1;
    else invalidRows.push(index + 1);
  });
  return { format, rows, skipped, invalidRows };
}
```

`currency.ts`:

```ts
import type { Currency } from '../money/currency.ts';
import type { ImportRow } from './types.ts';
import { supportedCurrency } from './values.ts';

// (CurrencyCheck exactly as in Interfaces above.)

/**
 * Whether a file's rows can go into an account in `accountCurrency`. Fine when any row is in
 * it (rows in other currencies are unticked as drafts); otherwise the file is in another
 * supported currency (offer a new account), an unsupported one (stop at Upload, naming it), or
 * doesn't say (ask).
 */
export function checkCurrency(
  rows: readonly ImportRow[],
  accountCurrency: Currency,
): CurrencyCheck {
  const codes = rows.map((row) => row.currency).filter((code) => code !== '');
  if (codes.length === 0) return { kind: 'unknown' };
  if (codes.includes(accountCurrency)) return { kind: 'ok' };
  const fileCurrency = codes.map(supportedCurrency).find((currency) => currency !== null);
  if (fileCurrency) return { kind: 'mismatch', fileCurrency };
  return { kind: 'unsupported', code: codes[0] ?? '' };
}

/** The groups in a file, in order (Revolut's products), for asking which one to import. */
export function groupsOf(rows: readonly ImportRow[]): string[] {
  return [...new Set(rows.flatMap((row) => (row.group === undefined ? [] : [row.group])))];
}
```

- [ ] **Step 4: Run the tests**

Run: `pnpm exec vitest run packages/core/src/import`
Expected: PASS.

---

### Task 9: Drafts, with duplicates and currency reasons

**Files:**

- Modify: `web/packages/core/src/model/dates.ts` (add `nextDay`), `web/packages/core/src/model/model.test.ts` or the existing dates test file (check where `previousDay` is tested; put `nextDay` beside it)
- Create: `web/packages/core/src/import/drafts.ts`
- Test: `web/packages/core/src/import/drafts.test.ts`

**Interfaces:**

- Consumes: `importHash`, `supportedCurrency`, `ImportRow`, `Transaction`, `previousDay`.
- Produces:

```ts
export function nextDay(date: IsoDate): IsoDate; // in dates.ts

export type DraftReason = 'duplicate' | 'addedByHand' | 'otherCurrency' | 'unsupportedCurrency';
export interface ImportDraft {
  row: ImportRow;
  importHash: string;
  /** Ticked for import. Starts unticked when there's a reason. */
  include: boolean;
  reason?: DraftReason;
  /** The existing transaction a `duplicate` or `addedByHand` draft matches. */
  matchId?: string;
}
export interface DraftInput {
  formatId: string;
  rows: readonly ImportRow[];
  accountCurrency: Currency;
  /** The target account's transactions. */
  existing: readonly Transaction[];
}
export function draftImport(input: DraftInput): Promise<ImportDraft[]>;
```

- [ ] **Step 1: Write the failing tests**

Beside the `previousDay` tests:

```ts
describe('nextDay', () => {
  it('crosses months, years and leap days', () => {
    expect(nextDay('2026-12-03')).toBe('2026-12-04');
    expect(nextDay('2026-11-30')).toBe('2026-12-01');
    expect(nextDay('2026-12-31')).toBe('2027-01-01');
    expect(nextDay('2028-02-28')).toBe('2028-02-29');
    expect(nextDay('2026-02-28')).toBe('2026-03-01');
  });
});
```

`drafts.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { Transaction } from '../model/types.ts';
import { draftImport } from './drafts.ts';
import { importHash } from './hash.ts';
import type { ImportRow } from './types.ts';

const row = (fields: Partial<ImportRow> = {}): ImportRow => ({
  date: '2026-11-02',
  amount: -320,
  currency: 'EUR',
  text: 'Coffee Corner',
  key: 'k1',
  ...fields,
});

const existing = (fields: Partial<Transaction>): Transaction => ({
  id: 't1',
  accountId: 'a1',
  date: '2026-11-02',
  amount: -320,
  payee: 'Coffee Corner',
  categoryId: null,
  ...fields,
});

const draft = (rows: ImportRow[], transactions: Transaction[] = []) =>
  draftImport({
    formatId: 'revolut',
    rows,
    accountCurrency: 'EUR',
    existing: transactions,
  });

describe('draftImport', () => {
  it('ticks new rows and gives each an import hash', async () => {
    const [first] = await draft([row()]);
    expect(first).toEqual({
      row: row(),
      importHash: await importHash('revolut', 'k1', 0),
      include: true,
    });
  });

  it('keeps identical rows apart by occurrence, the same way on every import', async () => {
    const drafts = await draft([row(), row()]);
    expect(drafts.map((d) => d.importHash)).toEqual([
      await importHash('revolut', 'k1', 0),
      await importHash('revolut', 'k1', 1),
    ]);
  });

  it('skips rows already imported', async () => {
    const hash = await importHash('revolut', 'k1', 0);
    const [first, second] = await draft(
      [row(), row()],
      [existing({ id: 'old', importHash: hash })],
    );
    expect(first).toMatchObject({
      include: false,
      reason: 'duplicate',
      matchId: 'old',
    });
    expect(second).toMatchObject({ include: true });
  });

  it('skips rows that look like one added by hand, within a day, each match once', async () => {
    const drafts = await draft(
      [row({ key: 'a' }), row({ key: 'b' }), row({ key: 'c', date: '2026-11-05' })],
      [existing({ id: 'hand', date: '2026-11-01' })],
    );
    expect(drafts.map((d) => [d.include, d.reason, d.matchId])).toEqual([
      [false, 'addedByHand', 'hand'],
      [true, undefined, undefined],
      [true, undefined, undefined],
    ]);
  });

  it('does not treat an imported transaction as one added by hand', async () => {
    const [first] = await draft([row()], [existing({ importHash: 'other' })]);
    expect(first?.include).toBe(true);
  });

  it('unticks rows in another currency, and the account decides when a row does not say', async () => {
    const drafts = await draft([
      row({ key: 'a', currency: 'UAH' }),
      row({ key: 'b', currency: 'PLN' }),
      row({ key: 'c', currency: '' }),
    ]);
    expect(drafts.map((d) => [d.include, d.reason])).toEqual([
      [false, 'otherCurrency'],
      [false, 'unsupportedCurrency'],
      [true, undefined],
    ]);
  });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm exec vitest run packages/core/src/import/drafts.test.ts packages/core/src/model`
Expected: FAIL, `nextDay` and `drafts.ts` missing.

- [ ] **Step 3: Implement**

`dates.ts`, after `previousDay`:

```ts
/** `'2026-12-31'` → `'2027-01-01'`; crosses months and years. */
export function nextDay(date: IsoDate): IsoDate {
  const { year, month } = parseYearMonth(monthOf(date));
  const day = Number(date.slice(8, 10));
  if (day < daysInMonth(year, month)) {
    return `${date.slice(0, 8)}${String(day + 1).padStart(2, '0')}`;
  }
  return `${addMonths(monthOf(date), 1)}-01`;
}
```

`drafts.ts`:

```ts
import { nextDay, previousDay } from '../model/dates.ts';
import type { IsoDate, Transaction } from '../model/types.ts';
import type { Currency } from '../money/currency.ts';
import { importHash } from './hash.ts';
import type { ImportRow } from './types.ts';
import { supportedCurrency } from './values.ts';

// (DraftReason, ImportDraft and DraftInput exactly as in Interfaces above.)

/**
 * The rows as drafts for the Review step: each with its import hash, ticked unless it's in
 * another currency, already imported, or looks like one entered by hand (same amount within a
 * day; each of those matches one row at most). A row whose file doesn't say its currency is
 * in the account's.
 */
export async function draftImport(input: DraftInput): Promise<ImportDraft[]> {
  const occurrences = new Map<string, number>();
  const hashed = await Promise.all(
    input.rows.map(async (row) => {
      const occurrence = occurrences.get(row.key) ?? 0;
      occurrences.set(row.key, occurrence + 1);
      return {
        row,
        hash: await importHash(input.formatId, row.key, occurrence),
      };
    }),
  );

  const imported = new Map<string, string>();
  for (const transaction of input.existing) {
    if (transaction.importHash !== undefined) imported.set(transaction.importHash, transaction.id);
  }
  const byHand = input.existing.filter((transaction) => transaction.importHash === undefined);
  const claimed = new Set<string>();

  return hashed.map(({ row, hash }): ImportDraft => {
    const base = { row, importHash: hash };
    const currency = row.currency === '' ? input.accountCurrency : row.currency;
    if (currency !== input.accountCurrency) {
      const reason = supportedCurrency(currency) ? 'otherCurrency' : 'unsupportedCurrency';
      return { ...base, include: false, reason };
    }
    const duplicate = imported.get(hash);
    if (duplicate !== undefined) {
      return {
        ...base,
        include: false,
        reason: 'duplicate',
        matchId: duplicate,
      };
    }
    const match = byHand.find(
      (transaction) =>
        !claimed.has(transaction.id) &&
        transaction.amount === row.amount &&
        withinADay(transaction.date, row.date),
    );
    if (match) {
      claimed.add(match.id);
      return {
        ...base,
        include: false,
        reason: 'addedByHand',
        matchId: match.id,
      };
    }
    return { ...base, include: true };
  });
}

function withinADay(a: IsoDate, b: IsoDate): boolean {
  return a === b || previousDay(a) === b || nextDay(a) === b;
}
```

Note: the occurrence counter runs synchronously inside `map` before the first `await`, so the order is the file's order.

- [ ] **Step 4: Run the tests**

Run: `pnpm exec vitest run packages/core`
Expected: PASS.

---

### Task 10: Exports, full check, review

**Files:**

- Modify: `web/packages/core/src/index.ts`

- [ ] **Step 1: Add exports**

Add `nextDay` to the `./model/dates.ts` export list, and a new section after "Transactions":

```ts
// Import
export { bundledFormats } from './import/formats/index.ts';
export { importFormats, presetFormat, presetId } from './import/presets.ts';
export {
  maxFileBytes,
  maxRows,
  readFile,
  readRows,
  type ReadFileResult,
  type ReadRowsResult,
} from './import/read.ts';
export { checkCurrency, groupsOf, type CurrencyCheck } from './import/currency.ts';
export {
  draftImport,
  type DraftInput,
  type DraftReason,
  type ImportDraft,
} from './import/drafts.ts';
export type { BankFormat, ImportRow, ReadRow } from './import/types.ts';
```

- [ ] **Step 2: Format and run everything**

Run (from `web/`): `pnpm exec prettier --write packages/core/src`
Run (from the repo root): `just check`
Expected: lint, typecheck and every test pass (355 before this plan, plus the new ones).

- [ ] **Step 3: Review with Bohdan**

Show `git status` and a summary of the diff. Commit only when he approves, as one commit:

```bash
git add docs/design.md docs/superpowers web/packages/core
git commit -m "Read bank CSV files into import drafts

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
