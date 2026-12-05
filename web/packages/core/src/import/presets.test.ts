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
    expect(format.read(['2026-12-29', 'Rimi', '-24,80'], header)).toEqual({ kind: 'invalid' });
  });
});

describe('importFormats', () => {
  it('puts the user presets before the bundled formats', () => {
    const formats = importFormats([preset]);
    expect(formats[0]?.id).toBe('preset:1');
    expect(formats).toContain(revolut);
  });
});
