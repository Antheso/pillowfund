import { useSyncExternalStore } from 'react';

/**
 * Whether a CSS media query matches right now; re-renders when that changes (a window
 * resized, a phone rotated). For layout that CSS alone can't switch, such as which side a
 * drawer slides in from.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
  );
}

/** Tailwind's `md` breakpoint: the sidebar layout rather than bottom tabs. */
export const wideScreen = '(min-width: 48rem)';
