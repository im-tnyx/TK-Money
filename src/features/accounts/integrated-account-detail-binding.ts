import type { IntegratedV10Snapshot } from '../../platform/accounts/isolated-account-upgrade-orchestrator';
import type { CurrencyPreferences } from '../../shared/currency/currency-preference';
import type { SharedAccountHistory } from './application/account-history';
import type { IntegratedAccountEntry, createIntegratedAccountScreenAdapter } from './integrated-account-screen-adapter';
import { buildAccountDetail } from './account-detail-model';
import { formatAccountAmount } from './account-overview';
import { BANK_MODE_TYPES } from './bank-payment-mode-draft';
import { getSavedBankModeTarget, prepareSavedBankModeIntent, type SavedModeAction } from './saved-bank-mode-intent';

type Adapter = ReturnType<typeof createIntegratedAccountScreenAdapter>;
export type IntegratedDetailRead = Readonly<{ entry: IntegratedAccountEntry; history: SharedAccountHistory }>;

/** A destination admits the original ticket exactly once at mount, then
 * re-reads only that active account on fresh verified views of the same
 * runtime. Read and write capabilities remain local to this binding. */
export function bindIntegratedAccountDetail(adapter: Adapter, entry: IntegratedAccountEntry, isSceneCurrent: () => boolean = () => true) {
  if (entry.target.kind !== 'detail' || entry.target.source !== 'saved' ||
      !adapter.isEntryCurrent(entry, isSceneCurrent)) return null;
  const admitted = adapter.getRuntime(entry.snapshot);
  if (!admitted) return null;
  const runtime = admitted, target = entry.target;
  let selection: IntegratedAccountEntry | null = null;
  let activeRead: object | null = null;
  let verifiedRead: IntegratedDetailRead | null = null;
  const ownerCurrent = () => isSceneCurrent() && adapter.getRuntime(adapter.getSnapshot()) === runtime;
  function eligible(shown: IntegratedV10Snapshot) {
    return isSceneCurrent() && shown.status === 'runtime' && adapter.getRuntime(shown) === runtime &&
      adapter.getStatus(shown).entryAllowed &&
      shown.value.rows?.some(row => row.account.id === target.accountId && row.account.status === 'active') === true;
  }
  function capture(shown: IntegratedV10Snapshot, focused: () => boolean) {
    if (!eligible(shown)) return null;
    const ticket = adapter.captureEntry(shown, target, focused);
    if (ticket) { selection = ticket; activeRead = null; verifiedRead = null; }
    return ticket;
  }
  function isCurrent(ticket: IntegratedAccountEntry, focused: () => boolean) {
    return isSceneCurrent() && selection === ticket && adapter.isEntryCurrent(ticket, focused);
  }
  async function read(ticket: IntegratedAccountEntry, selected: () => boolean, focused: () => boolean) {
    if (!selected() || !isCurrent(ticket, focused)) return null;
    const request = {};
    activeRead = request;
    verifiedRead = null;
    const current = () => activeRead === request && selected() && isCurrent(ticket, focused);
    const history = await adapter.readDetail(ticket, current, focused);
    if (!history || !current()) return null;
    const verified = Object.freeze({ entry: ticket, history });
    verifiedRead = verified;
    return verified;
  }
  function currentRead(verified: IntegratedDetailRead) {
    return verifiedRead === verified && isCurrent(verified.entry, () => true);
  }
  function modeTarget(verified: IntegratedDetailRead) {
    return currentRead(verified) ? getSavedBankModeTarget(verified.history, verified.entry.snapshot.value,
      verified.entry.snapshot.value.revision) : null;
  }
  function modeIntent(verified: IntegratedDetailRead, action: SavedModeAction) {
    const bank = modeTarget(verified);
    return bank ? prepareSavedBankModeIntent(bank, verified.entry.snapshot.value, action) : null;
  }
  function dispatchMode(verified: IntegratedDetailRead, action: SavedModeAction,
      selected: () => boolean, onAdmitted: () => void): Promise<boolean> | null {
    if (!selected()) return null;
    const intent = modeIntent(verified, action);
    if (!intent || !selected() || !currentRead(verified)) return null;
    const result = runtime.manageBankPaymentMode(intent, verified.entry.snapshot.value.revision);
    if (adapter.getSnapshot() === verified.entry.snapshot) {
      void result.catch(() => false);
      return null;
    }
    try { onAdmitted(); } catch { /* Feedback cannot undo an admitted change. */ }
    return result;
  }
  return Object.freeze({
    capture, eligible, isCurrent, read, ownerCurrent, currentRead, modeTarget, modeIntent, dispatchMode,
    getSnapshot: runtime.getSnapshot,
    project(verified: IntegratedDetailRead, preferences: CurrencyPreferences, month?: string) {
      if (!currentRead(verified)) return null;
      const model = buildAccountDetail(target.accountId, verified.history, money => formatAccountAmount(money, preferences), month);
      const paymentModes = verified.history.account.type === 'bank' ? verified.history.paymentModes.map(mode => ({
        ...mode, label: BANK_MODE_TYPES.find(choice => choice.kind === mode.kind)!.label,
      })) : null;
      return currentRead(verified) ? { model, paymentModes } : null;
    },
  });
}
export type IntegratedDetailBinding = NonNullable<ReturnType<typeof bindIntegratedAccountDetail>>;
