import { validateAccount } from '../../../domain/accounts/account';
import { BASIC_LOAN_CALCULATION_MODEL } from '../../../domain/accounts/loan/basic-amortization';
import { BASIC_LOAN_OPENING_ATTESTATION, prepareBasicLoanOpening, confirmBasicLoanOpening,
  type BasicLoanOpeningPreview, type BasicLoanOpeningCandidate } from '../../../domain/accounts/loan/basic-opening';
import { BASIC_LOAN_CREATE_PAYLOAD_VERSION, captureNewBasicLoanCreate, captureBasicLoanCreateSnapshot,
  type BasicLoanCreateCommand } from '../../../domain/accounts/loan/create-codec';
import { captureLoanReadTerms, projectLoanReadTerms } from '../../../domain/accounts/loan/read-terms';
import { validateEffectiveDate, validateRecordedAt } from '../../../domain/ledger/financial-date';
import { validateMoney } from '../../../domain/money/money';
import { localCalendarToday } from '../calendar-date-draft';
import type { AccountSetupSession } from '../account-setup-session';
import type { LoanDraft } from '../loan-draft';
import { loanFormContext, validateLoanForm, type LoanFormContext } from './loan-form';
import { sharedV8FormContext, validateSharedV8Form, verifySharedV8Rows, verifySharedV8Result,
  type SharedV8FormContext, type SharedV8FormValue } from './shared-v8-account-runtime';
import { withVerifiedAccountReadSurface } from './shared-v7-account-runtime';
import { createSyntheticSharedIdentityFactory, createSyntheticWalletIdentityFactory } from './synthetic-shared-identity';
import { createSyntheticOutstandingCardIdentityFactory } from './outstanding-card-form';
import { createVersionedAccountRuntime } from './shared-account-runtime';
import type { SharedV9AccountRepository, SharedV9AccountRow, SharedV9CreateCommand } from './shared-v6-account-repository';

export type SharedV9FormContext = SharedV8FormContext | Readonly<{ kind: 'loan'; context: LoanFormContext }>;
type LoanReview = BasicLoanOpeningPreview & Readonly<{ origin: string }>;
type ReviewResult = LoanReview | Extract<ReturnType<typeof prepareBasicLoanOpening>, { status: 'unavailable' }> | null;
type RawLoanTerms = Omit<LoanDraft, 'moreDetailsOpen'>;
type ConfirmedLoanFormValue = Readonly<{ kind: 'loan'; origin: string; terms: RawLoanTerms; candidate: BasicLoanOpeningCandidate }>;
type RuntimeForm = Readonly<{ form: SharedV9FormContext; review: LoanReview | null }>;
type RuntimeValue = SharedV8FormValue | ConfirmedLoanFormValue;

export function sharedV9FormContext(session: AccountSetupSession, currencies: readonly string[], revision: number,
    ready: boolean): SharedV9FormContext {
  return session.group === 'loan'
    ? Object.freeze({ kind: 'loan', context: loanFormContext(session, currencies, revision, ready) })
    : sharedV8FormContext(session, currencies, revision, ready);
}

function requireV9(condition: unknown): asserts condition {
  if (!condition) throw new Error('Shared V9 result inconsistent');
}
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function captureInput(context: LoanFormContext, model: unknown, clock: () => Date) {
  const checked = validateLoanForm(context);
  if (!checked || !context.draft) return null;
  const { moreDetailsOpen: _details, ...fields } = context.draft;
  const terms = Object.freeze(fields);
  return Object.freeze({ origin: checked.origin, input: Object.freeze({
    model, terms, asOf: validateEffectiveDate(localCalendarToday(clock())),
  }) });
}

/** Explicitly selected model only. This calculates a preview, not a paid
 * history, authorization, or a saved account. */
function previewLoan(form: SharedV9FormContext, model: unknown, clock: () => Date): ReviewResult {
  try {
    if (form.kind !== 'loan') return null;
    const captured = captureInput(form.context, model, clock);
    if (!captured) return null;
    const preview = prepareBasicLoanOpening(captured.input);
    return preview.status === 'unavailable' ? preview : Object.freeze({ ...preview, origin: captured.origin });
  } catch { return null; }
}

function validateRuntimeForm(value: RuntimeForm, clock: () => Date): RuntimeValue | null {
  if (value.form.kind !== 'loan') return value.review === null ? validateSharedV8Form(value.form) : null;
  const review = value.review;
  if (!review) return null;
  try {
    const captured = captureInput(value.form.context, review.statement.model, clock);
    if (!captured || captured.origin !== review.origin || captured.input.asOf !== review.statement.asOf) return null;
    const candidate = confirmBasicLoanOpening(captured.input, {
      attestation: BASIC_LOAN_OPENING_ATTESTATION, confirmationKey: review.confirmationKey,
    });
    if (candidate.status !== 'confirmed-candidate') return null;
    return Object.freeze({ kind: 'loan', origin: JSON.stringify([captured.origin, candidate.confirmationKey]),
      terms: captured.input.terms, candidate });
  } catch { return null; }
}

/** Synthetic-only purpose-scoped identity, allocated after explicit lease
 * confirmation. Exact retained commands, not new identities, drive recovery.
 * Production identity admission is still a separate activation gate. */
function createLoanIdentityFactory(clock: () => Date) {
  let sequence = 0;
  return (value: ConfirmedLoanFormValue): BasicLoanCreateCommand => {
    const now = clock(), millis = now.getTime(), effectiveDate = validateEffectiveDate(localCalendarToday(now));
    requireV9(Number.isSafeInteger(millis) && Number.isSafeInteger(sequence + 1) &&
      effectiveDate === value.candidate.effectiveDate);
    const id = 'synthetic-c6:loan:' + millis + ':' + ++sequence;
    const captured = captureNewBasicLoanCreate({ ...value.terms, kind: 'loan',
      currency: value.candidate.terms.currency, payloadVersion: BASIC_LOAN_CREATE_PAYLOAD_VERSION,
      accountId: 'account:' + id, model: BASIC_LOAN_CALCULATION_MODEL, effectiveDate,
      confirmation: { attestation: value.candidate.attestation, confirmationKey: value.candidate.confirmationKey },
      operationKey: 'create:' + id, opening: value.candidate.requiresOpeningEvent ? {
        eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id,
        recordedAt: validateRecordedAt(now.toISOString()),
      } : null });
    requireV9(equal(captured.plan.baseline.openingAmount, value.candidate.openingAmount));
    return captured.command;
  };
}

export function verifySharedV9Rows(rows: readonly SharedV9AccountRow[]): readonly SharedV9AccountRow[] {
  const seen = new Set<string>();
  for (const row of rows) {
    const account = validateAccount(row.account), balance = validateMoney(row.balance);
    requireV9(!seen.has(account.id) && account.currency === balance.currency);
    seen.add(account.id);
    if (account.type === 'loan') {
      requireV9(account.status === 'active' && balance.minorUnits <= 0 &&
        Array.isArray(row.paymentModes) && row.paymentModes.length === 0 && row.bankRevision === undefined &&
        row.cardMetadata === undefined && row.outstandingCardMetadata === undefined &&
        row.cardDebt === undefined && row.cardLimitUsage === undefined);
      projectLoanReadTerms(account, balance, row.loanTerms);
    } else requireV9(row.loanTerms === undefined);
  }
  verifySharedV8Rows(rows.filter(row => row.account.type !== 'loan'));
  return rows;
}

export function verifySharedV9Result(rows: readonly SharedV9AccountRow[], command: SharedV9CreateCommand, accountId: string): void {
  verifySharedV9Rows(rows);
  requireV9(accountId === command.accountId);
  if (command.kind !== 'loan') {
    verifySharedV8Result(rows.filter(row => row.account.type !== 'loan'), command, accountId);
    return;
  }
  const { plan } = captureBasicLoanCreateSnapshot(command);
  const matches = rows.filter(row => row.account.id === accountId);
  requireV9(matches.length === 1 && equal(matches[0].account, plan.account) &&
    equal(matches[0].balance, plan.baseline.openingAmount) &&
    equal(matches[0].loanTerms, captureLoanReadTerms(plan)));
}

/** One existing runtime/lease for all five account groups. Loan requires
 * a review issued by this attached lease and an explicit affirmative
 * controller action; the normal save path cannot admit Loan. The review
 * object is an in-process binding, not proof of truth or authentication.
 * Future UI must explain the full Basic attestation before calling confirm.
 * No native composition, actual Save UI or unsupported debt fallback. */
export function createSharedV9AccountRuntime(repository: SharedV9AccountRepository, clock: () => Date = () => new Date()) {
  const basic = createSyntheticSharedIdentityFactory(clock);
  const card = createSyntheticOutstandingCardIdentityFactory(clock);
  const wallet = createSyntheticWalletIdentityFactory(clock);
  const loan = createLoanIdentityFactory(clock);
  const runtime = createVersionedAccountRuntime<SharedV9CreateCommand, SharedV9AccountRow, RuntimeForm, RuntimeValue>({
    inspect: async () => (await repository.inspect()).create,
    stage: repository.stage, commit: repository.commit, cancel: repository.cancel, acknowledge: repository.acknowledge,
    list: async () => verifySharedV9Rows(await repository.list()), manageCash: repository.manageCash,
  }, { validate: value => validateRuntimeForm(value, clock),
    prepare: value => value.kind === 'loan' ? loan(value) : value.kind === 'wallet' ? wallet(value) :
      value.kind === 'credit-card' ? card(value) : basic.prepare(value),
    verify: verifySharedV9Result }, clock, repository.bankLifecycle, repository.inspect);

  const surface = withVerifiedAccountReadSurface(runtime, {
    async readHistory(id) {
      const history = await repository.readHistory(id);
      if (history?.account.type === 'wallet' || history?.account.type === 'loan') {
        const amount = history.balance.minorUnits;
        requireV9(history.account.type === 'loan' ? amount <= 0 : amount >= 0);
        requireV9(amount === 0 ? history.movements.length === 0 :
          history.movements.length === 1 && history.movements[0].kind === 'opening' &&
          equal(history.movements[0].money, history.balance));
        if (history.account.type === 'loan') projectLoanReadTerms(history.account, history.balance, history.loanTerms);
      }
      return history;
    },
  });

  return Object.freeze({ ...surface,
    attachEditor(readContext: () => SharedV9FormContext) {
      let pending: LoanReview | null = null, accepted: LoanReview | null = null;
      const lease = runtime.attachEditor(() => ({ form: readContext(), review: accepted }));
      if (!lease) return null;
      const canAct = () => {
        const view = runtime.getSnapshot();
        return lease.isCurrent() && view.status === 'ready' && !view.busy &&
          !view.recovery && !view.bankRecovery && view.editor?.id === lease.id &&
          (view.editor.status === 'idle' || view.editor.status === 'invalid');
      };
      return Object.freeze({
        id: lease.id, isCurrent: lease.isCurrent, retryRefresh: lease.retryRefresh,
        release() { const result = lease.release(); if (result) pending = null; return result; },
        detach() { const result = lease.detach(); if (result) pending = null; return result; },
        async save(rendered: SharedV9FormContext) {
          if (!canAct() || rendered.kind === 'loan') return false;
          pending = null;
          return lease.save({ form: rendered, review: null });
        },
        reviewLoan(rendered: SharedV9FormContext, model: unknown): ReviewResult {
          if (!canAct()) return null;
          pending = null;
          try {
            const displayed = previewLoan(rendered, model, clock);
            const live = previewLoan(readContext(), model, clock);
            if (!displayed || !equal(displayed, live) || !canAct()) return null;
            if (displayed.status === 'confirmation-required') pending = displayed;
            return displayed;
          } catch { return null; }
        },
        async confirmLoan(review: LoanReview, affirmed: boolean): Promise<boolean> {
          if (!canAct() || pending === null || pending !== review) return false;
          pending = null; // single-use, including decline
          if (affirmed !== true) return false;
          try {
            const form = readContext();
            const checked = previewLoan(form, review.statement.model, clock);
            if (!equal(checked, review) || !canAct()) return false;
            accepted = review;
            return await lease.save({ form, review });
          } catch { return false; }
          finally { accepted = null; }
        },
      });
    },
  });
}

// Shared isolated runtime adapters. V10 reuses the same Loan admission,
// date binding and identity factory rather than introducing a second policy.
export { previewLoan as previewV9Loan, validateRuntimeForm as validateV9RuntimeForm,
  createLoanIdentityFactory as createV9LoanIdentityFactory };
export type { LoanReview };
