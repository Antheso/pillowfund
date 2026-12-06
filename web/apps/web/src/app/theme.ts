import { useSyncExternalStore } from 'react';
import { readPreference, savePreference } from './devicePreferences';

/** "system" follows the device; light and dark pin a theme (see packages/theme/README.md). */
export const themePreferences = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof themePreferences)[number];

// Read before first paint by public/theme-init.js, so keep the key in sync with it.
const storageKey = 'pillowfund.theme';
const listeners = new Set<() => void>();

export function getThemePreference(): ThemePreference {
  const saved = readPreference(storageKey);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

export function setThemePreference(preference: ThemePreference): void {
  const root = document.documentElement;
  const pinned = preference === 'system' ? null : preference;
  savePreference(storageKey, pinned);
  if (pinned) root.dataset.theme = pinned;
  else delete root.dataset.theme;
  for (const listener of listeners) listener();
}

/** The saved preference, kept in sync across every component that reads it. */
export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, getThemePreference);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
