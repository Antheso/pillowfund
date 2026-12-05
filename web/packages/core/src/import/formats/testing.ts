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
