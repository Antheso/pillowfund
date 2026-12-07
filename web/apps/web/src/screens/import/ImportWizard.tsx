import {
  fileBalance,
  payeeRulesFrom,
  pickAccount,
  startingPointOffer,
  type BalancePoint,
  type NamedDraft,
} from '@pillowfund/core';
import { useEffect, useEffectEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router';
import { useDiscardQuestion } from '@/components/discardQuestion';
import { lastQuickAddAccount } from '@/components/quickAdd/lastAccount';
import { ResponsiveDialog } from '@/components/ResponsiveDialog';
import type { FocusFallback } from '@/components/useReturnFocus';
import { useToast } from '@/components/toast/toastContext';
import { Button } from '@/components/ui/button';
import { useOpeningKey } from '@/components/useOpeningKey';
import { useCollection, useRecordWriter, useSettings } from '@/data/queries';
import { draftImportRows } from './importClient';
import { importedTransactions } from './importRecords';
import { MapStep } from './MapStep';
import { ReviewStep } from './ReviewStep';
import { StepIndicator } from './StepIndicator';
import { UploadStep } from './UploadStep';
import {
  currencyProblem,
  hasWork,
  pendingOf,
  rowsOf,
  type FileRead,
  type LoadedFile,
  type Mapping,
  type WizardState,
} from './wizardState';

interface WizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The account to import into first; else the one quick add used last. */
  accountId?: string | undefined;
  /** Where focus goes on close if what opened it is gone. */
  focusFallback?: FocusFallback | undefined;
}

/** CSV import: Upload, Map columns (for formats it doesn't know yet), Review. */
export function ImportWizard(props: WizardProps) {
  const opening = useOpeningKey(props.open);
  return <Wizard key={opening} {...props} />;
}

export interface ReadFile {
  accountId: string;
  file: LoadedFile;
  read: FileRead;
  group: string | null;
  mapping: Mapping | null;
}

function Wizard({ open, onOpenChange, accountId, focusFallback }: WizardProps) {
  const { t } = useTranslation();
  const settings = useSettings();
  const accounts = useCollection('accounts').filter((account) => !account.archived);
  const transactions = useCollection('transactions');
  const categories = useCollection('categories');
  const payeeRules = useCollection('payeeRules');
  const writer = useRecordWriter();
  const toast = useToast();
  const formId = useId();
  const [state, setState] = useState<WizardState>(() => ({
    step: 'upload',
    accountId:
      accountId ??
      pickAccount({
        accounts,
        transactions,
        mainCurrency: settings.mainCurrency,
        preferredId: lastQuickAddAccount(),
      })?.id ??
      '',
    file: null,
    problem: null,
  }));
  const [busy, setBusy] = useState(false);
  // The wizard stays mounted while closed, holding the last state until it opens again.
  const working = open && hasWork(state);
  const account = accounts.find((candidate) => candidate.id === state.accountId);

  useEffect(() => {
    if (!working) return;
    // Reload and closing the tab: the browser asks with its own words.
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [working]);

  /** Runs a step's work with Continue disabled; a worker failure starts over at Upload. */
  const work = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch {
      setState((current) => ({
        step: 'upload',
        accountId: current.accountId,
        file: null,
        problem: 'failed',
      }));
    } finally {
      setBusy(false);
    }
  };

  /** A read file goes to Review, or back to Upload when its currency doesn't fit the account. */
  const review = async (next: ReadFile) => {
    const target = accounts.find((candidate) => candidate.id === next.accountId);
    if (!target) return;
    const rows = rowsOf(next.read, next.group);
    if (currencyProblem(rows, target.currency)) {
      setState({ step: 'upload', ...next });
      return;
    }
    const drafts = await draftImportRows(
      {
        formatId: next.read.formatId,
        rows,
        accountCurrency: target.currency,
        existing: transactions.filter((transaction) => transaction.accountId === target.id),
      },
      { rules: payeeRules, categories, history: transactions },
      { accountId: target.id, accounts },
    );
    const startingPoint = startingPointOffer(
      target,
      fileBalance(
        { rows, stated: next.read.balances, pending: pendingOf(next.read, next.group) },
        target.currency,
      ),
    );
    setState({ step: 'review', ...next, drafts, startingPoint, useStartingPoint: false });
  };

  const save = (drafts: readonly NamedDraft[], startingPoint: BalancePoint | null) =>
    work(async () => {
      const rules = await payeeRulesFrom(drafts, payeeRules);
      const restarted = account &&
        startingPoint && {
          ...account,
          openingBalance: startingPoint.balance,
          openingDate: startingPoint.date,
        };
      const undo = await writer.write({
        save: {
          transactions: importedTransactions(drafts, state.accountId, transactions),
          payeeRules: rules,
          ...(restarted && { accounts: [restarted] }),
        },
      });
      onOpenChange(false);
      toast({
        message: t('toast.imported', { count: drafts.filter((draft) => draft.include).length }),
        action: {
          label: t('toast.undo'),
          // Renames stay remembered: they're preferences, not data. The other sides of linked
          // transfers, and the account's starting point, go back to how they were.
          run: () =>
            writer.write({
              save: { ...undo.save, payeeRules: [] },
              remove: { ...undo.remove, payeeRules: [] },
            }),
        },
      });
    });

  const close = () => onOpenChange(false);
  const continueButton = (label: string, disabled: boolean) => (
    <Button type="submit" form={formId} disabled={busy || disabled}>
      {label}
    </Button>
  );

  let body;
  let footer;
  switch (state.step) {
    case 'upload':
      body = (
        <UploadStep
          formId={formId}
          state={state}
          accounts={accounts}
          busy={busy}
          onChange={setState}
          work={work}
          onReview={review}
        />
      );
      footer = (
        <>
          <CancelButton onClose={close} />
          {continueButton(
            t('import.continue'),
            state.file === null ||
              account === undefined ||
              (state.read !== null &&
                currencyProblem(rowsOf(state.read, state.group), account.currency) !== null),
          )}
        </>
      );
      break;
    case 'map':
      body = account && (
        <MapStep
          formId={formId}
          state={state}
          account={account}
          onChange={setState}
          work={work}
          onReview={review}
        />
      );
      footer = (
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setState({
                step: 'upload',
                accountId: state.accountId,
                file: state.file,
                read: null,
                group: null,
                mapping: state.mapping,
              })
            }
          >
            {t('import.back')}
          </Button>
          {continueButton(t('import.continue'), false)}
        </>
      );
      break;
    case 'review': {
      const count = state.drafts.filter((draft) => draft.include).length;
      body = account && (
        <ReviewStep
          formId={formId}
          state={state}
          account={account}
          onChange={(drafts) => setState({ ...state, drafts })}
          onUseStartingPoint={(useStartingPoint) => setState({ ...state, useStartingPoint })}
          onImport={() =>
            void save(state.drafts, state.useStartingPoint ? state.startingPoint : null)
          }
        />
      );
      footer = (
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setState(
                state.mapping
                  ? {
                      step: 'map',
                      accountId: state.accountId,
                      file: state.file,
                      mapping: state.mapping,
                    }
                  : {
                      step: 'upload',
                      accountId: state.accountId,
                      file: state.file,
                      read: state.read,
                      group: state.group,
                      mapping: null,
                    },
              )
            }
          >
            {t('import.back')}
          </Button>
          {continueButton(t('import.review.import', { count }), count === 0)}
        </>
      );
      break;
    }
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      focusFallback={focusFallback}
      wide="dialog"
      className="sm:max-w-3xl"
      title={t('import.title')}
      guard={
        working
          ? {
              question: t('import.discard.question'),
              detail: t('import.discard.detail'),
              keep: t('import.discard.keep'),
              discard: t('import.discard.confirm'),
            }
          : undefined
      }
      footer={<div className="flex flex-wrap items-center justify-between gap-3">{footer}</div>}
    >
      <LeaveGuard when={working} />
      <div className="flex flex-col gap-6">
        <StepIndicator
          step={state.step}
          mapSkipped={state.step === 'review' && state.mapping === null}
        />
        {body}
      </div>
    </ResponsiveDialog>
  );
}

/** Cancel asks first, like × and Esc, once there's something to lose. */
function CancelButton({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { ask } = useDiscardQuestion();
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() =>
        void ask().then((discard) => {
          if (discard) onClose();
        })
      }
    >
      {t('import.cancel')}
    </Button>
  );
}

/**
 * Holds in-app navigation (the browser's Back, mostly, since the dialog covers the app) with
 * the same question as closing.
 */
function LeaveGuard({ when }: { when: boolean }) {
  const blocker = useBlocker(when);
  const { ask } = useDiscardQuestion();
  const onBlocked = useEffectEvent(() => {
    void ask().then((discard) => (discard ? blocker.proceed?.() : blocker.reset?.()));
  });
  useEffect(() => {
    if (blocker.state === 'blocked') onBlocked();
  }, [blocker.state]);
  return null;
}
