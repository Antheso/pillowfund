import { Suspense, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { preloadLazyModules, whenIdle } from '@/app/lazyModules';
import { isQuickAddShortcut } from '@/app/shortcuts';
import { QuickAddDialog } from '@/components/quickAdd/QuickAddDialog';
import { QuickAddContext, type QuickAddControls } from '@/components/quickAdd/quickAddContext';
import { BottomTabs } from './BottomTabs';
import { Sidebar } from './Sidebar';

/**
 * The frame around every screen: sidebar on wide screens, bottom tabs on phones. It also owns
 * the quick-add shortcut (⌘K / Ctrl+K), which works on every screen.
 */
export function AppLayout() {
  const { t } = useTranslation();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  // Focuses the screen's own quick-add field, when it has one (Home). A ref, not state:
  // registering it shouldn't re-render the layout, and only the key handler reads it.
  const focusInline = useRef<(() => void) | null>(null);

  const controls: QuickAddControls = {
    registerInline: (focus) => {
      focusInline.current = focus;
      return () => {
        if (focusInline.current === focus) focusInline.current = null;
      };
    },
  };

  // Once the first screen is up, fetch the rest of the app's code in the background.
  useEffect(() => whenIdle(preloadLazyModules), []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isQuickAddShortcut(event)) return;
      // Claim the keys either way: browsers otherwise jump to their own search bar.
      event.preventDefault();
      // Another dialog (or this one) already has the user's attention.
      if (document.querySelector('[role="dialog"]')) return;
      if (focusInline.current) focusInline.current();
      else setQuickAddOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <QuickAddContext value={controls}>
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
      <Suspense fallback={null}>
        <QuickAddDialog open={quickAddOpen} onOpenChange={setQuickAddOpen} />
      </Suspense>
    </QuickAddContext>
  );
}
