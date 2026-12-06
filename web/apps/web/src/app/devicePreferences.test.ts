import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Safari's "Block all cookies" and Chrome's "Sites can't save data" make every localStorage
// call throw.
function blockStorage() {
  const blocked = () => {
    throw new DOMException('The operation is insecure.', 'SecurityError');
  };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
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
    setThemePreference('system');
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('has no last quick add account, and remembering one does nothing', async () => {
    const { lastQuickAddAccount, rememberQuickAddAccount } =
      await import('@/components/quickAdd/lastAccount');
    expect(lastQuickAddAccount()).toBeNull();
    expect(() => rememberQuickAddAccount('acc-1')).not.toThrow();
  });
});
