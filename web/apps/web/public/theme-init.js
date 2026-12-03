// Applies a pinned light or dark theme before the first paint, so it never flashes.
// A separate file because the Content Security Policy allows no inline scripts.
// Keep the storage key in sync with src/app/theme.ts.
(function () {
  try {
    var theme = localStorage.getItem('pillowfund.theme');
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  } catch {
    // Storage unavailable: follow the system theme.
  }
})();
