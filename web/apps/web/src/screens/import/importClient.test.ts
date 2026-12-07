import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultCategories, type ImportPreset } from '@pillowfund/core';
import { draftImportRows, listen, readImport, rereadImport, respond } from './importClient';
import { bytes, revolutCsv, unknownCsv } from './testFiles';

const preset: ImportPreset = {
  id: 'preset:test',
  name: 'My bank',
  header: ['Data', 'Gavėjas', 'Suma', 'Paskirtis'],
  columns: { date: 0, payee: 1, amount: 2, note: 3 },
  dateFormat: 'DD.MM.YYYY',
  decimalSeparator: ',',
};

describe('importClient', () => {
  it('reads a recognized file and names its format instead of sending it', async () => {
    const result = await readImport(bytes(revolutCsv), []);
    expect(result).toMatchObject({ kind: 'read', formatId: 'revolut', skipped: 1 });
    expect(result).not.toHaveProperty('format');
    if (result.kind === 'read')
      expect(result.rows.map((row) => row.text)).toEqual(['Coffee Corner', 'Green Grocer']);
  });

  it('hands back an unknown file for mapping, then re-reads it with a preset', async () => {
    const result = await readImport(bytes(unknownCsv), []);
    expect(result.kind).toBe('unrecognized');
    if (result.kind !== 'unrecognized') return;
    const reread = await rereadImport(result.header, result.cells, preset);
    expect(reread.formatId).toBe('preset:test');
    expect(reread.rows.map((row) => row.amount)).toEqual([-480, -1520, 125000]);
    expect(reread).not.toHaveProperty('format');
  });

  it('reports problems', async () => {
    expect(await readImport(new Uint8Array(), [])).toEqual({ kind: 'problem', problem: 'empty' });
  });

  it('drafts rows', async () => {
    const result = await readImport(bytes(revolutCsv), []);
    if (result.kind !== 'read') throw new Error('not read');
    const drafts = await draftImportRows(
      {
        formatId: result.formatId,
        rows: result.rows,
        accountCurrency: 'EUR',
        existing: [],
      },
      { rules: [], categories: defaultCategories('en'), history: [] },
      { accountId: 'card', accounts: [] },
    );
    expect(drafts.map((draft) => draft.include)).toEqual([true, true]);
    expect(drafts.map((draft) => [draft.payee, draft.categoryId])).toEqual([
      ['Coffee Corner', 'default:eatingOut'],
      ['Green Grocer', 'default:groceries'],
    ]);
  });

  it('marks rows that look like the other side of a transfer', async () => {
    const result = await readImport(bytes(revolutCsv), []);
    if (result.kind !== 'read') throw new Error('not read');
    const account = (id: string) => ({
      id,
      name: id,
      type: 'checking' as const,
      currency: 'EUR' as const,
      openingBalance: 0,
      openingDate: '2026-01-01',
      archived: false,
    });
    const savingsIn = {
      id: 'savings-in',
      accountId: 'savings',
      date: '2026-11-02',
      amount: 320,
      payee: 'From card',
      categoryId: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const [coffee] = await draftImportRows(
      { formatId: result.formatId, rows: result.rows, accountCurrency: 'EUR', existing: [] },
      { rules: [], categories: defaultCategories('en'), history: [savingsIn] },
      { accountId: 'card', accounts: [account('card'), account('savings')] },
    );
    expect(coffee?.transfer).toEqual({
      transactionId: 'savings-in',
      accountId: 'savings',
      link: true,
    });
  });
});

/** A stand-in for the browser's Worker that answers through the worker's own handler. */
class FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage(request: Parameters<typeof respond>[0]) {
    void respond(request).then((reply) => this.onmessage?.({ data: reply }));
  }
  terminate() {}
}

describe('importClient in a worker', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('answers through the worker', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    expect(await readImport(new Uint8Array(), [])).toEqual({ kind: 'problem', problem: 'empty' });
  });

  it('fails the request when the worker hits an error, instead of waiting forever', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const broken = { ...preset, header: undefined } as unknown as ImportPreset;
    await expect(readImport(bytes(unknownCsv), [broken])).rejects.toThrow();
  });

  it('fails the request when the answer cannot be read', async () => {
    vi.stubGlobal(
      'Worker',
      class extends FakeWorker {
        override postMessage() {
          queueMicrotask(() => this.onmessageerror?.());
        }
      },
    );
    await expect(readImport(new Uint8Array(), [])).rejects.toThrow();
  });
});

describe('the worker side', () => {
  function fakeScope(postMessage: (message: unknown) => void) {
    const scope = {
      onmessage: null as ((event: MessageEvent) => void) | null,
      onmessageerror: null as (() => void) | null,
      postMessage,
    };
    listen(scope);
    return scope;
  }

  it('replies with a failure when the answer cannot be sent', async () => {
    const posted: unknown[] = [];
    const scope = fakeScope((message) => {
      posted.push(message);
      if (posted.length === 1) throw new DOMException('cannot clone', 'DataCloneError');
    });
    scope.onmessage?.({
      data: { kind: 'read', bytes: new Uint8Array(), presets: [] },
    } as MessageEvent);
    await vi.waitFor(() => expect(posted).toHaveLength(2));
    expect(posted[1]).toEqual({ ok: false });
  });

  it('replies with a failure when the request cannot be read', () => {
    const posted: unknown[] = [];
    const scope = fakeScope((message) => posted.push(message));
    scope.onmessageerror?.();
    expect(posted).toEqual([{ ok: false }]);
  });
});
