import { validateAccountId } from '../../../domain/accounts/account-validation';
import { parseMoney } from '../../../domain/money/parser';
import { validateSharedForm, type SharedFormContext, type SharedFormValue } from './shared-account-form';
import type { SharedAccountRepository, SharedAccountRow, SharedCreateCommand } from './shared-account-repository';
import type { AccountRuntimeRepository, CreateJournalState, SharedV10CreateCommand } from './shared-v6-account-repository';
import { createSyntheticSharedIdentityFactory } from './synthetic-shared-identity';
import type { CashListSnapshot } from '../groups/cash/cash-list-controller';
import type { CashLifecycleCommand } from '../../../domain/accounts/cash/lifecycle-command';

import { captureNewBankLifecycle } from '../../../domain/accounts/bank/lifecycle-codec';
import { planBankLifecycle, type BankLifecycleCommand } from '../../../domain/accounts/bank/lifecycle-command';
import type { BankLifecycleBlockedReason, BankLifecycleJournal, BankLifecycleJournalState, BankMetadataIntent, BankPaymentModeIntent } from './bank-lifecycle-journal';

type BankRecovery = Exclude<BankLifecycleJournalState, { status: 'empty' }> | Readonly<{ status: 'unknown' }>;
type BankManagement = Readonly<{ status: 'idle' | 'pending' }> | Readonly<{ status: 'settled'; outcome: 'updated' | 'unchanged' | 'replayed' | 'uncertain' | BankLifecycleBlockedReason }>;

type Recovery<C extends SharedV10CreateCommand> = Exclude<CreateJournalState<C>, { status: 'empty' }> | Readonly<{ status: 'unknown' }>;
type Saved<C extends SharedV10CreateCommand> = Readonly<{ accountId: string; command: C; pending: boolean }>;
type EditorStatus = 'idle' | 'invalid' | 'preparing' | 'saving' | 'refreshing' | 'saved' | 'saved-refresh-failed' | 'recovery-required';
type EditorState = Readonly<{ id: number; attached: boolean; status: EditorStatus; accountId?: string }>;
type RuntimeSnapshot<C extends SharedV10CreateCommand, R extends SharedAccountRow> = Readonly<{
  status: 'idle' | 'initializing' | 'ready' | 'recovering' | 'error' | 'closed';
  busy: boolean; recovery: Recovery<C> | null; rows: readonly R[] | null;
  revision: number; editor: EditorState | null; management: CashListSnapshot['management'];
  bankRecovery?: BankRecovery | null; bankManagement?: BankManagement;
}>;
export type SharedRuntimeSnapshot = RuntimeSnapshot<SharedCreateCommand, SharedAccountRow>;
type Editor<C extends SharedV10CreateCommand, F> = { id: number; attached: boolean; status: EditorStatus; readContext: () => F; saved?: Saved<C> };
const unknownRecovery = () => Object.freeze({ status: 'unknown' as const });
const editable = (status: EditorStatus) => status === 'idle' || status === 'invalid';

function requireRuntime(condition: unknown): asserts condition {
  if (!condition) throw new Error('Shared account runtime inconsistent');
}
function sameCommand(a: SharedV10CreateCommand, b: SharedV10CreateCommand): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
export function verifyResult(rows: readonly SharedAccountRow[], command: SharedCreateCommand, accountId: string): void {
  const matches = rows.filter(row => row.account.id === accountId);
  requireRuntime(matches.length === 1);
  const row = matches[0];
  const amount = parseMoney(command.currency, command.openingAmount, command.kind === 'bank');
  requireRuntime(row.account.type === command.kind && row.account.status === 'active' &&
    row.account.currency === command.currency && row.account.name === command.name &&
    row.balance.currency === amount.currency && row.balance.minorUnits === amount.minorUnits);
  requireRuntime(JSON.stringify(row.paymentModes) === JSON.stringify(command.kind === 'bank' ? command.paymentModes : []));
}

/** Isolated synthetic V3 application owner. One lease across Cash and Bank;
 * one injected shared journal. No native location, UI or production binding.
 * Route detach never creates a new command or clears a durable recovery slot. */
export function createSharedAccountRuntime(repository: SharedAccountRepository, clock: () => Date = () => new Date(), bankJournal?: BankLifecycleJournal) {
  const identities = createSyntheticSharedIdentityFactory(clock);
  return createVersionedAccountRuntime<SharedCreateCommand, SharedAccountRow, SharedFormContext, SharedFormValue>(repository, {
    validate: validateSharedForm, prepare: identities.prepare, verify: verifyResult,
  }, clock, bankJournal);
}

type Observation<C extends SharedV10CreateCommand> = Readonly<{ create: CreateJournalState<C>; bankLifecycle?: BankLifecycleJournalState }>;
/** Shared editor/recovery state machine, not a second Save controller.
 * V3/V5 keep their original form, commands and result checks. V6 injects
 * Card-aware validation/identity/result checks and coherent two-lane Inspect. */
export function createVersionedAccountRuntime<C extends SharedV10CreateCommand, R extends SharedAccountRow,
    F, V extends Readonly<{ origin: string }>>(repository: AccountRuntimeRepository<C, R>,
    adapter: Readonly<{ validate(context: F): V | null; prepare(value: V): C; verify(rows: readonly R[], command: C, accountId: string): void;
      requireFreshStage?: boolean }>,
    clock: () => Date, bankJournal?: BankLifecycleJournal,
    inspectAll?: () => Promise<Observation<C>>) {
  const identities = createSyntheticSharedIdentityFactory(clock);
  type View = RuntimeSnapshot<C, R>;
  type LeaseRecord = Editor<C, F>;
  let editor: LeaseRecord | null = null;
  let sequence = 0;
  let snapshot: View = Object.freeze({ status: 'idle', busy: false, recovery: null, rows: null, revision: 0, editor: null, management: Object.freeze({ status: 'idle' }),
    ...(bankJournal ? { bankRecovery: null, bankManagement: Object.freeze({ status: 'idle' as const }) } : {}) });
  const listeners = new Set<() => void>();

  function publish(patch: Partial<View> = {}): void {
    const view: EditorState | null = editor ? Object.freeze({ id: editor.id, attached: editor.attached,
      status: editor.status, ...(editor.saved ? { accountId: editor.saved.accountId } : {}) }) : null;
    snapshot = Object.freeze({ ...snapshot, ...patch, editor: view });
    for (const listener of [...listeners]) { try { listener(); } catch { /* observers cannot affect writes */ } }
  }
  function finish(): void {
    if (editor && !editor.attached) editor = null;
    publish({ busy: false });
  }
  function installRows(rows: readonly R[]): void {
    const revision = snapshot.revision + 1;
    requireRuntime(Number.isSafeInteger(revision));
    publish({ rows: Object.freeze([...rows]), revision });
  }
  function uncertain(record?: LeaseRecord): void {
    if (record) record.status = 'recovery-required';
    publish({ status: 'recovering', recovery: unknownRecovery() });
  }
  async function inspectBoth(): Promise<Observation<C>> {
    if (inspectAll) return inspectAll();
    const create = await repository.inspect();
    return { create, ...(bankJournal ? { bankLifecycle: await bankJournal.inspect() } : {}) };
  }
  async function observe(observation: Observation<C>): Promise<void> {
    const state = observation.create;
    if (bankJournal) {
      const pending = observation.bankLifecycle;
      requireRuntime(pending);
      if (pending.status !== 'empty') {
        requireRuntime(state.status === 'empty');
        publish({ status: 'recovering', recovery: null, bankRecovery: pending });
        return;
      }
      publish({ bankRecovery: null });
    }
    if (state.status !== 'empty') {
      publish({ status: 'recovering', recovery: state });
      return;
    }
    installRows(await repository.list());
    publish({ status: 'ready', recovery: null });
  }
  async function inspectAndLoad(): Promise<boolean> {
    if (snapshot.busy || editor || snapshot.status === 'closed' || snapshot.recovery || snapshot.bankRecovery) return false;
    publish({ busy: true, status: snapshot.status === 'ready' ? 'ready' : 'initializing' });
    try { await observe(await inspectBoth()); return true; }
    catch { publish({ status: 'recovering', recovery: unknownRecovery() }); return false; }
    finally { finish(); }
  }

  /** Only a confirmed list read may authorize acknowledgment. Once commit is
   * known, refresh failure can retry reads only; acknowledgment uncertainty
   * requires explicit reconciliation, never another Save. */
  async function refreshSaved(record: LeaseRecord): Promise<void> {
    const saved = record.saved;
    requireRuntime(saved);
    record.status = 'refreshing'; publish();
    let rows: readonly R[];
    try {
      rows = await repository.list();
      adapter.verify(rows, saved.command, saved.accountId);
    } catch {
      record.status = 'saved-refresh-failed';
      publish({ status: 'recovering', recovery: saved.pending ?
        Object.freeze({ status: 'committed', command: saved.command, accountId: saved.accountId }) : unknownRecovery() });
      return;
    }
    try {
      if (saved.pending) await repository.acknowledge(saved.command);
      installRows(rows);
      record.status = 'saved';
      publish({ status: 'ready', recovery: null });
    } catch { uncertain(record); }
  }

  function attachEditor(readContext: () => F) {
    if (snapshot.status !== 'ready' || snapshot.busy || snapshot.recovery || snapshot.bankRecovery || !snapshot.rows || editor) return null;
    if (!Number.isSafeInteger(sequence + 1)) return null;
    const record: LeaseRecord = { id: ++sequence, attached: true, status: 'idle', readContext };
    editor = record;
    publish();
    const owns = () => editor === record && record.attached;
    const current = (origin: string): boolean => {
      if (!owns()) return false;
      try { return adapter.validate(record.readContext())?.origin === origin; } catch { return false; }
    };
    return Object.freeze({
      id: record.id,
      isCurrent: owns,
      release(): boolean {
        if (!owns() || snapshot.busy || (!editable(record.status) && record.status !== 'saved')) return false;
        record.attached = false; editor = null; publish(); return true;
      },
      detach(): boolean {
        if (!owns()) return false;
        record.attached = false;
        if (!snapshot.busy) editor = null;
        publish(); return true;
      },
      async save(rendered: F): Promise<boolean> {
        if (!owns() || snapshot.busy || snapshot.status !== 'ready' || snapshot.recovery || snapshot.bankRecovery || !editable(record.status)) return false;
        const value = adapter.validate(rendered);
        if (!value || !current(value.origin)) { record.status = 'invalid'; publish(); return true; }
        record.status = 'preparing'; publish({ busy: true });
        try {
          let command: C;
          try { command = adapter.prepare(value); }
          catch { record.status = 'invalid'; publish(); return true; }
          // Recheck after observers/clock preparation; no stale or detached write.
          if (!current(value.origin)) { record.status = 'invalid'; publish(); return true; }
          record.status = 'saving'; publish();
          if (!current(value.origin)) { record.status = 'invalid'; publish(); return true; }
          const staged = await repository.stage(command);
          // A newly submitted V10 intent has no durable replay provenance. A
          // repeated synthetic clock/sequence can return an old receipt, or
          // encounter an unexpected committed slot. Neither is a new Save.
          // Fail closed into explicit Inspect; never allocate a substitute ID.
          if (adapter.requireFreshStage) requireRuntime(staged.status === 'prepared');
          if (staged.status === 'replayed') {
            // Fresh synthetic IDs are purpose-scoped. A collision cannot silently
            // substitute some other account; only the exact original ID is accepted.
            requireRuntime((command.kind === 'bank' || command.kind === 'credit-card' || command.kind === 'wallet' || command.kind === 'loan' || command.kind === 'investment') && validateAccountId(staged.accountId) === command.accountId);
            record.saved = Object.freeze({ accountId: staged.accountId, command, pending: false });
          } else {
            requireRuntime(staged.status !== 'empty' && sameCommand(staged.command, command));
            const committed = staged.status === 'committed' ? staged : await repository.commit(command);
            requireRuntime(committed.status === 'committed' && sameCommand(committed.command, command) &&
              validateAccountId(committed.accountId) === command.accountId);
            record.saved = Object.freeze({ accountId: committed.accountId, command, pending: true });
            publish({ recovery: committed });
          }
          await refreshSaved(record);
          return true;
        } catch { uncertain(record); return true; }
        finally { finish(); }
      },
      async retryRefresh(): Promise<boolean> {
        if (!owns() || snapshot.busy || record.status !== 'saved-refresh-failed' || !record.saved) return false;
        publish({ busy: true });
        try { await refreshSaved(record); return true; }
        finally { finish(); }
      },
    });
  }

  /** Displayed recovery is an exact observation. Startup and Inspect only read;
   * Resume/Cancel/Acknowledge are distinct explicit owner actions. */
  async function recover(action: 'inspect' | 'resume' | 'cancel' | 'acknowledge', expected: Recovery<C>): Promise<boolean> {
    if (snapshot.status !== 'recovering' || snapshot.recovery !== expected || snapshot.bankRecovery || snapshot.busy || editor) return false;
    if (action !== 'inspect' && (expected.status === 'unknown' ||
        (action === 'acknowledge' ? expected.status !== 'committed' : expected.status !== 'prepared'))) return false;
    publish({ busy: true });
    try {
      const observation = await inspectBoth();
      const actual = observation.create;
      if (action === 'inspect') { await observe(observation); return true; }
      if (actual.status === 'empty' || expected.status === 'unknown' ||
          actual.status !== expected.status || !sameCommand(actual.command, expected.command) ||
          (actual.status === 'committed' && expected.status === 'committed' && actual.accountId !== expected.accountId)) {
        await observe(observation); return false;
      }
      if (action === 'resume') {
        const committed = await repository.commit(actual.command);
        requireRuntime(committed.status === 'committed' && sameCommand(committed.command, actual.command) &&
          committed.accountId === actual.command.accountId);
        const checked = await inspectBoth();
        requireRuntime(checked.create.status === 'committed' && sameCommand(checked.create.command, committed.command) &&
          checked.create.accountId === committed.accountId);
        await observe(checked);
      } else if (action === 'cancel') {
        await repository.cancel(actual.command);
        await observe(await inspectBoth());
      } else if (actual.status === 'committed') {
        const rows = await repository.list();
        adapter.verify(rows, actual.command, actual.accountId);
        await repository.acknowledge(actual.command);
        await observe(await inspectBoth());
      } else throw new Error('Invalid recovery action');
      return true;
    } catch { uncertain(); return false; }
    finally { finish(); }
  }

  function uncertainBank(): void {
    publish({ status: 'recovering', recovery: null, bankRecovery: Object.freeze({ status: 'unknown' }),
      bankManagement: Object.freeze({ status: 'settled', outcome: 'uncertain' }) });
  }
  function verifyBankResult(rows: readonly SharedAccountRow[], state: Extract<BankLifecycleJournalState, { status: 'committed' }>): void {
    const matches = rows.filter(row => row.account.id === state.command.accountId);
    requireRuntime(matches.length === 1);
    const row = matches[0];
    requireRuntime(JSON.stringify({ account: row.account, balance: row.balance, revision: row.bankRevision, paymentModes: row.paymentModes }) === JSON.stringify(state.snapshot));
  }
  async function recoverBank(action: 'inspect' | 'resume' | 'cancel' | 'acknowledge', expected: BankRecovery): Promise<boolean> {
    if (!bankJournal || snapshot.status !== 'recovering' || snapshot.bankRecovery !== expected || snapshot.busy || editor || snapshot.recovery) return false;
    if (action !== 'inspect' && (expected.status === 'unknown' ||
      (action === 'acknowledge' ? expected.status !== 'committed' : expected.status !== 'prepared'))) return false;
    publish({ busy: true });
    try {
      const observation = await inspectBoth();
      const actual = observation.bankLifecycle;
      requireRuntime(actual);
      if (action === 'inspect') { await observe(observation); return true; }
      if (actual.status === 'empty' || expected.status === 'unknown' || JSON.stringify(actual) !== JSON.stringify(expected)) {
        await observe(observation); return false;
      }
      if (action === 'resume') {
        const committed = await bankJournal.commit(actual.command);
        requireRuntime(committed.status === 'committed' && JSON.stringify(committed.command) === JSON.stringify(actual.command));
      } else if (action === 'cancel') await bankJournal.cancel(actual.command);
      else if (actual.status === 'committed') {
        verifyBankResult(await repository.list(), actual);
        await bankJournal.acknowledge(actual.command);
        publish({ bankManagement: Object.freeze({ status: 'settled', outcome: actual.outcome }) });
      } else return false;
      await observe(await inspectBoth());
      return true;
    } catch { uncertainBank(); return false; }
    finally { finish(); }
  }

  async function manageBank(input: BankLifecycleCommand, displayedRevision: number): Promise<boolean> {
    if (!bankJournal || snapshot.status !== 'ready' || snapshot.busy || snapshot.recovery || snapshot.bankRecovery || editor || displayedRevision !== snapshot.revision) return false;
    let command: BankLifecycleCommand;
    try { command = captureNewBankLifecycle(input).command; } catch { return false; }
    const before = snapshot.rows?.find(row => row.account.id === command.accountId);
    if (!before || before.account.type !== 'bank' || before.account.status !== 'active' || before.bankRevision !== command.expectedRevision) return false;
    publish({ busy: true, bankManagement: Object.freeze({ status: 'pending' }) });
    try {
      const staged = await bankJournal.stage(command);
      // A blocked new intent remains a normal rejection. An acknowledged
      // replay or unexpected committed slot must not settle a fresh V10 action.
      if (adapter.requireFreshStage && staged.status !== 'blocked') requireRuntime(staged.status === 'prepared');
      if (staged.status === 'blocked' || staged.status === 'replayed') {
        await observe(await inspectBoth());
        publish({ bankManagement: Object.freeze({ status: 'settled', outcome: staged.status === 'blocked' ? staged.reason : 'replayed' }) });
        return true;
      }
      requireRuntime(staged.status !== 'empty' && JSON.stringify(staged.command) === JSON.stringify(command));
      publish({ status: 'recovering', bankRecovery: staged });
      const committed = staged.status === 'committed' ? staged : await bankJournal.commit(command);
      requireRuntime(committed.status === 'committed' && JSON.stringify(committed.command) === JSON.stringify(command));
      publish({ bankRecovery: committed });
      const rows = await repository.list();
      verifyBankResult(rows, committed);
      await bankJournal.acknowledge(command);
      await observe(await inspectBoth());
      publish({ bankManagement: Object.freeze({ status: 'settled', outcome: committed.outcome }) });
      return true;
    } catch { uncertainBank(); return true; }
    finally { finish(); }
  }

  return Object.freeze({
    getSnapshot: () => snapshot,
    subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
    initialize: inspectAndLoad, refresh: inspectAndLoad, attachEditor, recover, recoverBank,
    manageBank,
    async manageBankMetadata(intent: BankMetadataIntent, displayedRevision: number): Promise<boolean> {
      if (!bankJournal || snapshot.status !== 'ready' || snapshot.busy || snapshot.recovery || snapshot.bankRecovery || editor || displayedRevision !== snapshot.revision) return false;
      let command: BankLifecycleCommand;
      try {
        if (intent.kind !== 'bank.rename' && intent.kind !== 'bank.archive') return false;
        const before = snapshot.rows?.find(row => row.account.id === intent.accountId);
        if (!before || before.account.type !== 'bank' || before.account.status !== 'active' || before.bankRevision !== intent.expectedRevision) return false;
        if (intent.kind === 'bank.archive' && before.balance.minorUnits !== 0) return false;
        command = identities.prepareBankMetadata(intent);
      } catch { return false; }
      return manageBank(command, displayedRevision);
    },
    async manageBankPaymentMode(intent: BankPaymentModeIntent, displayedRevision: number): Promise<boolean> {
      if (!bankJournal || snapshot.status !== 'ready' || snapshot.busy || snapshot.recovery || snapshot.bankRecovery || editor || displayedRevision !== snapshot.revision) return false;
      let command: BankLifecycleCommand;
      try {
        if (intent.kind !== 'bank.mode.add' && intent.kind !== 'bank.mode.edit' && intent.kind !== 'bank.mode.delete') return false;
        const before = snapshot.rows?.find(row => row.account.id === intent.accountId);
        if (!before || before.account.type !== 'bank' || before.account.status !== 'active' || before.bankRevision !== intent.expectedRevision) return false;
        command = identities.prepareBankPaymentMode(intent);
        const plan = planBankLifecycle({ account: before.account, balance: before.balance, revision: before.bankRevision, paymentModes: before.paymentModes }, command);
        if (plan.status !== 'updated' && plan.status !== 'unchanged') return false;
      } catch { return false; }
      return manageBank(command, displayedRevision);
    },
    async manageCash(command: CashLifecycleCommand, displayedRevision: number): Promise<boolean> {
      if (snapshot.status !== 'ready' || snapshot.busy || snapshot.recovery || snapshot.bankRecovery || editor || displayedRevision !== snapshot.revision) return false;
      const before = snapshot.rows?.find(row => row.account.id === command.accountId)?.account;
      if (!before || before.type !== 'cash' || before.status !== 'active' || before.name !== command.expectedName) return false;
      publish({ busy: true, management: Object.freeze({ status: 'pending' }) });
      let outcome: Extract<CashListSnapshot['management'], { status: 'settled' }>['outcome'] = 'uncertain';
      try {
        outcome = (await repository.manageCash(command)).status;
        publish({ management: Object.freeze({ status: 'settled', outcome, refresh: 'pending' }) });
        await observe(await inspectBoth());
        publish({ management: Object.freeze({ status: 'settled', outcome, refresh: snapshot.status === 'ready' ? 'success' : 'failed' }) });
        return true;
      } catch {
        publish({ management: Object.freeze({ status: 'settled', outcome, refresh: 'failed' }) });
        uncertain(); return true;
      } finally { finish(); }
    },
    /** Close admission only; the exclusive composition owner closes its database. */
    close(): boolean {
      if (snapshot.busy || editor) return false;
      publish({ status: 'closed', rows: null, recovery: null, ...(bankJournal ? { bankRecovery: null } : {}) });
      return true;
    },
  });
}
