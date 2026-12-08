import { validateAccountId } from '../../../domain/accounts/account-validation';
import { parseMoney } from '../../../domain/money/parser';
import { validateSharedForm, type SharedFormContext } from './shared-account-form';
import type { SharedAccountRepository, SharedAccountRow, SharedCreateCommand, SharedJournalState } from './shared-account-repository';
import { createSyntheticSharedIdentityFactory } from './synthetic-shared-identity';
import type { CashListSnapshot } from '../groups/cash/cash-list-controller';
import type { CashLifecycleCommand } from '../../../domain/accounts/cash/lifecycle-command';

type Recovery = Exclude<SharedJournalState, { status: 'empty' }> | Readonly<{ status: 'unknown' }>;
type Saved = Readonly<{ accountId: string; command: SharedCreateCommand; pending: boolean }>;
type EditorStatus = 'idle' | 'invalid' | 'preparing' | 'saving' | 'refreshing' | 'saved' | 'saved-refresh-failed' | 'recovery-required';
type EditorState = Readonly<{ id: number; attached: boolean; status: EditorStatus; accountId?: string }>;
export type SharedRuntimeSnapshot = Readonly<{
  status: 'idle' | 'initializing' | 'ready' | 'recovering' | 'error' | 'closed';
  busy: boolean; recovery: Recovery | null; rows: readonly SharedAccountRow[] | null;
  revision: number; editor: EditorState | null; management: CashListSnapshot['management'];
}>;
type Editor = { id: number; attached: boolean; status: EditorStatus; readContext: () => SharedFormContext; saved?: Saved };
const unknownRecovery = (): Recovery => Object.freeze({ status: 'unknown' });
const editable = (status: EditorStatus) => status === 'idle' || status === 'invalid';

function requireRuntime(condition: unknown): asserts condition {
  if (!condition) throw new Error('Shared account runtime inconsistent');
}
function sameCommand(a: SharedCreateCommand, b: SharedCreateCommand): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
function verifyResult(rows: readonly SharedAccountRow[], command: SharedCreateCommand, accountId: string): void {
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
export function createSharedAccountRuntime(repository: SharedAccountRepository, clock: () => Date = () => new Date()) {
  const identities = createSyntheticSharedIdentityFactory(clock);
  let editor: Editor | null = null;
  let sequence = 0;
  let snapshot: SharedRuntimeSnapshot = Object.freeze({ status: 'idle', busy: false, recovery: null, rows: null, revision: 0, editor: null, management: Object.freeze({ status: 'idle' }) });
  const listeners = new Set<() => void>();

  function publish(patch: Partial<SharedRuntimeSnapshot> = {}): void {
    const view: EditorState | null = editor ? Object.freeze({ id: editor.id, attached: editor.attached,
      status: editor.status, ...(editor.saved ? { accountId: editor.saved.accountId } : {}) }) : null;
    snapshot = Object.freeze({ ...snapshot, ...patch, editor: view });
    for (const listener of [...listeners]) { try { listener(); } catch { /* observers cannot affect writes */ } }
  }
  function finish(): void {
    if (editor && !editor.attached) editor = null;
    publish({ busy: false });
  }
  function installRows(rows: readonly SharedAccountRow[]): void {
    const revision = snapshot.revision + 1;
    requireRuntime(Number.isSafeInteger(revision));
    publish({ rows: Object.freeze([...rows]), revision });
  }
  function uncertain(record?: Editor): void {
    if (record) record.status = 'recovery-required';
    publish({ status: 'recovering', recovery: unknownRecovery() });
  }
  async function observe(state: SharedJournalState): Promise<void> {
    if (state.status !== 'empty') {
      publish({ status: 'recovering', recovery: state });
      return;
    }
    installRows(await repository.list());
    publish({ status: 'ready', recovery: null });
  }
  async function inspectAndLoad(): Promise<boolean> {
    if (snapshot.busy || editor || snapshot.status === 'closed' || snapshot.recovery) return false;
    publish({ busy: true, status: snapshot.status === 'ready' ? 'ready' : 'initializing' });
    try { await observe(await repository.inspect()); return true; }
    catch { publish({ status: 'recovering', recovery: unknownRecovery() }); return false; }
    finally { finish(); }
  }

  /** Only a confirmed list read may authorize acknowledgment. Once commit is
   * known, refresh failure can retry reads only; acknowledgment uncertainty
   * requires explicit reconciliation, never another Save. */
  async function refreshSaved(record: Editor): Promise<void> {
    const saved = record.saved;
    requireRuntime(saved);
    record.status = 'refreshing'; publish();
    let rows: readonly SharedAccountRow[];
    try {
      rows = await repository.list();
      verifyResult(rows, saved.command, saved.accountId);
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

  function attachEditor(readContext: () => SharedFormContext) {
    if (snapshot.status !== 'ready' || snapshot.busy || snapshot.recovery || !snapshot.rows || editor) return null;
    if (!Number.isSafeInteger(sequence + 1)) return null;
    const record: Editor = { id: ++sequence, attached: true, status: 'idle', readContext };
    editor = record;
    publish();
    const owns = () => editor === record && record.attached;
    const current = (origin: string): boolean => {
      if (!owns()) return false;
      try { return validateSharedForm(record.readContext())?.origin === origin; } catch { return false; }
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
      async save(rendered: SharedFormContext): Promise<boolean> {
        if (!owns() || snapshot.busy || snapshot.status !== 'ready' || snapshot.recovery || !editable(record.status)) return false;
        const value = validateSharedForm(rendered);
        if (!value || !current(value.origin)) { record.status = 'invalid'; publish(); return true; }
        record.status = 'preparing'; publish({ busy: true });
        try {
          let command: SharedCreateCommand;
          try { command = identities.prepare(value); }
          catch { record.status = 'invalid'; publish(); return true; }
          // Recheck after observers/clock preparation; no stale or detached write.
          if (!current(value.origin)) { record.status = 'invalid'; publish(); return true; }
          record.status = 'saving'; publish();
          if (!current(value.origin)) { record.status = 'invalid'; publish(); return true; }
          const staged = await repository.stage(command);
          if (staged.status === 'replayed') {
            // Fresh synthetic IDs are purpose-scoped. A collision cannot silently
            // substitute some other account; only the exact original ID is accepted.
            requireRuntime(command.kind === 'bank' && validateAccountId(staged.accountId) === command.accountId);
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
  async function recover(action: 'inspect' | 'resume' | 'cancel' | 'acknowledge', expected: Recovery): Promise<boolean> {
    if (snapshot.status !== 'recovering' || snapshot.recovery !== expected || snapshot.busy || editor) return false;
    if (action !== 'inspect' && (expected.status === 'unknown' ||
        (action === 'acknowledge' ? expected.status !== 'committed' : expected.status !== 'prepared'))) return false;
    publish({ busy: true });
    try {
      const actual = await repository.inspect();
      if (action === 'inspect') { await observe(actual); return true; }
      if (actual.status === 'empty' || expected.status === 'unknown' ||
          actual.status !== expected.status || !sameCommand(actual.command, expected.command) ||
          (actual.status === 'committed' && expected.status === 'committed' && actual.accountId !== expected.accountId)) {
        await observe(actual); return false;
      }
      if (action === 'resume') {
        const committed = await repository.commit(actual.command);
        requireRuntime(committed.status === 'committed' && sameCommand(committed.command, actual.command) &&
          committed.accountId === actual.command.accountId);
        await observe(committed);
      } else if (action === 'cancel') {
        await repository.cancel(actual.command);
        await observe(await repository.inspect());
      } else if (actual.status === 'committed') {
        const rows = await repository.list();
        verifyResult(rows, actual.command, actual.accountId);
        await repository.acknowledge(actual.command);
        await observe(await repository.inspect());
      } else throw new Error('Invalid recovery action');
      return true;
    } catch { uncertain(); return false; }
    finally { finish(); }
  }

  return Object.freeze({
    getSnapshot: () => snapshot,
    subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
    initialize: inspectAndLoad, refresh: inspectAndLoad, attachEditor, recover,
    async manageCash(command: CashLifecycleCommand, displayedRevision: number): Promise<boolean> {
      if (snapshot.status !== 'ready' || snapshot.busy || snapshot.recovery || editor || displayedRevision !== snapshot.revision) return false;
      const before = snapshot.rows?.find(row => row.account.id === command.accountId)?.account;
      if (!before || before.type !== 'cash' || before.status !== 'active' || before.name !== command.expectedName) return false;
      publish({ busy: true, management: Object.freeze({ status: 'pending' }) });
      let outcome: Extract<CashListSnapshot['management'], { status: 'settled' }>['outcome'] = 'uncertain';
      try {
        outcome = (await repository.manageCash(command)).status;
        publish({ management: Object.freeze({ status: 'settled', outcome, refresh: 'pending' }) });
        await observe(await repository.inspect());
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
      publish({ status: 'closed', rows: null, recovery: null });
      return true;
    },
  });
}
