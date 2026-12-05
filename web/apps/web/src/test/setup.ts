import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { i18n } from '@/app/i18n';

// jsdom has no matchMedia. Tests see a wide screen (the sidebar layout); media queries never
// change during a test.
window.matchMedia = (query: string) => {
  // Every current member is checked; the deprecated addListener and removeListener are left
  // out, since nothing calls them.
  const list: Omit<MediaQueryList, 'addListener' | 'removeListener'> = {
    matches: query.includes('min-width'),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  };
  return list as MediaQueryList;
};

// jsdom has no ResizeObserver either; Radix measures some controls (radio groups) with it.
// Nothing resizes in a test, so an observer that never reports is enough.
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// jsdom has no pointer capture; Radix Toast uses it for swipe to dismiss. Nothing swipes in a
// test, so capture that's never held is enough.
Element.prototype.hasPointerCapture = () => false;
Element.prototype.setPointerCapture = () => undefined;
Element.prototype.releasePointerCapture = () => undefined;

// Each test starts from a fresh browser: no saved choices, system theme, English.
afterEach(async () => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  await i18n.changeLanguage('en');
  document.documentElement.lang = 'en';
});
