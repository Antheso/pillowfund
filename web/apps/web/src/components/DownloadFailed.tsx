import { Component, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DownloadFailedError } from '@/app/lazyModules';
import { Button } from '@/components/ui/button';
import { PageTitle } from '@/screens/PageTitle';

/**
 * Reloads the page: after a deploy only a fresh page knows the new file names. Offline, a
 * reload would swap the app for the browser's offline page, so then nothing happens and the
 * message stays. One reload per click, never on its own, so a load that keeps failing can't
 * loop.
 */
function tryAgain() {
  if (navigator.onLine) window.location.reload();
}

/** What a screen or dialog says when its code didn't download, with a way to try again. */
export function DownloadFailedText() {
  const { t } = useTranslation();
  return (
    <>
      <p className="max-w-prose text-body text-muted-foreground">
        {t('errors.downloadFailed.text')}
      </p>
      <Button className="mt-5" onClick={tryAgain}>
        {t('errors.downloadFailed.retry')}
      </Button>
    </>
  );
}

/** A lazy screen whose code didn't download, in the screen's place inside the app's layout. */
export function ScreenDownloadFailed() {
  const { t } = useTranslation();
  const title = t('errors.downloadFailed.title');
  return (
    <>
      <PageTitle page={title} />
      <h1 className="mb-2 text-page font-bold">{title}</h1>
      <DownloadFailedText />
    </>
  );
}

/**
 * Shows `fallback` in place of `children` when their code fails to download (a `lazy()`
 * component rejecting with `DownloadFailedError`). Other errors pass through untouched.
 */
export class DownloadBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { error: unknown }
> {
  override state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  override render() {
    const { error } = this.state;
    if (error instanceof DownloadFailedError) return this.props.fallback;
    if (error) throw error;
    return this.props.children;
  }
}
