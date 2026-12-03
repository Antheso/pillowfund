import { readFileSync } from 'node:fs';
import { compile } from '@tailwindcss/node';
import { describe, expect, it } from 'vitest';
import { renderTailwindCss, renderThemeCss } from './css.ts';

const packageDir = new URL('../', import.meta.url);
const read = (file: string) => readFileSync(new URL(file, packageDir), 'utf8');

describe('generated CSS', () => {
  it('is up to date with tokens.ts (run `pnpm --filter @pillowfund/theme generate`)', () => {
    expect(read('theme.css')).toBe(renderThemeCss());
    expect(read('tailwind.css')).toBe(renderTailwindCss());
  });
});

describe('Tailwind theme', () => {
  async function build(candidates: string[]): Promise<string> {
    const compiler = await compile('@import "tailwindcss";\n@import "./tailwind.css";', {
      base: packageDir.pathname,
      onDependency: () => {},
    });
    return compiler.build(candidates);
  }

  it('turns tokens into utilities that read the CSS variables', async () => {
    const css = await build(['bg-background', 'text-muted-foreground', 'bg-over', 'border-input']);
    expect(css).toMatch(/\.bg-background\s*{\s*background-color: var\(--background\)/);
    expect(css).toMatch(/\.text-muted-foreground\s*{\s*color: var\(--muted-foreground\)/);
    expect(css).toMatch(/\.bg-over\s*{\s*background-color: var\(--over\)/);
    expect(css).toMatch(/\.border-input\s*{\s*border-color: var\(--input\)/);
  });

  it('has no default palette, so red can only come from a deliberate token', async () => {
    const css = await build(['bg-red-500', 'text-white']);
    expect(css).not.toContain('.bg-red-500');
    expect(css).not.toContain('.text-white');
  });

  it('provides the type scale, fonts and radii', async () => {
    const css = await build(['text-body', 'text-hero', 'font-sans', 'rounded-md', 'rounded-lg']);
    expect(css).toMatch(/\.text-body\s*{\s*font-size: var\(--text-body\)/);
    expect(css).toContain('--text-body: 0.9375rem');
    expect(css).toContain("--font-sans: 'Nunito Variable'");
    expect(css).toContain('--radius-md: 8px');
    expect(css).toContain('--radius-lg: 12px');
  });

  it('dark: follows the system unless a theme is pinned', async () => {
    const css = await build(['dark:bg-card']);
    expect(css).toContain("[data-theme='dark']");
    expect(css).toContain('prefers-color-scheme: dark');
    expect(css).toContain(":root:not([data-theme='light'])");
  });
});
