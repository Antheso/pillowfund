import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Chrome's "Sites can't save data" makes reading `window.localStorage` itself throw; Safari's
// "Block all cookies" makes its methods throw.
function blockStorage() {
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('Access is denied for this document.', 'SecurityError');
  });
}

describe('device preferences with site storage blocked', () => {
  beforeEach(() => {
    vi.resetModules();
    blockStorage();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete document.documentElement.dataset.theme;
  });

  it('starts in the language the browser asks for', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['uk-UA', 'en']);
    const { currentLocale } = await import('./i18n');
    expect(currentLocale()).toBe('uk');
  });

  it('still switches language for this visit', async () => {
    const { currentLocale, setLocale } = await import('./i18n');
    setLocale('uk');
    expect(currentLocale()).toBe('uk');
    expect(document.documentElement.lang).toBe('uk');
  });

  it('follows the system theme, and still pins one for this visit', async () => {
    const { getThemePreference, setThemePreference } = await import('./theme');
    expect(getThemePreference()).toBe('system');
    setThemePreference('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(getThemePreference()).toBe('dark');
    setThemePreference('system');
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('has no last quick add account, and remembers one for this visit', async () => {
    const { lastQuickAddAccount, rememberQuickAddAccount } =
      await import('@/components/quickAdd/lastAccount');
    expect(lastQuickAddAccount()).toBeNull();
    rememberQuickAddAccount('acc-1');
    expect(lastQuickAddAccount()).toBe('acc-1');
  });
});
