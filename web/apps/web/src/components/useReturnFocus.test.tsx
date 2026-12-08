import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { i18n } from '@/app/i18n';
import { ResponsiveDialog } from './ResponsiveDialog';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
} from './ui/alert-dialog';
import { Button } from './ui/button';

/** A list whose rows open a dialog; "Remove" in the dialog takes the opening row away. */
function Harness(props: { alert?: boolean }) {
  const [rows, setRows] = useState(['Rimi', 'Bolt']);
  const [open, setOpen] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const remove = () => {
    setRows((current) => current.filter((row) => row !== open));
    setOpen(null);
  };
  const onOpenChange = (next: boolean) => {
    if (!next) setOpen(null);
  };
  return (
    <I18nextProvider i18n={i18n}>
      <h2 ref={heading} tabIndex={-1}>
        Payees
      </h2>
      <input aria-label="Search" />
      {rows.map((row) => (
        <Button key={row} onClick={() => setOpen(row)}>
          {row}
        </Button>
      ))}
      {props.alert ? (
        <AlertDialog open={open !== null} onOpenChange={onOpenChange}>
          <AlertDialogContent aria-describedby={undefined} focusFallback={() => heading.current}>
            <AlertDialogTitle>Remove {open}?</AlertDialogTitle>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <Button onClick={remove}>Remove</Button>
          </AlertDialogContent>
        </AlertDialog>
      ) : (
        <ResponsiveDialog
          open={open !== null}
          onOpenChange={onOpenChange}
          wide="dialog"
          title={open ?? ''}
          footer={<Button onClick={remove}>Remove</Button>}
          focusFallback={() => heading.current}
        >
          <Button onClick={() => setOpen(null)}>Done</Button>
        </ResponsiveDialog>
      )}
    </I18nextProvider>
  );
}

describe('focus after a dialog closes', () => {
  it.each(['Esc', 'Done', 'Close'])(
    'returns to the button that opened it, closed by %s',
    async (how) => {
      const user = userEvent.setup();
      render(<Harness />);
      await user.click(screen.getByRole('button', { name: 'Bolt' }));
      expect(screen.getByRole('dialog', { name: 'Bolt' })).toBeInTheDocument();
      if (how === 'Esc') await user.keyboard('{Escape}');
      else await user.click(screen.getByRole('button', { name: how }));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Bolt' })).toHaveFocus());
    },
  );

  it('returns to whatever had focus when a shortcut opened it', async () => {
    const user = userEvent.setup();
    function Shortcut() {
      const [open, setOpen] = useState(false);
      return (
        <I18nextProvider i18n={i18n}>
          <input aria-label="Search" onKeyDown={(event) => event.key === 'k' && setOpen(true)} />
          <ResponsiveDialog open={open} onOpenChange={setOpen} wide="dialog" title="Quick add">
            {/* Focused as it mounts, before Radix would move focus in. */}
            <input aria-label="Amount" autoFocus />
          </ResponsiveDialog>
        </I18nextProvider>
      );
    }
    render(<Shortcut />);
    await user.click(screen.getByLabelText('Search'));
    await user.keyboard('k');
    expect(screen.getByLabelText('Amount')).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.getByLabelText('Search')).toHaveFocus());
  });

  it('goes to the fallback when the opener is gone', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Bolt' }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(screen.queryByRole('button', { name: 'Bolt' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Payees' })).toHaveFocus());
  });

  it('does the same for an alert dialog', async () => {
    const user = userEvent.setup();
    render(<Harness alert />);
    await user.click(screen.getByRole('button', { name: 'Rimi' }));
    expect(screen.getByRole('button', { name: 'Keep it' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rimi' })).toHaveFocus());

    await user.click(screen.getByRole('button', { name: 'Rimi' }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Payees' })).toHaveFocus());
  });

  it('leaves focus alone when something outside already took it', async () => {
    const user = userEvent.setup();
    function TakesFocus() {
      const [open, setOpen] = useState(false);
      return (
        <I18nextProvider i18n={i18n}>
          <Button onClick={() => setOpen(true)}>Open</Button>
          <input aria-label="Elsewhere" />
          <ResponsiveDialog
            open={open}
            onOpenChange={setOpen}
            wide="dialog"
            title="Delete"
            footer={
              <Button
                onClick={() => {
                  setOpen(false);
                  // As a list does once it re-renders after the change.
                  setTimeout(() => screen.getByLabelText('Elsewhere').focus());
                }}
              >
                Delete
              </Button>
            }
          >
            <p>Sure?</p>
          </ResponsiveDialog>
        </I18nextProvider>
      );
    }
    render(<TakesFocus />);
    await user.click(screen.getByRole('button', { name: 'Open' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(screen.getByLabelText('Elsewhere')).toHaveFocus();
  });
});
