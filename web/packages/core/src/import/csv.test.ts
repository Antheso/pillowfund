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
