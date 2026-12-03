import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast.ts';
import { colors, type ColorScheme, type ColorTokens } from './tokens.ts';

type Pair = [foreground: keyof ColorTokens, background: keyof ColorTokens];

/** Text the screens actually put on these backgrounds: WCAG AA needs 4.5:1. */
const textPairs: Pair[] = [
  ['text', 'background'],
  ['text', 'surface'],
  ['text', 'navActive'],
  ['text', 'highlight'],
  ['textSecondary', 'background'],
  ['textSecondary', 'surface'],
  ['textSecondary', 'surfaceSubtle'],
  ['placeholder', 'surface'],
  ['placeholder', 'background'],
  ['accentText', 'background'],
  ['accentText', 'surface'],
  ['accentText', 'chip'],
  ['accentTextHover', 'surface'],
  ['onAccent', 'accent'],
  ['overText', 'background'],
  ['overText', 'surface'],
  ['overText', 'overSoft'],
  ['danger', 'background'],
  ['danger', 'surface'],
];

/**
 * Non-text parts people need to see (WCAG 1.4.11): 3:1. Card borders are decorative and
 * not listed. The over-budget bar on its track is not listed either: the kind note next
 * to it ("€20 over, that's okay") carries the same information as text.
 */
const uiPairs: Pair[] = [
  ['borderControl', 'surface'],
  ['borderControl', 'background'],
  ['accent', 'track'],
  ['accent', 'surface'],
  ['accentText', 'surface'], // focus ring
  ['accentText', 'background'], // focus ring
];

const schemes: ColorScheme[] = ['light', 'dark'];

describe.each(schemes)('%s colors', (scheme) => {
  const palette: ColorTokens = colors[scheme];

  it.each(textPairs)('%s on %s meets 4.5:1', (fg, bg) => {
    expect(contrastRatio(palette[fg], palette[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(uiPairs)('%s on %s meets 3:1', (fg, bg) => {
    expect(contrastRatio(palette[fg], palette[bg])).toBeGreaterThanOrEqual(3);
  });

  it('uses #RRGGBB values only', () => {
    for (const value of Object.values(palette)) expect(value).toMatch(/^#[0-9A-F]{6}$/);
  });
});

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBe(1);
    expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2);
  });

  it('rejects malformed colors', () => {
    expect(() => contrastRatio('#FFF', '#000000')).toThrow();
  });
});
