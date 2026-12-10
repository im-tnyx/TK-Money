import { validateAccount } from '../../../domain/accounts/account';
import { BASIC_INVESTMENT_OPENING_MODEL, BASIC_INVESTMENT_OPENING_ATTESTATION, prepareBasicInvestmentOpening,
  confirmBasicInvestmentOpening, type BasicInvestmentOpeningPreview, type BasicInvestmentOpeningCandidate } from '../../../domain/accounts/investment/basic-opening';
import { BASIC_INVESTMENT_CREATE_PAYLOAD_VERSION, captureNewBasicInvestmentCreate, captureBasicInvestmentCreateSnapshot,
  type BasicInvestmentCreateCommand } from '../../../domain/accounts/investment/create-codec';
import { captureInvestmentReadTerms, projectInvestmentReadTerms } from '../../../domain/accounts/investment/read-terms';
import { validateEffectiveDate, validateRecordedAt } from '../../../domain/ledger/financial-date';
import { validateMoney } from '../../../domain/money/money';
import { localCalendarToday } from '../calendar-date-draft';
import type { AccountSetupSession } from '../account-setup-session';
import type { InvestmentDraft } from '../investment-draft';
import { investmentFormContext, validateInvestmentForm, type InvestmentFormContext } from './investment-form';
import { sharedV9FormContext, previewV9Loan, validateV9RuntimeForm, createV9LoanIdentityFactory,
  verifySharedV9Rows, verifySharedV9Result, type SharedV9FormContext, type LoanReview } from './shared-v9-account-runtime';
import { createSyntheticSharedIdentityFactory, createSyntheticWalletIdentityFactory } from './synthetic-shared-identity';
import { createSyntheticOutstandingCardIdentityFactory } from './outstanding-card-form';
import { withVerifiedAccountReadSurface } from './shared-v7-account-runtime';
import { projectLoanReadTerms } from '../../../domain/accounts/loan/read-terms';
import { createVersionedAccountRuntime } from './shared-account-runtime';
import type { SharedV10AccountRepository, SharedV10AccountRow, SharedV10CreateCommand } from './shared-v6-account-repository';

export type SharedV10FormContext = SharedV9FormContext | Readonly<{ kind: 'investment'; context: InvestmentFormContext }>;
export type InvestmentReview = BasicInvestmentOpeningPreview & Readonly<{ origin: string }>;
type InvestmentReviewResult = InvestmentReview | Extract<ReturnType<typeof prepareBasicInvestmentOpening>, { status: 'unavailable' }> | null;
type Review = LoanReview | InvestmentReview;
type RuntimeForm = Readonly<{ form: SharedV10FormContext; review: Review | null }>;
type ConfirmedInvestmentFormValue = Readonly<{ kind: 'investment'; origin: string; terms: InvestmentDraft; candidate: BasicInvestmentOpeningCandidate }>;
type RuntimeValue = NonNullable<ReturnType<typeof validateV9RuntimeForm>> | ConfirmedInvestmentFormValue;

export function sharedV10FormContext(session: AccountSetupSession, currencies: readonly string[], revision: number,
    ready: boolean): SharedV10FormContext {
  return session.group === 'investment'
    ? Object.freeze({ kind: 'investment', context: investmentFormContext(session, currencies, revision, ready) })
    : sharedV9FormContext(session, currencies, revision, ready);
}
function requireV10(condition: unknown): asserts condition {
  if (!condition) throw new Error('Shared V10 result inconsistent');
}
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function captureInput(context: InvestmentFormContext, model: unknown, clock: () => Date) {
  const checked = validateInvestmentForm(context);
  if (!checked || !context.draft) return null;
  return Object.freeze({ origin: checked.origin, input: Object.freeze({
    model, terms: Object.freeze({ ...context.draft }), asOf: validateEffectiveDate(localCalendarToday(clock())),
  }) });
}
function previewInvestment(form: SharedV10FormContext, model: unknown, clock: () => Date): InvestmentReviewResult {
  try {
    if (form.kind !== 'investment') return null;
    const captured = captureInput(form.context, model, clock);
    if (!captured) return null;
    const preview = prepareBasicInvestmentOpening(captured.input);
    return preview.status === 'unavailable' ? preview : Object.freeze({ ...preview, origin: captured.origin });
  } catch { return null; }
}
function validateRuntimeForm(value: RuntimeForm, clock: () => Date): RuntimeValue | null {
  if (value.form.kind !== 'investment') {
    if (value.review && !('statement' in value.review)) return null;
    return validateV9RuntimeForm({ form: value.form, review: value.review }, clock);
  }
  const review = value.review;
  if (!review || 'statement' in review) return null;
  try {
    const captured = captureInput(value.form.context, review.model, clock);
    if (!captured || captured.origin !== review.origin || captured.input.asOf !== review.effectiveDate) return null;
    const candidate = confirmBasicInvestmentOpening(captured.input, {
      attestation: BASIC_INVESTMENT_OPENING_ATTESTATION, confirmationKey: review.confirmationKey,
    });
    if (candidate.status !== 'confirmed-candidate') return null;
    return Object.freeze({ kind: 'investment', origin: JSON.stringify([captured.origin, candidate.confirmationKey]),
      terms: captured.input.terms, candidate });
  } catch { return null; }
}
function createInvestmentIdentityFactory(clock: () => Date) {
  let sequence = 0;
  return (value: ConfirmedInvestmentFormValue): BasicInvestmentCreateCommand => {
    const now = clock(), millis = now.getTime(), effectiveDate = validateEffectiveDate(localCalendarToday(now));
    requireV10(Number.isSafeInteger(millis) && Number.isSafeInteger(sequence + 1) &&
      effectiveDate === value.candidate.effectiveDate);
    const id = 'synthetic-c7:investment:' + millis + ':' + ++sequence;
    const captured = captureNewBasicInvestmentCreate({ ...value.terms, kind: 'investment',
      currency: value.candidate.terms.currency, payloadVersion: BASIC_INVESTMENT_CREATE_PAYLOAD_VERSION,
      accountId: 'account:' + id, model: BASIC_INVESTMENT_OPENING_MODEL, effectiveDate,
      confirmation: { attestation: value.candidate.attestation, confirmationKey: value.candidate.confirmationKey },
      operationKey: 'create:' + id, opening: value.candidate.requiresOpeningEvent ? {
        eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: validateRecordedAt(now.toISOString()),
      } : null });
    requireV10(equal(captured.plan.baseline.openingAmount, value.candidate.openingAmount));
    return captured.command;
  };
}
export function verifySharedV10Rows(rows: readonly SharedV10AccountRow[]): readonly SharedV10AccountRow[] {
  const seen = new Set<string>();
  for (const row of rows) {
    const account = validateAccount(row.account), balance = validateMoney(row.balance);
    requireV10(!seen.has(account.id) && account.currency === balance.currency);
    seen.add(account.id);
    if (account.type === 'investment') {
      requireV10(account.status === 'active' && balance.minorUnits >= 0 &&
        Array.isArray(row.paymentModes) && row.paymentModes.length === 0 && row.bankRevision === undefined &&
        row.cardMetadata === undefined && row.outstandingCardMetadata === undefined && row.cardDebt === undefined &&
        row.cardLimitUsage === undefined && row.loanTerms === undefined);
      projectInvestmentReadTerms(account, balance, row.investmentTerms);
    } else requireV10(row.investmentTerms === undefined);
  }
  verifySharedV9Rows(rows.filter(row => row.account.type !== 'investment'));
  return rows;
}
export function verifySharedV10Result(rows: readonly SharedV10AccountRow[], command: SharedV10CreateCommand, accountId: string): void {
  verifySharedV10Rows(rows);
  requireV10(accountId === command.accountId);
  if (command.kind !== 'investment') {
    verifySharedV9Result(rows.filter(row => row.account.type !== 'investment'), command, accountId);
    return;
  }
  const { plan } = captureBasicInvestmentCreateSnapshot(command);
  const matches = rows.filter(row => row.account.id === accountId);
  requireV10(matches.length === 1 && equal(matches[0].account, plan.account) &&
    equal(matches[0].balance, plan.baseline.openingAmount) &&
    equal(matches[0].investmentTerms, captureInvestmentReadTerms(plan)));
}

/** One existing serialized runtime and one editor lease for all six groups.
 * No default/native owner, automatic confirmation, or live-data activation.
 * Investment evidence is checked before acknowledgement and on coherent
 * list/detail reads. No posting or inferred market valuation. */
export function createSharedV10AccountRuntime(repository: SharedV10AccountRepository, clock: () => Date = () => new Date()) {
  const basic = createSyntheticSharedIdentityFactory(clock), card = createSyntheticOutstandingCardIdentityFactory(clock);
  const wallet = createSyntheticWalletIdentityFactory(clock), loan = createV9LoanIdentityFactory(clock);
  const investment = createInvestmentIdentityFactory(clock);
  const runtime = createVersionedAccountRuntime<SharedV10CreateCommand, SharedV10AccountRow, RuntimeForm, RuntimeValue>({
    inspect: async () => (await repository.inspect()).create,
    stage: repository.stage, commit: repository.commit, cancel: repository.cancel, acknowledge: repository.acknowledge,
    list: async () => verifySharedV10Rows(await repository.list()), manageCash: repository.manageCash,
  }, { validate: value => validateRuntimeForm(value, clock),
    prepare: value => value.kind === 'investment' ? investment(value) : value.kind === 'loan' ? loan(value) :
      value.kind === 'wallet' ? wallet(value) : value.kind === 'credit-card' ? card(value) : basic.prepare(value),
    verify: verifySharedV10Result, requireFreshStage: true }, clock, repository.bankLifecycle, repository.inspect);

  const surface = withVerifiedAccountReadSurface(runtime, {
    async readHistory(id) {
      const history = await repository.readHistory(id);
      if (history?.account.type === 'wallet' || history?.account.type === 'loan' || history?.account.type === 'investment') {
        const amount = history.balance.minorUnits;
        requireV10(history.account.type === 'loan' ? amount <= 0 : amount >= 0);
        requireV10(amount === 0 ? history.movements.length === 0 :
          history.movements.length === 1 && history.movements[0].kind === 'opening' &&
          equal(history.movements[0].money, history.balance));
        if (history.account.type === 'loan') projectLoanReadTerms(history.account, history.balance, history.loanTerms);
        if (history.account.type === 'investment') projectInvestmentReadTerms(history.account, history.balance, history.investmentTerms);
      }
      return history;
    },
  });
  return Object.freeze({ ...surface, version: 10 as const,
    attachEditor(readContext: () => SharedV10FormContext) {
      let pending: Review | null = null, accepted: Review | null = null;
      const attached = runtime.attachEditor(() => ({ form: readContext(), review: accepted }));
      if (!attached) return null;
      const lease = attached; // Preserve the narrowed non-null lease in nested callbacks.
      const canAct = () => {
        const view = runtime.getSnapshot();
        return lease.isCurrent() && view.status === 'ready' && !view.busy && !view.recovery && !view.bankRecovery &&
          view.editor?.id === lease.id && (view.editor.status === 'idle' || view.editor.status === 'invalid');
      };
      const loanPreview = (form: SharedV10FormContext, model: unknown) =>
        form.kind === 'investment' ? null : previewV9Loan(form, model, clock);
      async function confirm(review: Review, affirmed: boolean): Promise<boolean> {
        if (!canAct() || pending === null || pending !== review) return false;
        pending = null;
        if (affirmed !== true) return false;
        try {
          const form = readContext();
          const checked = 'statement' in review ? loanPreview(form, review.statement.model) : previewInvestment(form, review.model, clock);
          if (!equal(checked, review) || !canAct()) return false;
          accepted = review;
          return await lease.save({ form, review });
        } catch { return false; }
        finally { accepted = null; }
      }
      return Object.freeze({
        id: lease.id, isCurrent: lease.isCurrent, retryRefresh: lease.retryRefresh,
        release() { const result = lease.release(); if (result) pending = null; return result; },
        detach() { const result = lease.detach(); if (result) pending = null; return result; },
        async save(rendered: SharedV10FormContext) {
          if (!canAct() || rendered.kind === 'loan' || rendered.kind === 'investment') return false;
          pending = null;
          return lease.save({ form: rendered, review: null });
        },
        reviewLoan(rendered: SharedV10FormContext, model: unknown) {
          if (!canAct()) return null;
          pending = null;
          try {
            const displayed = loanPreview(rendered, model), live = loanPreview(readContext(), model);
            if (!displayed || !equal(displayed, live) || !canAct()) return null;
            if (displayed.status === 'confirmation-required') pending = displayed;
            return displayed;
          } catch { return null; }
        },
        confirmLoan: (review: LoanReview, affirmed: boolean) =>
          pending && pending === review && 'statement' in pending ? confirm(review, affirmed) : Promise.resolve(false),
        reviewInvestment(rendered: SharedV10FormContext, model: unknown): InvestmentReviewResult {
          if (!canAct()) return null;
          pending = null;
          try {
            const displayed = previewInvestment(rendered, model, clock), live = previewInvestment(readContext(), model, clock);
            if (!displayed || !equal(displayed, live) || !canAct()) return null;
            if (displayed.status === 'confirmation-required') pending = displayed;
            return displayed;
          } catch { return null; }
        },
        confirmInvestment: (review: InvestmentReview, affirmed: boolean) =>
          pending && pending === review && !('statement' in pending) ? confirm(review, affirmed) : Promise.resolve(false),
      });
    },
  });
}
