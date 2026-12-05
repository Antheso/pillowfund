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
