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
    const balance = parseBankAmount(at(9), '.');
    return {
      kind: 'row',
      row: {
        date,
        amount,
        currency: cardCurrency(header) ?? '',
        text: at(1),
        key: joinKey(at(0), at(1), at(3), at(9)),
        ...(mcc !== '' && { hints: { mcc, ...(mcc === '4829' && { transfer: true }) } }),
        ...(balance !== null && { balance }),
      },
    };
  },
};
