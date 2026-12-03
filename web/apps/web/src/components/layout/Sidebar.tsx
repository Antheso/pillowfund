import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { cn } from '@/lib/utils';
import { Logo } from './Logo';
import { navItems } from './navItems';

/** Desktop navigation: every screen, plus where the data lives. Hidden at phone width. */
export function Sidebar({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t('nav.label')}
      className={cn(
        'sticky top-0 h-dvh w-60 shrink-0 flex-col gap-1 border-r border-border px-4 py-7',
        className,
      )}
    >
      <div className="px-3 pb-6">
        <Logo />
      </div>
      {navItems.map((item) => (
        <NavLink
          key={item.path}
          to={item.path}
          end={item.path === '/'}
          className={({ isActive }) =>
            cn(
              'rounded-md px-3 py-2.5 text-body text-muted-foreground no-underline hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none',
              isActive && 'bg-accent font-bold text-foreground',
            )
          }
        >
          {t(`nav.${item.label}`)}
        </NavLink>
      ))}
      <p className="mt-auto px-3 text-small text-muted-foreground">{t('status.savedOnDevice')}</p>
    </nav>
  );
}
