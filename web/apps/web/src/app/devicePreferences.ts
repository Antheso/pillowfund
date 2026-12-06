// Device preferences (language, theme, last quick add account) live in plain localStorage,
// outside the encrypted vault. Browsers that block site data make every localStorage call
// throw; preferences then fall back to their defaults, and choices last for this visit only.

export function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Saves the value, or forgets the key for `null`. */
export function savePreference(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice still applies until the tab closes.
  }
}
