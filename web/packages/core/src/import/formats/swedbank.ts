import { previousDay } from '../../model/dates.ts';
import type { BankFormat, ReadRow } from '../types.ts';
import { cellReader, currencyCode, joinKey, parseBankAmount, parseBankDate } from '../values.ts';

const columns = ['Date', 'Beneficiary', 'Details', 'Amount', 'Currency', 'D/K', 'Record ID'];

/**
 * Swedbank Lithuania's account statement. The unnamed second column is the row type: only
 * `20` is a transaction; `10` is the balance at the start of the first day, and the last rows
 * are totals. Amounts are positive and D/K gives the direction. Card payments repeat the payee
 * in Details along with masked card digits, so those details aren't kept as a note.
 */
export const swedbankLt: BankFormat = {
  id: 'swedbank-lt',
  matches: (header) => header[0] === 'Account No' && columns.every((name) => header.includes(name)),
  currency: () => null,
  read(cells, header) {
    const type = cells[1]?.trim();
    const cell = cellReader(header, cells);
    if (type === '10') return openingBalance(cell);
    if (type !== '20') return { kind: 'skip' };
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

/** The opening balance row: the balance before the statement's first day, D/K for its sign. */
function openingBalance(cell: (name: string) => string): ReadRow {
  const date = parseBankDate(cell('Date'), 'YYYY-MM-DD');
  const amount = parseBankAmount(cell('Amount'), '.');
  const sign = cell('D/K');
  if (date === null || amount === null || (sign !== 'D' && sign !== 'K')) return { kind: 'skip' };
  return {
    kind: 'balance',
    stated: {
      date: previousDay(date),
      balance: sign === 'D' ? -amount : amount,
      currency: currencyCode(cell('Currency')),
    },
  };
}
