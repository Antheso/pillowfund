// Core compiles without DOM or Node types; `TextDecoder` and `TextEncoder` exist in every
// runtime core targets. These declare the parts used here.
declare class TextDecoder {
  constructor(label?: string, options?: { fatal?: boolean });
  decode(input: Uint8Array): string;
}
declare class TextEncoder {
  encode(input: string): Uint8Array;
}

/**
 * A bank file's text. Exports are UTF-8 (a byte order mark is dropped), except older Baltic
 * ones in windows-1257: bytes that aren't valid UTF-8 are read as that instead.
 */
export function decodeFile(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1257').decode(bytes);
  }
}

/** Text as UTF-8 bytes; also for tests, which share core's types without `TextEncoder`. */
export function utf8Bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}
