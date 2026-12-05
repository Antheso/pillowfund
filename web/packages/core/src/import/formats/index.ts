import type { BankFormat } from '../types.ts';
import { monobank } from './monobank.ts';
import { revolut } from './revolut.ts';
import { swedbankLt } from './swedbank.ts';

/** Bank formats that ship with the app. A user's own preset for the same header wins. */
export const bundledFormats: readonly BankFormat[] = [revolut, swedbankLt, monobank];
