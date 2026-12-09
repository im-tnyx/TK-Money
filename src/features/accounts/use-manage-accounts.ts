import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect, useNavigation, usePreventRemove } from 'expo-router';
import { Keyboard } from 'react-native';
import { ACCOUNT_NAME_MAX_LENGTH, isAccountNameDraft } from '../../domain/accounts/account-validation';
import { useSyntheticAccountsRoot } from '../../platform/accounts/accounts-provider';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { formatAccountAmount } from './account-overview';
import type { CashAccountRow } from './application/cash-repository';
import { isCurrentCashManagementTarget, prepareCashManagementIntent, type CashManagementTarget } from './cash-management-intent';
import type { CashListSnapshot } from './groups/cash/cash-list-controller';
import { hasBankManagementRevision, isCurrentBankManagementTarget, prepareBankManagementIntent, type BankManagementTarget } from './bank-management-intent';
import type { createSharedAccountRuntime, SharedRuntimeSnapshot } from './application/shared-account-runtime';
import type { createSharedCashManagementView } from './application/shared-cash-management-view';
import { useAccountEntryNavigation } from './use-account-entry-navigation';

type Runtime = ReturnType<typeof createSharedCashManagementView>;
type BankRuntime = ReturnType<typeof createSharedAccountRuntime>;
type EditorFields = Readonly<{ key: number; kind: 'actions' | 'rename' | 'archive'; name: string; error: string | null }>;
type Editor = EditorFields & (Readonly<{ lane: 'cash'; runtime: Runtime; target: CashManagementTarget }> |
  Readonly<{ lane: 'bank'; runtime: BankRuntime; target: BankManagementTarget }>);
const noSubscribe = () => () => {};
const noSnapshot = () => null;
const staleMessage = 'The account list or storage changed. Close this sheet and select the account again.';

function outcomeMessage(state: CashListSnapshot['management'], kind: 'rename' | 'archive'): string {
  if (state.status !== 'settled') return 'The outcome could not be verified. Check recovery on Account before trying again.';
  if (state.outcome === 'uncertain') return 'The change could not be verified. Check recovery on Account; do not repeat the change automatically.';
  const message = state.outcome === 'updated' ? (kind === 'rename' ? 'Cash account renamed.' : 'Cash account archived. History retained.')
    : state.outcome === 'unchanged' ? 'Account name unchanged.'
    : state.outcome === 'nonzero-balance' ? 'Archive blocked: the current balance is not zero.'
    : 'The account changed or is no longer active. Select it again.';
  return state.refresh === 'success' ? message : message + ' Account refresh failed. Retry the list refresh before another change.';
}

function bankOutcomeMessage(state: SharedRuntimeSnapshot, kind: 'rename' | 'archive'): string {
  const result = state.bankManagement;
  if (state.status !== 'ready' || state.recovery || state.bankRecovery || result?.status !== 'settled' || result.outcome === 'uncertain')
    return 'The change could not be verified. Check recovery on Account; do not repeat the change automatically.';
  return result.outcome === 'updated' ? (kind === 'rename' ? 'Bank account renamed.' : 'Bank account archived. History retained.')
    : result.outcome === 'unchanged' ? 'Account name unchanged.'
    : result.outcome === 'replayed' ? 'This change was already recorded. Account list refreshed.'
    : result.outcome === 'nonzero-balance' ? 'Archive blocked: the current balance is not zero.'
    : result.outcome === 'key-conflict' ? 'Change blocked by an operation identity conflict. No new change was applied.'
    : 'The account changed or is no longer eligible. Select it again.';
}

export function useManageAccounts() {
  const entry = useAccountEntryNavigation();
  const navigation = useNavigation();
  const { tap } = useHapticFeedback();
  const { root, snapshot, synthetic } = useSyntheticAccountsRoot();
  const { preferences } = useCurrencyPreferences();
  const enabled = __DEV__ && synthetic;
  const runtime = enabled && snapshot?.status === 'shared' ? snapshot.management : null;
  const bankSnapshot = enabled && snapshot?.status === 'shared' ? snapshot.value : null;
  const pendingRecovery = enabled && (snapshot?.status === 'legacy-recovery' || snapshot?.status === 'prior-create-recovery' ||
    (snapshot?.status === 'shared' && !!(snapshot.value.recovery || snapshot.value.bankRecovery)));
  const current = useSyncExternalStore<CashListSnapshot | null>(runtime?.list.subscribe ?? noSubscribe, runtime?.list.getSnapshot ?? noSnapshot, noSnapshot);
  const retainedEditor = useSyncExternalStore(runtime?.subscribeEditor ?? noSubscribe, runtime?.getEditor ?? noSnapshot, noSnapshot);
  const [editor, setEditor] = useState<Editor | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const focus = useRef(false);
  const nextKey = useRef(1);
  const submitting = useRef<object | null>(null);
  const [isSubmitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [archivedExpanded, setArchivedExpanded] = useState(false);

  const updateEditor = useCallback((next: Editor | null) => {
    editorRef.current = next;
    setEditor(next);
  }, []);
  useFocusEffect(useCallback(() => {
    focus.current = true;
    return () => {
      focus.current = false;
      updateEditor(null);
      Keyboard.dismiss();
    };
  }, [updateEditor]));

  function focused() { return focus.current && navigation.isFocused(); }
  function currentRuntime(expected: Runtime): boolean {
    const now = root?.getSnapshot();
    return enabled && focused() && now?.status === 'shared' && now.management === expected && now.value.status === 'ready' && !now.value.recovery && !now.value.bankRecovery;
  }
  function currentBankRuntime(expected: BankRuntime): boolean {
    const now = root?.getSnapshot();
    return enabled && focused() && now?.status === 'shared' && now.runtime === expected &&
      now.value.status === 'ready' && !now.value.recovery && !now.value.bankRecovery;
  }
  function currentTarget(value: Editor): boolean {
    if (value.lane === 'bank') return currentBankRuntime(value.runtime) &&
      isCurrentBankManagementTarget(value.target, value.runtime.getSnapshot());
    return currentRuntime(value.runtime) && value.runtime.canManage() &&
      isCurrentCashManagementTarget(value.target, value.runtime.list.getSnapshot());
  }
  function openActions(target: CashManagementTarget, expected: Runtime) {
    if (editorRef.current || submitting.current || !currentRuntime(expected) || !expected.canManage() ||
        !isCurrentCashManagementTarget(target, expected.list.getSnapshot())) return;
    tap();
    setNotice(null);
    updateEditor({ key: nextKey.current++, lane: 'cash', runtime: expected, target, kind: 'actions', name: target.row.account.name, error: null });
  }
  function openBankActions(target: BankManagementTarget, expected: BankRuntime) {
    if (editorRef.current || submitting.current || !currentBankRuntime(expected) ||
        !isCurrentBankManagementTarget(target, expected.getSnapshot())) return;
    tap();
    setNotice(null);
    updateEditor({ key: nextKey.current++, lane: 'bank', runtime: expected, target, kind: 'actions', name: target.row.account.name, error: null });
  }
  function dismissEditor() {
    if (submitting.current || !editorRef.current) return;
    Keyboard.dismiss();
    updateEditor(null);
  }
  usePreventRemove(editor !== null || isSubmitting, dismissEditor);

  function chooseAction(displayed: Editor, kind: 'rename' | 'archive') {
    if (editorRef.current !== displayed || submitting.current || !focused()) return;
    if (!currentTarget(displayed)) { updateEditor({ ...displayed, error: staleMessage }); return; }
    if (kind === 'archive' && displayed.target.row.balance.minorUnits !== 0) return;
    tap();
    updateEditor({ ...displayed, kind, error: null });
  }
  function changeName(key: number, name: string) {
    const live = editorRef.current;
    if (!live || live.key !== key || live.kind !== 'rename' || submitting.current || !focused() || !currentTarget(live)) return;
    if (!isAccountNameDraft(name)) return;
    updateEditor({ ...live, name, error: null });
  }
  async function confirm(displayed: Editor) {
    if (editorRef.current !== displayed || submitting.current || !focused() || displayed.kind === 'actions') return;
    if (!currentTarget(displayed)) { updateEditor({ ...displayed, error: staleMessage }); return; }
    const cashCommand = displayed.lane === 'cash'
      ? prepareCashManagementIntent(displayed.target, displayed.runtime.list.getSnapshot(), displayed.kind, displayed.name) : null;
    const bankIntent = displayed.lane === 'bank'
      ? prepareBankManagementIntent(displayed.target, displayed.runtime.getSnapshot(), displayed.kind, displayed.name) : null;
    if (!cashCommand && !bankIntent) { updateEditor({ ...displayed, error: 'Enter a valid account name (maximum ' + ACCOUNT_NAME_MAX_LENGTH + ' characters) or select an eligible account.' }); return; }
    const token = {};
    submitting.current = token;
    setSubmitting(true);
    Keyboard.dismiss();
    tap();
    try {
      let handled: boolean;
      if (displayed.lane === 'cash') {
        const command = cashCommand;
        if (!command) return;
        handled = await displayed.runtime.manage(command, displayed.target.revision);
      } else {
        if (!bankIntent) return;
        handled = await displayed.runtime.manageBankMetadata(bankIntent, displayed.target.revision);
      }
      if (!focused() || editorRef.current !== displayed) return;
      if (!handled) { updateEditor({ ...displayed, error: staleMessage }); return; }
      setNotice(displayed.lane === 'cash'
        ? outcomeMessage(displayed.runtime.list.getSnapshot().management, displayed.kind)
        : bankOutcomeMessage(displayed.runtime.getSnapshot(), displayed.kind));
      updateEditor(null);
    } catch {
      if (focused() && editorRef.current === displayed) {
        setNotice('The change could not be verified. Check recovery on Account before another change.');
        updateEditor(null);
      }
    } finally {
      if (submitting.current === token) { submitting.current = null; setSubmitting(false); }
    }
  }

  const model = current?.read.status === 'ready' || current?.read.status === 'empty' ? current.read.model : null;
  const canManage = !!runtime && !!model && !current?.busy && !retainedEditor && !pendingRecovery && runtime.canManage();
  function amount(row: CashAccountRow) {
    return formatAccountAmount(row.balance, preferences);
  }
  const active = (model?.active ?? []).map(row => ({
    id: row.account.id, name: row.account.name, amount: amount(row),
    disabled: !canManage || editor !== null || isSubmitting,
    onPress: () => { if (runtime && current) openActions({ row, revision: current.revision }, runtime); },
  }));
  const archivedBankRows = bankSnapshot?.status === 'ready' && !pendingRecovery && bankSnapshot.bankManagement !== undefined
    ? (bankSnapshot.rows ?? []).filter(row => hasBankManagementRevision(row) && row.account.status === 'archived') : [];
  const archived = [...(model?.archived ?? []), ...archivedBankRows]
    .map(row => ({ id: row.account.id, name: row.account.name, amount: amount(row) }));
  const hasArchived = archived.length > 0;
  // Match the former card lifetime: losing its verified rows resets the disclosure silently.
  useEffect(() => {
    if (!hasArchived) setArchivedExpanded(false);
  }, [hasArchived]);
  function toggleArchived() {
    if (!focused() || !hasArchived || !root || root.getSnapshot() !== snapshot || pendingRecovery || editorRef.current || submitting.current) return;
    tap();
    setArchivedExpanded(value => !value);
  }
  const bankRows = snapshot?.status === 'shared' && snapshot.value.status === 'ready' && !pendingRecovery
    ? (snapshot.value.rows ?? []).filter(row => row.account.type === 'bank' && row.account.status === 'active').map(row => {
      const target = { row, revision: snapshot.value.revision };
      const actionable = enabled && snapshot.value.bankManagement !== undefined && hasBankManagementRevision(row);
      return { id: row.account.id, name: row.account.name, amount: formatAccountAmount(row.balance, preferences),
        disabled: !isCurrentBankManagementTarget(target, snapshot.value) || editor !== null || isSubmitting,
        onPress: actionable ? () => openBankActions(target, snapshot.runtime) : undefined };
    }) : [];
  const sheetCurrent = editor && (editor.lane === 'cash'
    ? runtime === editor.runtime && canManage && current && isCurrentCashManagementTarget(editor.target, current)
    : snapshot?.status === 'shared' && snapshot.runtime === editor.runtime && !!bankSnapshot && isCurrentBankManagementTarget(editor.target, bankSnapshot));
  const sheet = editor ? {
    key: editor.key, kind: editor.kind, name: editor.name, accountName: editor.target.row.account.name, lane: editor.lane,
    amount: amount(editor.target.row), busy: isSubmitting,
    canChoose: !!sheetCurrent && !isSubmitting,
    canArchive: !!sheetCurrent && !isSubmitting && editor.target.row.balance.minorUnits === 0,
    canConfirm: !!sheetCurrent && !isSubmitting && editor.kind !== 'actions' &&
      !!(editor.lane === 'cash'
        ? current && prepareCashManagementIntent(editor.target, current, editor.kind, editor.name)
        : bankSnapshot && prepareBankManagementIntent(editor.target, bankSnapshot, editor.kind, editor.name)),
    error: editor.error ?? (!sheetCurrent && !isSubmitting ? staleMessage : null),
    onRename: () => chooseAction(editor, 'rename'), onArchive: () => chooseAction(editor, 'archive'),
    onName: (name: string) => changeName(editor.key, name),
    onConfirm: () => { void confirm(editor); }, onDismiss: () => { if (editorRef.current === editor) dismissEditor(); },
    onPressDismiss: () => {
      if (editorRef.current !== editor || submitting.current || !focused()) return;
      tap();
      dismissEditor();
    },
  } : null;
  let message = 'Saved account management is not available yet.';
  if (enabled) {
    const detail = pendingRecovery ? 'Resolve pending recovery on Account before changing accounts.'
      : snapshot?.status === 'idle' || snapshot?.status === 'error' ? 'Initialize synthetic storage on Account first.'
      : !runtime || current?.read.status === 'loading' ? 'Loading accounts or storage unavailable.'
      : current?.read.status === 'error' ? 'Accounts could not be verified. Retry account refresh to continue.'
      : current?.busy ? 'Account work in progress.'
      : retainedEditor ? 'Finish or leave the current account editor first.'
      : bankSnapshot?.bankManagement !== undefined ? 'Cash and Bank management are available.'
      : 'Cash management is available. Saved Bank accounts are read-only here.';
    message = 'Synthetic test storage only. Do not enter real financial data. ' + detail;
  }
  const addDisabled = editor !== null || isSubmitting || (enabled && (!runtime || pendingRecovery || !!retainedEditor || !!current?.busy));
  return { active, archived, archivedExpanded: hasArchived && archivedExpanded, onToggleArchived: toggleArchived, bankRows, showRows: !!model, message, notice, sheet, addDisabled,
    // Healthy lists already refresh after committed changes. Only a read failure needs a retry.
    onRefresh: runtime && current?.read.status === 'error' && !pendingRecovery && !current.busy && !retainedEditor && !editor && !isSubmitting ? () => {
      const live = runtime.list.getSnapshot();
      if (currentRuntime(runtime) && live.read.status === 'error' && !live.busy && !runtime.getEditor() && !editorRef.current && !submitting.current) {
        tap();
        void runtime.list.refresh().catch(() => {});
      }
    } : undefined,
    onBack: () => { if (submitting.current || !focused()) return; if (editorRef.current) dismissEditor(); else entry.onBack(); },
    onAdd: () => {
      if (editorRef.current || submitting.current || !focused()) return;
      if (enabled && (!runtime || !currentRuntime(runtime) || runtime.list.getSnapshot().busy || runtime.getEditor())) return;
      entry.onAdd();
    },
  };
}
