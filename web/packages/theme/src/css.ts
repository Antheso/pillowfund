import { colors, fonts, fontSizes, radii, type ColorTokens } from './tokens.ts';

/**
 * CSS variable names, in shadcn/ui's vocabulary so its components work as they are,
 * plus Pillowfund's own roles. Watch the one name flip: the design's `accent` (lavender
 * fills) is shadcn's `primary`; shadcn's `accent` is the soft hover background.
 */
export const cssVariables = {
  background: 'background',
  foreground: 'text',
  card: 'surface',
  'card-foreground': 'text',
  popover: 'surface',
  'popover-foreground': 'text',
  primary: 'accent',
  'primary-foreground': 'onAccent',
  secondary: 'chip',
  'secondary-foreground': 'accentText',
  muted: 'surfaceSubtle',
  'muted-foreground': 'textSecondary',
  accent: 'navActive',
  'accent-foreground': 'text',
  border: 'border',
  input: 'borderControl',
  ring: 'accentText',
  placeholder: 'placeholder',
  income: 'accentText',
  link: 'accentText',
  'link-hover': 'accentTextHover',
  'accent-border': 'accentBorder',
  track: 'track',
  over: 'over',
  'over-foreground': 'overText',
  'over-soft': 'overSoft',
  destructive: 'danger',
  highlight: 'highlight',
  'mascot-coin': 'mascotCoin',
} as const satisfies Record<string, keyof ColorTokens>;

const header = (source: string) =>
  `/* Generated from src/tokens.ts by \`pnpm --filter @pillowfund/theme generate\`. Do not edit. */\n` +
  `/* ${source} */\n`;

function variableBlock(selector: string, scheme: keyof typeof colors, indent = ''): string {
  const lines = Object.entries(cssVariables).map(
    ([name, token]) => `${indent}  --${name}: ${colors[scheme][token]};`,
  );
  return [
    `${indent}${selector} {`,
    `${indent}  color-scheme: ${scheme};`,
    ...lines,
    `${indent}}`,
  ].join('\n');
}

/**
 * Light by default; dark when the system prefers it, unless the app pins a theme with
 * `<html data-theme="light|dark">` (the light/dark/system switch in Settings).
 */
export function renderThemeCss(): string {
  return (
    header('Color variables for light and dark. Import tailwind.css instead when using Tailwind.') +
    '\n' +
    variableBlock(':root', 'light') +
    '\n\n' +
    variableBlock(":root[data-theme='dark']", 'dark') +
    '\n\n' +
    '@media (prefers-color-scheme: dark) {\n' +
    variableBlock(":root:not([data-theme='light'])", 'dark', '  ') +
    '\n}\n'
  );
}

const rem = (px: number) => `${px / 16}rem`;

/** Tailwind v4 theme: our colors only (the default palette is removed), fonts, sizes, radii. */
export function renderTailwindCss(): string {
  const colorLines = Object.keys(cssVariables).map((name) => `  --color-${name}: var(--${name});`);
  const sizeLines = Object.entries(fontSizes).map(([name, px]) => `  --text-${name}: ${rem(px)};`);
  const radiusLines = (['sm', 'md', 'lg', 'xl'] as const).map(
    (name) => `  --radius-${name}: ${radii[name]}px;`,
  );

  return [
    header('Tailwind v4 theme. Use after @import "tailwindcss".'),
    "@import './theme.css';",
    '',
    '/* `dark:` follows the same rule as the variables: system preference unless pinned. */',
    '@custom-variant dark {',
    "  &:where([data-theme='dark'], [data-theme='dark'] *) {",
    '    @slot;',
    '  }',
    '  @media (prefers-color-scheme: dark) {',
    "    &:where(:root:not([data-theme='light']), :root:not([data-theme='light']) *) {",
    '      @slot;',
    '    }',
    '  }',
    '}',
    '',
    '@theme {',
    '  /* Only theme colors exist: no bg-red-500 and friends. */',
    '  --color-*: initial;',
    '',
    `  --font-sans: ${fonts.sans};`,
    `  --font-mono: ${fonts.mono};`,
    '',
    ...sizeLines,
    '',
    ...radiusLines,
    '}',
    '',
    '/* inline: utilities point at the variables, so switching the theme needs no rebuild. */',
    '@theme inline {',
    ...colorLines,
    '}',
    '',
  ].join('\n');
}
