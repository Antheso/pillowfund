import { describe, expect, it } from 'vitest';
import { decodeFile, utf8Bytes } from './decode.ts';

describe('decodeFile', () => {
  it('reads UTF-8 and drops a byte order mark', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8Bytes('Gavėjas,Suma')]);
    expect(decodeFile(bytes)).toBe('Gavėjas,Suma');
  });

  it('falls back to windows-1257 for older Baltic exports', () => {
    // "Gavėjas" with ė as 0xEB, which isn't valid UTF-8 on its own
    const bytes = new Uint8Array([0x47, 0x61, 0x76, 0xeb, 0x6a, 0x61, 0x73]);
    expect(decodeFile(bytes)).toBe('Gavėjas');
  });
});
