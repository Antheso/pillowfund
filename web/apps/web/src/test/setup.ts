import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { i18n } from '@/app/i18n';

// Each test starts from a fresh browser: no saved choices, system theme, English.
afterEach(async () => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  await i18n.changeLanguage('en');
  document.documentElement.lang = 'en';
});
