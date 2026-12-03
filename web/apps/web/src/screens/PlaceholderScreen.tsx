import { useTranslation } from 'react-i18next';
import type { NavItem } from '@/components/layout/navItems';
import { PageTitle } from './PageTitle';

/** A screen that arrives in a later build step. */
export function PlaceholderScreen({ label }: { label: NavItem['label'] }) {
  const { t } = useTranslation();
  const title = t(`nav.${label}`);
  return (
    <>
      <PageTitle page={title} />
      <h1 className="text-page font-bold">{title}</h1>
      <p className="mt-2 text-body text-muted-foreground">{t('screens.comingSoon')}</p>
    </>
  );
}
