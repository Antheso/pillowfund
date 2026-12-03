/**
 * Lavender dusk: Pillowfund's design tokens, and the single source of truth for them.
 * `theme.css` and `tailwind.css` are generated from this file (`pnpm --filter @pillowfund/theme
 * generate`); React Native will read these objects directly.
 *
 * Sources: docs/design.md ("Visual direction") and the token block in docs/mockups/Main.dc.html.
 * Values marked "derived" are not in either source; see the theme README for how they were chosen.
 */

/** Every color role in the app. Light and dark must both define all of them. */
export interface ColorTokens {
  /** Page background. */
  background: string;
  /** Cards, inputs, popovers. */
  surface: string;
  /** Slightly tinted surface: drop zones, quiet panels. */
  surfaceSubtle: string;
  /** Main text. */
  text: string;
  /** Secondary text: hints, labels, inactive nav. */
  textSecondary: string;
  /** Placeholder text in inputs. Darkened from the mockups to pass WCAG AA (4.5:1). */
  placeholder: string;
  /** Accent for fills and bars (buttons, progress). Never for text: use `accentText`. */
  accent: string;
  /** Text and icons on an `accent` fill. */
  onAccent: string;
  /** Accent as text and links: the darker shade, for AA contrast. Also the focus ring. */
  accentText: string;
  /** Hovered links. */
  accentTextHover: string;
  /** Accent-tinted border: the dashed drop zone. */
  accentBorder: string;
  /** Card and divider borders. Decorative, so it may be soft. */
  border: string;
  /** Borders of inputs, selects and checkboxes. Darkened from the mockups to reach 3:1. */
  borderControl: string;
  /** Progress bar track. */
  track: string;
  /** Category chips. */
  chip: string;
  /** Active nav item and hovered menu items. */
  navActive: string;
  /** Over budget: bar fill. Soft amber, never red. */
  over: string;
  /** Over budget: text. */
  overText: string;
  /** Over budget: soft background, e.g. the "2 duplicates" pill. */
  overSoft: string;
  /** Delete confirmations only: the one place red appears (docs/design.md). */
  danger: string;
  /** Warm row highlight, e.g. likely duplicates in import review. */
  highlight: string;
  /** The coin in the mascot illustration. */
  mascotCoin: string;
}

export type ColorScheme = 'light' | 'dark';

export const colors = {
  light: {
    background: '#F5F3F8',
    surface: '#FFFFFF',
    surfaceSubtle: '#FAF9FC',
    text: '#2C2838',
    textSecondary: '#6B6680',
    placeholder: '#716C85',
    accent: '#7D6BB3',
    onAccent: '#FFFFFF',
    accentText: '#5F4E99',
    accentTextHover: '#4E3F80',
    accentBorder: '#C9C0E3',
    border: '#E7E3EF',
    borderControl: '#8F8AA1',
    track: '#E4E0EC',
    chip: '#EEEAF7',
    navActive: '#E9E4F5',
    over: '#D9A35B',
    overText: '#8F6224',
    overSoft: '#FBF1E2',
    danger: '#B3413A',
    highlight: '#FBF7EF',
    mascotCoin: '#F7E6C8',
  },
  dark: {
    background: '#1B1924',
    surface: '#25222F',
    surfaceSubtle: '#211E2A', // derived
    text: '#E8E4F0',
    textSecondary: '#9E98B0',
    placeholder: '#8D879C', // derived
    accent: '#A898D8',
    onAccent: '#1B1924',
    accentText: '#BCAFE6',
    accentTextHover: '#D3C9F2', // derived
    accentBorder: '#4E4670', // derived
    border: '#353041',
    borderControl: '#706A7F', // derived
    track: '#2E2A3A',
    chip: '#332D45',
    navActive: '#332D45',
    over: '#E2B677',
    overText: '#E2B677',
    overSoft: '#3A3126', // derived
    danger: '#E88B82', // derived
    highlight: '#2A2631', // derived
    mascotCoin: '#4A3D29', // derived
  },
} as const satisfies Record<ColorScheme, ColorTokens>;

export const fonts = {
  /** Rounded and friendly; Cyrillic included for Ukrainian. Digits are tabular by default. */
  sans: "'Nunito Variable', 'Nunito', ui-rounded, system-ui, sans-serif",
  /** Only for the recovery code. */
  mono: "'JetBrains Mono', ui-monospace, monospace",
} as const;

export const fontWeights = {
  regular: 400,
  semibold: 600,
  bold: 700,
  /** JetBrains Mono for the recovery code. */
  mono: 500,
} as const;

/** Font sizes in px, named by role. */
export const fontSizes = {
  /** Chips, keyboard hints. */
  caption: 12,
  /** Notes under bars, day headers, fine print. */
  small: 13,
  /** Secondary text, field labels, links. */
  label: 14,
  /** Default text. */
  body: 15,
  /** Inputs and primary buttons (16px also stops iOS from zooming into inputs). */
  control: 16,
  /** Card headings. */
  title: 18,
  /** Summary amounts, the logo, drop zone headline. */
  lead: 20,
  /** Larger section headings. */
  heading: 22,
  /** Stat amounts on cards. */
  stat: 24,
  /** Headings of single-card screens (unlock, create account). */
  display: 26,
  /** Page headings. */
  page: 30,
  /** The one big number: left to spend. */
  hero: 40,
} as const;

/** Corner radii in px. */
export const radii = {
  /** Small badges, keyboard hints. */
  sm: 6,
  /** Controls: buttons, inputs. */
  md: 8,
  /** Cards. */
  lg: 12,
  /** Large panels: drop zone, dialogs. */
  xl: 16,
  /** Progress bars and pills. */
  full: 9999,
} as const;

/** Spacing scale in px (multiples of 4, the Tailwind default unit). */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
  '3xl': 40,
  '4xl': 48,
} as const;
