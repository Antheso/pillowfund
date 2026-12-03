import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { BottomTabs } from './BottomTabs';
import { Sidebar } from './Sidebar';

/** The frame around every screen: sidebar on wide screens, bottom tabs on phones. */
export function AppLayout() {
  const { t } = useTranslation();
  return (
    <div className="min-h-dvh md:flex">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-card px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:ring-3 focus:ring-ring"
      >
        {t('nav.skipToContent')}
      </a>
      <Sidebar className="hidden md:flex" />
      <main
        id="main"
        tabIndex={-1}
        className="w-full max-w-[1080px] min-w-0 px-5 pt-6 pb-28 outline-none md:px-10 md:pt-8 md:pb-12"
      >
        {/* Data is preloaded before the first render, so this almost never shows. A blank
            frame is calmer than a spinner that flashes for a few milliseconds. */}
        <Suspense fallback={null}>
          <Outlet />
        </Suspense>
      </main>
      <BottomTabs className="md:hidden" />
    </div>
  );
}
