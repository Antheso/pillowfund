import { setUpVault, toIsoDate } from '@pillowfund/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/i18n';
import { Card } from '@/components/Card';
import { Button } from '@/components/ui/button';
import { useStorage } from '@/data/storageContext';
import { loadSampleData } from '@/sample/sampleData';

/**
 * Development-only tools in Settings. Rendered behind `import.meta.env.DEV`, which Vite
 * replaces with `false` in production builds, so this code isn't shipped at all.
 */
export function DevTools() {
  const { t } = useTranslation();
  const storage = useStorage();
  const queryClient = useQueryClient();
  const locale = useLocale();
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
      await queryClient.invalidateQueries();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="text-title font-bold">{t('dev.title')}</h2>
      <p className="mt-1 text-small text-muted-foreground">{t('dev.note')}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => run(() => loadSampleData(storage, toIsoDate(new Date())))}
        >
          {t('dev.loadSample')}
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await storage.clear();
              await setUpVault(storage, { locale, preferredLanguages: navigator.languages });
            })
          }
        >
          {t('dev.clear')}
        </Button>
      </div>
    </Card>
  );
}
