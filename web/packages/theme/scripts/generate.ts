// Writes theme.css and tailwind.css from src/tokens.ts. Run: pnpm --filter @pillowfund/theme generate
import { writeFileSync } from 'node:fs';
import { renderTailwindCss, renderThemeCss } from '../src/css.ts';

const root = new URL('../', import.meta.url);
writeFileSync(new URL('theme.css', root), renderThemeCss());
writeFileSync(new URL('tailwind.css', root), renderTailwindCss());
console.log('Wrote theme.css and tailwind.css');
