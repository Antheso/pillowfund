import {
  draftImport,
  importFormats,
  matchTransfers,
  nameDrafts,
  presetFormat,
  readFile,
  readRows,
  type DraftInput,
  type ImportPreset,
  type ImportRow,
  type StatedBalance,
  type NameInput,
  type NamedDraft,
  type TransferMatchInput,
} from '@pillowfund/core';

export interface ReadRows {
  formatId: string;
  rows: ImportRow[];
  skipped: number;
  invalidRows: number[];
  balances: StatedBalance[];
  pending: ImportRow[];
}

export type ReadResult =
  | { kind: 'problem'; problem: 'tooLarge' | 'empty' | 'unreadable' }
  | { kind: 'unrecognized'; header: string[]; cells: string[][] }
  | ({ kind: 'read'; header: string[]; cells: string[][] } & ReadRows);

export type WorkerRequest =
  | { kind: 'read'; bytes: Uint8Array; presets: ImportPreset[] }
  | { kind: 'reread'; header: string[]; cells: string[][]; preset: ImportPreset }
  | {
      kind: 'draft';
      input: DraftInput;
      names: NameInput;
      /** Transfers are looked up in `names.history`, which the worker has already. */
      link: Omit<TransferMatchInput, 'transactions'>;
    };

/**
 * Answers one request. Formats hold functions, which can't cross `postMessage`, so the answer
 * names the format by ID instead.
 */
async function handle(request: WorkerRequest): Promise<unknown> {
  switch (request.kind) {
    case 'read': {
      const result = readFile(request.bytes, importFormats(request.presets));
      if (result.kind !== 'read') return result;
      const { format, ...rest } = result;
      return { ...rest, formatId: format.id };
    }
    case 'reread': {
      const { format, ...rest } = readRows(
        presetFormat(request.preset),
        request.header,
        request.cells,
      );
      return { ...rest, formatId: format.id };
    }
    case 'draft': {
      const named = nameDrafts(await draftImport(request.input), request.names);
      return matchTransfers(named, { ...request.link, transactions: request.names.history });
    }
  }
}

/** What the worker posts back: the answer, or that the request failed. */
type WorkerReply = { ok: true; answer: unknown } | { ok: false };

/**
 * Answers a request inside the worker. A failure becomes a reply too: a rejection inside a
 * worker never reaches the page, which would wait for an answer forever. The error itself
 * isn't sent, since it could carry file contents.
 */
export async function respond(request: WorkerRequest): Promise<WorkerReply> {
  try {
    return { ok: true, answer: await handle(request) };
  } catch {
    return { ok: false };
  }
}

/** The worker's global scope, as far as `listen` needs it. */
interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  onmessageerror: (() => void) | null;
  postMessage(message: unknown): void;
}

/**
 * Answers requests inside the worker. Every way a request can fail still posts a reply: a
 * request that can't be read, and an answer that can't be sent (structured clone refuses it).
 */
export function listen(scope: WorkerScope): void {
  const fail = () => scope.postMessage({ ok: false } satisfies WorkerReply);
  scope.onmessage = (event) => {
    void respond(event.data).then((reply) => {
      try {
        scope.postMessage(reply);
      } catch {
        fail();
      }
    });
  };
  scope.onmessageerror = fail;
}

/**
 * A fresh worker per request, ended when it answers: an import makes only a few, so there's no
 * queue to manage. Where there are no workers (tests), the request runs here.
 */
function run<T>(request: WorkerRequest): Promise<T> {
  if (typeof Worker === 'undefined') return handle(request) as Promise<T>;
  return new Promise<T>((resolve, reject) => {
    const worker = new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' });
    const fail = () => {
      worker.terminate();
      reject(new Error('The import worker failed'));
    };
    worker.onmessage = (event: MessageEvent<WorkerReply>) => {
      if (!event.data.ok) return fail();
      worker.terminate();
      resolve(event.data.answer as T);
    };
    worker.onerror = fail;
    worker.onmessageerror = fail;
    worker.postMessage(request);
  });
}

export const readImport = (bytes: Uint8Array, presets: ImportPreset[]) =>
  run<ReadResult>({ kind: 'read', bytes, presets });

export const rereadImport = (header: string[], cells: string[][], preset: ImportPreset) =>
  run<ReadRows>({ kind: 'reread', header, cells, preset });

export const draftImportRows = (
  input: DraftInput,
  names: NameInput,
  link: Omit<TransferMatchInput, 'transactions'>,
) => run<NamedDraft[]>({ kind: 'draft', input, names, link });
