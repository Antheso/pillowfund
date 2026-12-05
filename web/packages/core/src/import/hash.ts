import { utf8Bytes } from './decode.ts';
import { joinKey } from './values.ts';

// Core compiles without DOM or Node types; Web Crypto exists in every runtime core targets.
// This declares the part used here.
declare const crypto: {
  subtle: { digest(algorithm: 'SHA-256', data: Uint8Array): Promise<ArrayBuffer> };
};

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', utf8Bytes(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * What marks an imported transaction, to skip it next time. The occurrence counts earlier rows
 * with the same key in the file, so two identical coffees stay two, and importing the same
 * file again gives the same hashes. 128 bits are plenty for one person's history.
 */
export async function importHash(
  formatId: string,
  key: string,
  occurrence: number,
): Promise<string> {
  return (await sha256Hex(joinKey(formatId, key, String(occurrence)))).slice(0, 32);
}
