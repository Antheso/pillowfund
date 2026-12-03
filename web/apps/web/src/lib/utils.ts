import { fontSizes } from '@pillowfund/theme';
import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge resolves conflicts like `px-2 px-4` → `px-4`, but it only knows Tailwind's
 * default scale. Without this, our `text-body` (a font size) would look like a color and
 * `cn('text-body', 'text-primary')` would drop it.
 */
const twMerge = extendTailwindMerge({
  extend: { theme: { text: Object.keys(fontSizes) } },
});

/** Joins class names, letting later Tailwind classes win over conflicting earlier ones. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
