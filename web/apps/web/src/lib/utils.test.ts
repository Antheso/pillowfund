import { describe, expect, it } from 'vitest';
import { cn } from './utils';

describe('cn', () => {
  it('keeps our font sizes and colors apart', () => {
    expect(cn('text-body', 'text-primary')).toBe('text-body text-primary');
    expect(cn('text-muted-foreground text-hero', 'text-foreground')).toBe(
      'text-hero text-foreground',
    );
  });

  it('lets a later font size win over an earlier one', () => {
    expect(cn('text-body', 'text-hero')).toBe('text-hero');
  });

  it('merges ordinary conflicts', () => {
    expect(cn('px-2 py-1', 'px-4', undefined, null)).toBe('py-1 px-4');
  });
});
