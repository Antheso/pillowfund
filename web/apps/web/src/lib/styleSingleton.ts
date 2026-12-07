import { useEffect } from 'react';

/**
 * Stands in for the `react-style-singleton` package (see `resolve.alias` in vite.config.ts).
 * Radix dialogs lock page scroll with react-remove-scroll, which adds its CSS through that
 * package. The original writes a `<style>` element, which our CSP (`style-src 'self'`)
 * blocks; this adopts a constructed stylesheet, which CSP doesn't restrict. react-remove-scroll
 * only imports `styleSingleton`.
 *
 * Returns a component that adds `styles` while any instance of it is mounted.
 */
export function styleSingleton() {
  let mounted = 0;
  let sheet: CSSStyleSheet | null = null;

  const add = (styles: string) => {
    if (mounted++ > 0) return;
    sheet = new CSSStyleSheet();
    sheet.replaceSync(styles);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  };
  const remove = () => {
    if (--mounted > 0) return;
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((other) => other !== sheet);
    sheet = null;
  };

  return function Style({ styles }: { styles: string }) {
    useEffect(() => {
      add(styles);
      return remove;
    }, [styles]);
    return null;
  };
}
