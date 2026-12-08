import {
  checkCurrency,
  type BalancePoint,
  type Currency,
  type ImportRow,
  type Mapping,
  type NamedDraft,
} from '@pillowfund/core';
import type { ReadResult } from './importClient';

export interface LoadedFile {
  name: string;
  header: string[];
  cells: string[][];
}

/** Problems that stop a file at Upload. Currency problems are worked out from the account. */
export type UploadProblem = 'tooLarge' | 'empty' | 'unreadable' | 'failed';

export type FileRead = Extract<ReadResult, { kind: 'read' }>;

export type WizardState =
  | { step: 'upload'; accountId: string; file: null; problem: UploadProblem | null }
  | {
      step: 'upload';
      accountId: string;
      file: LoadedFile;
      /** `null` until an unrecognized file is mapped. */
      read: FileRead | null;
      group: string | null;
      mapping: Mapping | null;
    }
  | { step: 'map'; accountId: string; file: LoadedFile; mapping: Mapping }
  | {
      step: 'review';
      accountId: string;
      file: LoadedFile;
      read: FileRead;
      group: string | null;
      /** How the file was mapped, or `null` when its format was recognized. */
      mapping: Mapping | null;
      drafts: NamedDraft[];
      /** The file's balance, offered as the account's new starting point. */
      startingPoint: BalancePoint | null;
      useStartingPoint: boolean;
    };

/** Upload again, after a step's work failed: the account stays, the file goes. */
export function startOver(state: WizardState): WizardState {
  return { step: 'upload', accountId: state.accountId, file: null, problem: 'failed' };
}

/** Back from Map to Upload, keeping the file and the mapping so far. */
export function backFromMap(state: Extract<WizardState, { step: 'map' }>): WizardState {
  return {
    step: 'upload',
    accountId: state.accountId,
    file: state.file,
    read: null,
    group: null,
    mapping: state.mapping,
  };
}

/**
 * Back from Review: to Map for a file that was mapped, else to Upload with the file as read.
 * Review's changes to the rows are dropped; reviewing again starts from the file.
 */
export function backFromReview(state: Extract<WizardState, { step: 'review' }>): WizardState {
  return state.mapping
    ? { step: 'map', accountId: state.accountId, file: state.file, mapping: state.mapping }
    : {
        step: 'upload',
        accountId: state.accountId,
        file: state.file,
        read: state.read,
        group: state.group,
        mapping: null,
      };
}

/** Whether closing should ask first: once a file is loaded. */
export function hasWork(state: WizardState): boolean {
  return state.file !== null;
}

/** The rows going into the account: all of them, or the chosen group's (a Revolut product). */
export function rowsOf(read: FileRead, group: string | null): ImportRow[] {
  return inGroup(read.rows, group);
}

/** The file's pending payments for the account, as `rowsOf` picks its rows. */
export function pendingOf(read: FileRead, group: string | null): ImportRow[] {
  return inGroup(read.pending, group);
}

function inGroup(rows: ImportRow[], group: string | null): ImportRow[] {
  return group === null ? rows : rows.filter((row) => row.group === group);
}

export type CurrencyProblem =
  { kind: 'unsupported'; code: string } | { kind: 'mismatch'; fileCurrency: Currency };

/**
 * Why these rows can't go into an account in `currency`, if they can't. A file that doesn't say
 * its currency is taken to be in the account's.
 */
export function currencyProblem(
  rows: readonly ImportRow[],
  currency: Currency,
): CurrencyProblem | null {
  const check = checkCurrency(rows, currency);
  return check.kind === 'mismatch' || check.kind === 'unsupported' ? check : null;
}
