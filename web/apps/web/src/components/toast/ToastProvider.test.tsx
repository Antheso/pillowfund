import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { i18n } from '@/app/i18n';
import { useToast, type ToastInput } from './toastContext';
import { ToastProvider } from './ToastProvider';

function Harness({ toasts }: { toasts: ToastInput[] }) {
  const toast = useToast();
  return (
    <>
      {toasts.map((input) => (
        <button key={input.message} type="button" onClick={() => toast(input)}>
          {`Show ${input.message}`}
        </button>
      ))}
    </>
  );
}

const setUp = (toasts: ToastInput[]) => {
  const user = userEvent.setup();
  render(
    <I18nextProvider i18n={i18n}>
      <ToastProvider>
        <Harness toasts={toasts} />
      </ToastProvider>
    </I18nextProvider>,
  );
  return user;
};

describe('ToastProvider', () => {
  it('shows a message', async () => {
    const user = setUp([{ message: 'Transaction deleted' }]);
    await user.click(screen.getByRole('button', { name: 'Show Transaction deleted' }));
    expect(await screen.findByText('Transaction deleted')).toBeInTheDocument();
  });

  it('runs the action once and closes', async () => {
    const run = vi.fn();
    const user = setUp([{ message: 'Transaction deleted', action: { label: 'Undo', run } }]);
    await user.click(screen.getByRole('button', { name: 'Show Transaction deleted' }));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(run).toHaveBeenCalledOnce();
    expect(screen.queryByText('Transaction deleted')).not.toBeInTheDocument();
  });

  it('replaces the current toast with a new one', async () => {
    const user = setUp([{ message: 'First' }, { message: 'Second' }]);
    await user.click(screen.getByRole('button', { name: 'Show First' }));
    await user.click(screen.getByRole('button', { name: 'Show Second' }));
    expect(await screen.findByText('Second')).toBeInTheDocument();
    expect(screen.queryByText('First')).not.toBeInTheDocument();
  });

  it('announces a toast with a short prefix, and labels the area with its shortcut', async () => {
    const user = setUp([{ message: 'Transaction deleted' }]);
    expect(screen.getByRole('region', { name: 'Notifications (F8)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show Transaction deleted' }));
    // Radix fills the announcement in on the next frame.
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/^Notification\s*Transaction deleted$/),
    );
  });

  it('announces and labels in the app language', async () => {
    await i18n.changeLanguage('uk');
    const user = setUp([{ message: 'Операцію видалено' }]);
    expect(screen.getByRole('region', { name: 'Сповіщення (F8)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show Операцію видалено' }));
    // Radix fills the announcement in on the next frame.
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/^Сповіщення\s*Операцію видалено$/),
    );
  });
});
