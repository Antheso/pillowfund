import { readPreference, savePreference } from '@/app/devicePreferences';

// The account quick add used last, so the next one goes to the same place. A device
// preference rather than budget data, like the theme: it's a random ID that says nothing
// about the user, so it can sit in plain localStorage outside the encrypted vault.
const storageKey = 'pillowfund.quickAddAccount';

export function lastQuickAddAccount(): string | null {
  return readPreference(storageKey);
}

export function rememberQuickAddAccount(accountId: string): void {
  savePreference(storageKey, accountId);
}
