import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/app/i18n';
import { useDiscardQuestion, type DiscardGuard } from './discardQuestion';
import { ResponsiveDialog } from './ResponsiveDialog';
import { Button } from './ui/button';

const guard: DiscardGuard = {
  question: 'Discard this import?',
  detail: 'The file and your changes here will be cleared.',
  keep: 'Keep importing',
  discard: 'Discard',
};

function Asker() {
  const { ask } = useDiscardQuestion();
  const [answer, setAnswer] = useState('');
  return (
    <>
      <Button onClick={() => void ask().then((discard) => setAnswer(String(discard)))}>Ask</Button>
      <output>{answer}</output>
    </>
  );
}

function Harness({ guarded }: { guarded: boolean }) {
  const [open, setOpen] = useState(true);
  return (
    <I18nextProvider i18n={i18n}>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        wide="dialog"
        title="Import transactions"
        footer={<Button>Continue</Button>}
        {...(guarded && { guard })}
      >
        <Asker />
      </ResponsiveDialog>
      <p>{open ? 'open' : 'closed'}</p>
    </I18nextProvider>
  );
}

const setUp = (guarded: boolean) => {
  const user = userEvent.setup();
  render(<Harness guarded={guarded} />);
  return user;
};
const overlay = () => document.querySelector<HTMLElement>('[data-slot="dialog-overlay"]');

describe('ResponsiveDialog', () => {
  afterEach(() => vi.restoreAllMocks());

  it('closes with Esc or a click outside when nothing would be lost', async () => {
    const user = setUp(false);
    expect(screen.getByRole('dialog', { name: 'Import transactions' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.getByText('closed')).toBeInTheDocument();
  });

  it('closes on a click outside when unguarded', async () => {
    const user = setUp(false);
    const element = overlay();
    if (!element) throw new Error('no overlay');
    await user.click(element);
    expect(screen.getByText('closed')).toBeInTheDocument();
  });

  it('asks before closing when guarded, with the safe choice focused', async () => {
    const user = setUp(true);
    await user.keyboard('{Escape}');
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('group', { name: 'Discard this import?' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Keep importing' })).toHaveFocus();
    expect(within(dialog).queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Keep importing' }));
    expect(screen.getByText('open')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Continue' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    await user.click(within(dialog).getByRole('button', { name: 'Discard' }));
    expect(screen.getByText('closed')).toBeInTheDocument();
  });

  it('ignores clicks outside when guarded', async () => {
    const user = setUp(true);
    const element = overlay();
    if (!element) throw new Error('no overlay');
    await user.click(element);
    expect(screen.getByText('open')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Discard this import?' })).not.toBeInTheDocument();
  });

  it('lets the content ask the same question, for leaving the page', async () => {
    const user = setUp(true);
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    await user.click(screen.getByRole('button', { name: 'Keep importing' }));
    expect(screen.getByRole('status')).toHaveTextContent('false');
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.getByRole('status')).toHaveTextContent('true');
  });

  it('fills the screen as a sheet on phones', async () => {
    const desktop = window.matchMedia;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...desktop(query),
      matches: false,
    }));
    const user = setUp(true);
    const sheet = screen.getByRole('dialog', { name: 'Import transactions' });
    expect(sheet).toHaveAttribute('data-side', 'bottom');
    await user.keyboard('{Escape}');
    expect(within(sheet).getByRole('group', { name: 'Discard this import?' })).toBeInTheDocument();
  });
});
