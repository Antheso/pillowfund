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
 * charged on top, so it comes off the amount; only COMPLETED rows changed the balance, and PENDING ones will. There's
 * no transaction ID, so the key includes the full timestamp and the balance after the row.
 */
export const revolut: BankFormat = {
  id: 'revolut',
  matches: (header) => columns.every((name) => header.includes(name)),
  currency: () => null,
  read(cells, header) {
    const cell = cellReader(header, cells);
    const state = cell('State');
    if (state !== 'COMPLETED' && state !== 'PENDING') return { kind: 'skip' };
    const date = parseBankDate(cell('Started Date'), 'YYYY-MM-DD');
    const amount = parseBankAmount(cell('Amount'), '.');
    const fee = cell('Fee') === '' ? 0 : parseBankAmount(cell('Fee'), '.');
    if (date === null || amount === null || fee === null) {
      return { kind: state === 'PENDING' ? 'skip' : 'invalid' };
    }
    const balance = parseBankAmount(cell('Balance'), '.');
    const product = cell('Product');
    return {
      kind: state === 'PENDING' ? 'pending' : 'row',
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
        ...(balance !== null && { balance }),
      },
    };
  },
};
