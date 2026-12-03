import { Ellipsis } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { navItems } from './navItems';

const tabClass =
  'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-md text-caption text-muted-foreground no-underline focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none';

/** Phone navigation: four tabs and "More" for the rest. Hidden from tablet width up. */
export function BottomTabs({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreItems = navItems.filter((item) => !item.tab);
  const moreActive = moreItems.some((item) => pathname.startsWith(item.path));

  return (
    <nav
      aria-label={t('nav.label')}
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card px-2 pb-[env(safe-area-inset-bottom)]',
        className,
      )}
    >
      <div className="flex gap-1 py-1">
        {navItems
          .filter((item) => item.tab)
          .map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                cn(tabClass, isActive && 'font-bold text-foreground [&_svg]:text-primary')
              }
            >
              <item.icon aria-hidden="true" className="size-5" />
              {t(`nav.${item.label}`)}
            </NavLink>
          ))}

        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetTrigger
            className={cn(tabClass, moreActive && 'font-bold text-foreground [&_svg]:text-primary')}
          >
            <Ellipsis aria-hidden="true" className="size-5" />
            {t('nav.more')}
          </SheetTrigger>
          <SheetContent
            side="bottom"
            closeLabel={t('nav.close')}
            className="rounded-t-xl px-4 pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
            aria-describedby={undefined}
          >
            <SheetTitle className="px-3 text-title font-bold">{t('nav.more')}</SheetTitle>
            <ul className="flex flex-col gap-1">
              {moreItems.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    onClick={() => setMoreOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-12 items-center gap-3 rounded-md px-3 text-body text-foreground no-underline hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none',
                        isActive && 'bg-accent font-bold',
                      )
                    }
                  >
                    <item.icon aria-hidden="true" className="size-5 text-primary" />
                    {t(`nav.${item.label}`)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}
