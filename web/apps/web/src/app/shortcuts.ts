// Keyboard shortcuts. Apple keyboards use ⌘ (Meta) where Windows and Linux use Ctrl, so one
// shortcut is "⌘K" on a Mac and "Ctrl+K" elsewhere, the convention GitHub, Slack and Linear
// follow. The platform doesn't change while the page is open, so it's read once.

/** True on Mac, iPhone and iPad (iPadOS reports itself as a Mac). */
const apple = /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);

/** How the quick-add shortcut is shown: "⌘K" or "Ctrl K". */
export const quickAddKeys = apple ? '⌘K' : 'Ctrl K';

/** The same, for `aria-keyshortcuts`, so screen readers can announce it. */
export const quickAddAriaKeys = apple ? 'Meta+K' : 'Control+K';

/**
 * True for ⌘K on Apple platforms and Ctrl+K elsewhere. Matches the physical K key too, so it
 * works with a Ukrainian layout, where that key types "л".
 */
export function isQuickAddShortcut(event: KeyboardEvent): boolean {
  const modifier = apple ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  return (
    modifier &&
    !event.altKey &&
    !event.shiftKey &&
    !event.repeat &&
    (event.key.toLowerCase() === 'k' || event.code === 'KeyK')
  );
}
