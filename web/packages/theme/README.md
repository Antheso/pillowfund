# @pillowfund/theme

Lavender dusk design tokens. [`src/tokens.ts`](src/tokens.ts) is the single source of truth; everything else is generated from it or reads it.

| Export                           | What it is                                                                                                            | Used by                                           |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `@pillowfund/theme`              | Plain TS objects: `colors.light`, `colors.dark`, `fonts`, `fontWeights`, `fontSizes` (px), `radii` (px), `space` (px) | React Native later, and any TS that needs a value |
| `@pillowfund/theme/tailwind.css` | Tailwind v4 theme (imports `theme.css`)                                                                               | `apps/web`, `apps/site`                           |
| `@pillowfund/theme/theme.css`    | Only the CSS variables, light and dark                                                                                | Anything styled without Tailwind                  |
| `@pillowfund/theme/fonts.css`    | Self-hosted Nunito (variable, with Cyrillic) and JetBrains Mono 500                                                   | `apps/web`, `apps/site`                           |

## Using it in an app

```css
@import 'tailwindcss';
@import '@pillowfund/theme/fonts.css';
@import '@pillowfund/theme/tailwind.css';
```

```tsx
<p className="text-label text-muted-foreground">Left to spend this month</p>
<p className="text-hero font-bold tabular-nums">€1,240</p>
```

## Names

CSS variables and Tailwind colors use [shadcn/ui](https://ui.shadcn.com/docs/theming)'s vocabulary, so its components work unchanged. The design doc and `tokens.ts` use design names. **One name flips:** the design's `accent` (lavender fills) is shadcn's `primary`, and shadcn's `accent` is the soft hover background.

| Design token (`tokens.ts`) | CSS variable / Tailwind color                                              | Example                        |
| -------------------------- | -------------------------------------------------------------------------- | ------------------------------ |
| `background`               | `background`                                                               | `bg-background`                |
| `surface`                  | `card`, `popover`                                                          | `bg-card`                      |
| `surfaceSubtle`            | `muted`                                                                    | `bg-muted`                     |
| `text`                     | `foreground`, `card-foreground`, `popover-foreground`, `accent-foreground` | `text-foreground`              |
| `textSecondary`            | `muted-foreground`                                                         | `text-muted-foreground`        |
| `placeholder`              | `placeholder`                                                              | `placeholder:text-placeholder` |
| `accent`                   | `primary`                                                                  | `bg-primary`                   |
| `onAccent`                 | `primary-foreground`                                                       | `text-primary-foreground`      |
| `accentText`               | `link`, `ring`, `secondary-foreground`                                     | `text-link`, `ring-ring`       |
| `accentTextHover`          | `link-hover`                                                               | `hover:text-link-hover`        |
| `accentBorder`             | `accent-border`                                                            | `border-accent-border`         |
| `border`                   | `border`                                                                   | `border-border`                |
| `borderControl`            | `input`                                                                    | `border-input`                 |
| `chip`                     | `secondary`                                                                | `bg-secondary`                 |
| `navActive`                | `accent`                                                                   | `bg-accent`                    |
| `track`                    | `track`                                                                    | `bg-track`                     |
| `over`                     | `over`                                                                     | `bg-over`                      |
| `overText`                 | `over-foreground`                                                          | `text-over-foreground`         |
| `overSoft`                 | `over-soft`                                                                | `bg-over-soft`                 |
| `highlight`                | `highlight`                                                                | `bg-highlight`                 |
| `mascotCoin`               | `mascot-coin`                                                              | `fill-mascot-coin`             |

Tailwind's default palette is removed, so `bg-red-500` or `text-white` don't exist. There is no red token yet: it arrives with the first delete confirmation, the only place red is allowed.

Type sizes are named by role: `text-caption` (12), `text-small` (13), `text-label` (14), `text-body` (15), `text-control` (16), `text-title` (18), `text-lead` (20), `text-heading` (22), `text-stat` (24), `text-display` (26), `text-page` (30), `text-hero` (40). They're in `rem`, so they follow the browser's font size setting. Tailwind's own `text-sm` and friends remain for shadcn components.

Radii: `rounded-sm` 6px (badges), `rounded-md` 8px (controls), `rounded-lg` 12px (cards), `rounded-xl` 16px (large panels), `rounded-full` (bars, pills).

## Light and dark

The theme follows the system. The light/dark/system switch in Settings pins one by setting `data-theme="light"` or `data-theme="dark"` on `<html>`; removing the attribute goes back to the system. Components rarely need `dark:` because every color is a variable that already changes; when they do, `dark:` follows the same rule.

## Values that aren't in the design doc

The design doc's table and `docs/mockups/Main.dc.html` define the core palette. The other mockups use a few more light-mode colors, so those became tokens too. Where the sources had no value, or a value failed WCAG AA, this package sets one:

| Token                                                                                     | Light                          | Dark      | Why                                                                                             |
| ----------------------------------------------------------------------------------------- | ------------------------------ | --------- | ----------------------------------------------------------------------------------------------- |
| `placeholder`                                                                             | `#716C85` (mockups: `#8A8599`) | `#8D879C` | Placeholder text needs 4.5:1; the mockup value had 3.6:1                                        |
| `borderControl`                                                                           | `#8F8AA1` (mockups: `#DDD7E8`) | `#706A7F` | Input outlines need 3:1 (WCAG 1.4.11); the mockup value had 1.4:1. Agreed on Dec 3, 2026        |
| `surfaceSubtle`, `accentBorder`, `accentTextHover`, `overSoft`, `highlight`, `mascotCoin` | from the mockups               | derived   | Light-only in the mockups; dark values chosen to keep the same role and pass the contrast tests |

The over-budget bar on its track has 1.7:1 in light mode. That is accepted: the note next to it ("€20 over, that's okay") carries the same information as text.

## Changing a token

1. Edit `src/tokens.ts`.
2. Run `pnpm --filter @pillowfund/theme generate` and commit `theme.css` and `tailwind.css`.
3. Run `pnpm test`. The contrast tests check every text pair the screens use (4.5:1) and the controls, focus ring and bars (3:1), in both schemes. Another test fails if the generated CSS is stale.
