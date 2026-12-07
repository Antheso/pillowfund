import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { i18n } from '@/app/i18n';
import { MoneyField } from './MoneyField';

const inI18n = (children: ReactNode) => <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;

describe('MoneyField', () => {
  it('shows the placeholder with the language decimal separator', async () => {
    const field = <MoneyField label="Amount" value="" onChange={() => undefined} />;
    const { rerender } = render(inI18n(field));
    expect(screen.getByRole('textbox', { name: 'Amount' })).toHaveAttribute('placeholder', '0.00');

    await i18n.changeLanguage('uk');
    rerender(inI18n(field));
    expect(screen.getByRole('textbox', { name: 'Amount' })).toHaveAttribute('placeholder', '0,00');
  });

  it('describes the amount with its error through the shared field', () => {
    render(
      inI18n(
        <MoneyField
          label="Amount"
          value="coffee"
          error="Not an amount"
          onChange={() => undefined}
        />,
      ),
    );
    const input = screen.getByRole('textbox', { name: 'Amount' });
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription('Not an amount');
    expect(input).toHaveAttribute('inputmode', 'decimal');
  });
});
