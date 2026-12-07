import { validateAccountId } from '../../../../domain/accounts/account-validation';
import { prepareCashCreate, type CashCreateCommand } from '../../../../domain/accounts/cash/create-command';
import type { CashRepository } from '../../application/cash-repository';
import { sameCashFormOrigin, validateCashForm, type CashFormContext, type CashFormError, type CashFormOrigin, type CashFormValue } from './cash-form';

export type CashIdentity = Pick<CashCreateCommand, 'accountId' | 'operationKey' | 'effectiveDate' | 'opening'>;
type Commit = Readonly<{ accountId: string; result: 'created' | 'replayed' }>;
export type CashSaveState = Readonly<{ status: 'idle' | 'preparing' | 'saving' | 'preparation-failed' | 'retry-required' | 'retry-blocked' | 'conflict' }> |
  Readonly<{ status: 'invalid'; error: CashFormError }> |
  Readonly<{ status: 'refreshing' | 'saved' | 'saved-refresh-failed'; commit: Commit }>;
export type CashSaveDependencies = Readonly<{
  readContext(): CashFormContext;
  prepareIdentity(value: CashFormValue): CashIdentity;
  repository: Pick<CashRepository, 'create'>;
  refreshAccounts(accountId: string): Promise<void>;
}>;
type Attempt = Readonly<{ origin: CashFormOrigin; command: CashCreateCommand }>;

/** One controller per editor session. In-memory candidate only: do not discard an unresolved attempt.
 * Production composition, identity/date policy and durable process-death recovery are separate gates.
 */
export function createCashSaveController(deps: CashSaveDependencies) {
  let state: CashSaveState = Object.freeze({ status: 'idle' });
  let busy = false;
  let attempt: Attempt | undefined;
  let commit: Commit | undefined;
  const listeners = new Set<() => void>();
  function publish(next: CashSaveState): void {
    state = Object.freeze(next);
    for (const listener of [...listeners]) {
      // Observer failures cannot change the outcome of a financial write.
      try { listener(); } catch { /* no financial diagnostics from observers */ }
    }
  }
  function isCurrent(origin: CashFormOrigin): boolean {
    try {
      const live = validateCashForm(deps.readContext());
      return live.ok && sameCashFormOrigin(origin, live.value.origin);
    } catch { return false; }
  }
  function prepare(value: CashFormValue): Attempt {
    const identity = deps.prepareIdentity(value);
    const input: CashCreateCommand = { kind: 'cash', name: value.name, currency: value.origin.currency,
      openingAmount: value.origin.openingAmount, effectiveDate: identity.effectiveDate, accountId: identity.accountId,
      operationKey: identity.operationKey, opening: identity.opening };
    const plan = prepareCashCreate(input);
    const opening = plan.opening === null ? null : Object.freeze({ eventId: plan.opening.eventId, entryId: plan.opening.entryId,
      operationKey: plan.opening.operationKey, recordedAt: plan.opening.recordedAt });
    const command = Object.freeze({ kind: 'cash' as const, name: plan.account.name, currency: plan.account.currency,
      openingAmount: value.origin.openingAmount, effectiveDate: plan.effectiveDate, accountId: plan.account.id,
      operationKey: plan.operationKey, opening });
    return Object.freeze({ origin: value.origin, command });
  }
  async function refresh(saved: Commit): Promise<void> {
    publish({ status: 'refreshing', commit: saved });
    try { await deps.refreshAccounts(saved.accountId); }
    catch { publish({ status: 'saved-refresh-failed', commit: saved }); return; }
    publish({ status: 'saved', commit: saved });
  }
  async function send(pending: Attempt, retry: boolean): Promise<void> {
    publish({ status: 'saving' });
    if (!isCurrent(pending.origin)) {
      if (retry) publish({ status: 'retry-blocked' });
      else { attempt = undefined; publish({ status: 'invalid', error: 'stale' }); }
      return;
    }
    let saved: Commit;
    try {
      const result = await deps.repository.create(pending.command);
      if (result.status === 'conflict') { attempt = undefined; publish({ status: 'conflict' }); return; }
      if (result.status !== 'created' && result.status !== 'replayed') throw new Error('Unknown create result');
      const accountId = validateAccountId(result.accountId);
      if (result.status === 'created' && accountId !== pending.command.accountId) throw new Error('Unexpected create identity');
      saved = Object.freeze({ accountId, result: result.status });
    } catch { publish({ status: 'retry-required' }); return; }
    commit = saved;
    attempt = undefined;
    // A committed account must never be submitted again even if refreshing fails.
    await refresh(saved);
  }
  return Object.freeze({
    getSnapshot: () => state,
    subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
    /** False means ignored; true means handled (inspect state, not the boolean, for outcome). */
    async save(rendered: CashFormContext): Promise<boolean> {
      if (busy || !['idle', 'invalid', 'preparation-failed'].includes(state.status)) return false;
      busy = true;
      try {
        const result = validateCashForm(rendered);
        if (!result.ok) { publish({ status: 'invalid', error: result.error }); return true; }
        if (!isCurrent(result.value.origin)) { publish({ status: 'invalid', error: 'stale' }); return true; }
        publish({ status: 'preparing' });
        try { attempt = prepare(result.value); }
        catch { publish({ status: 'preparation-failed' }); return true; }
        await send(attempt, false);
        return true;
      } finally { busy = false; }
    },
    async retrySave(): Promise<boolean> {
      if (busy || !attempt || (state.status !== 'retry-required' && state.status !== 'retry-blocked')) return false;
      busy = true;
      try { await send(attempt, true); return true; } finally { busy = false; }
    },
    async retryRefresh(): Promise<boolean> {
      if (busy || !commit || state.status !== 'saved-refresh-failed') return false;
      busy = true;
      try { await refresh(commit); return true; } finally { busy = false; }
    },
  });
}
