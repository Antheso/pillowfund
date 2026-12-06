import { parseCsv } from './csv.ts';
import { decodeFile } from './decode.ts';
import type { BankFormat, ImportRow, StatedBalance } from './types.ts';

export const maxFileBytes = 5 * 1024 * 1024;
export const maxRows = 20_000;

export interface ReadRowsResult {
  format: BankFormat;
  rows: ImportRow[];
  /** Rows the format leaves out on purpose: pending, opening balances, totals. */
  skipped: number;
  /** Balances the file states in rows of their own, such as an opening balance. */
  balances: StatedBalance[];
  /** Payments not completed yet, which the file's balances leave out. */
  pending: ImportRow[];
  /** 1-based data row numbers (the header isn't counted) the format couldn't read. */
  invalidRows: number[];
}

/**
 * What a file turned out to be. The header and cells come back too, so the Map step can show
 * the first rows and re-read them with a new preset.
 */
export type ReadFileResult =
  | { kind: 'problem'; problem: 'tooLarge' | 'empty' | 'unreadable' }
  | { kind: 'unrecognized'; header: string[]; cells: string[][] }
  | ({ kind: 'read'; header: string[]; cells: string[][] } & ReadRowsResult);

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
  const balances: StatedBalance[] = [];
  const pending: ImportRow[] = [];
  let skipped = 0;
  cells.forEach((rowCells, index) => {
    const result = format.read(rowCells, header);
    if (result.kind === 'row') rows.push(result.row);
    else if (result.kind === 'invalid') invalidRows.push(index + 1);
    else {
      skipped += 1;
      if (result.kind === 'balance') balances.push(result.stated);
      if (result.kind === 'pending') pending.push(result.row);
    }
  });
  return { format, rows, skipped, invalidRows, balances, pending };
}
