import { locales } from '@pillowfund/core';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { setLocale, useLocale } from '@/app/i18n';
import { setThemePreference, themePreferences, useThemePreference } from '@/app/theme';
import { DevTools } from './DevTools';
import { PageTitle } from './PageTitle';

/** For now: theme and language. The rest of Settings arrives in build step 7. */
export function SettingsScreen() {
  const { t } = useTranslation();
  const theme = useThemePreference();
  const locale = useLocale();
  const title = t('nav.settings');

  return (
    <>
      <PageTitle page={title} />
      <h1 className="text-page font-bold">{title}</h1>
      <div className="mt-6 flex max-w-md flex-col gap-4">
        <ChoiceCard
          heading={t('settings.theme')}
          value={theme}
          onChange={setThemePreference}
          options={themePreferences.map((value) => ({
            value,
            label: t(`settings.themes.${value}`),
          }))}
        />
        <ChoiceCard
          heading={t('settings.language')}
          value={locale}
          onChange={setLocale}
          options={locales.map((value) => ({ value, label: t(`languages.${value}`), lang: value }))}
        />
        {import.meta.env.DEV && <DevTools />}
      </div>
    </>
  );
}

interface Option<T extends string> {
  value: T;
  label: string;
  /** Marks a language name in its own language, for screen readers. */
  lang?: string;
}

/**
 * A titled group of radio buttons. Generic over the value type, so `onChange` receives a
 * `ThemePreference` or a `Locale`, not a bare string.
 */
function ChoiceCard<T extends string>(props: {
  heading: string;
  value: T;
  onChange: (value: T) => void;
  options: Option<T>[];
}) {
  const id = useId();
  // Radix reports the chosen value as a plain string. Looking it up among our own options
  // turns it back into a T without a cast.
  const select = (value: string) => {
    const option = props.options.find((candidate) => candidate.value === value);
    if (option) props.onChange(option.value);
  };
  return (
    <section className="rounded-lg border border-border bg-card p-6">
      <h2 id={`${id}-heading`} className="text-title font-bold">
        {props.heading}
      </h2>
      <RadioGroup
        aria-labelledby={`${id}-heading`}
        value={props.value}
        onValueChange={select}
        className="mt-4 gap-3"
      >
        {props.options.map((option) => (
          <div key={option.value} className="flex items-center gap-3">
            <RadioGroupItem id={`${id}-${option.value}`} value={option.value} />
            <label htmlFor={`${id}-${option.value}`} lang={option.lang} className="text-body">
              {option.label}
            </label>
          </div>
        ))}
      </RadioGroup>
    </section>
  );
}
