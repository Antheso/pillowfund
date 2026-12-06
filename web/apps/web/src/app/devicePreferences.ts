// Device preferences (language, theme, last quick add account) live in plain localStorage,
// outside the encrypted vault. Browsers that block site data make localStorage throw; then
// preferences start from their defaults and choices are kept in memory for this visit.
const thisVisit = new Map<string, string | null>();

export function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return thisVisit.get(key) ?? null;
  }
}

/** Saves the value, or forgets the key for `null`. */
export function savePreference(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    thisVisit.set(key, value);
  }
}
