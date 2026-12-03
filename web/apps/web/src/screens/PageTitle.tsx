import { useTranslation } from 'react-i18next';

/** The browser tab title. React 19 moves a <title> rendered anywhere into <head>. */
export function PageTitle({ page }: { page: string }) {
  const { t } = useTranslation();
  return <title>{t('app.pageTitle', { page })}</title>;
}
