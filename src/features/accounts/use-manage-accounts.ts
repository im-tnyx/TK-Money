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
import type { createSharedCashManagementView } from './application/shared-cash-management-view';
import { useAccountEntryNavigation } from './use-account-entry-navigation';

type Runtime = ReturnType<typeof createSharedCashManagementView>;
type Editor = Readonly<{ key: number; runtime: Runtime; target: CashManagementTarget; kind: 'actions' | 'rename' | 'archive'; name: string; error: string | null }>;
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

export function useManageAccounts() {
  const entry = useAccountEntryNavigation();
  const navigation = useNavigation();
  const { tap } = useHapticFeedback();
  const { root, snapshot, synthetic } = useSyntheticAccountsRoot();
  const { preferences } = useCurrencyPreferences();
  const enabled = __DEV__ && synthetic;
  const runtime = enabled && snapshot?.status === 'shared' ? snapshot.management : null;
  const pendingRecovery = enabled && (snapshot?.status === 'legacy-recovery' || (snapshot?.status === 'shared' && !!snapshot.value.recovery));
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
    return enabled && focused() && now?.status === 'shared' && now.management === expected && now.value.status === 'ready' && !now.value.recovery;
  }
  function currentTarget(value: Editor): boolean {
    return currentRuntime(value.runtime) && value.runtime.canManage() &&
      isCurrentCashManagementTarget(value.target, value.runtime.list.getSnapshot());
  }
  function openActions(target: CashManagementTarget, expected: Runtime) {
    if (editorRef.current || submitting.current || !currentRuntime(expected) || !expected.canManage() ||
        !isCurrentCashManagementTarget(target, expected.list.getSnapshot())) return;
    tap();
    setNotice(null);
    updateEditor({ key: nextKey.current++, runtime: expected, target, kind: 'actions', name: target.row.account.name, error: null });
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
    const command = prepareCashManagementIntent(displayed.target, displayed.runtime.list.getSnapshot(), displayed.kind, displayed.name);
    if (!command) { updateEditor({ ...displayed, error: 'Enter a valid account name (maximum ' + ACCOUNT_NAME_MAX_LENGTH + ' characters) or select an eligible account.' }); return; }
    const token = {};
    submitting.current = token;
    setSubmitting(true);
    Keyboard.dismiss();
    tap();
    try {
      const handled = await displayed.runtime.manage(command, displayed.target.revision);
      if (!focused() || editorRef.current !== displayed) return;
      if (!handled) { updateEditor({ ...displayed, error: staleMessage }); return; }
      setNotice(outcomeMessage(displayed.runtime.list.getSnapshot().management, displayed.kind));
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
  const archived = (model?.archived ?? []).map(row => ({ id: row.account.id, name: row.account.name, amount: amount(row) }));
  const hasArchived = archived.length > 0;
  // Match the former card lifetime: losing its verified rows resets the disclosure silently.
  useEffect(() => {
    if (!hasArchived) setArchivedExpanded(false);
  }, [hasArchived]);
  function toggleArchived() {
    if (!focused() || !hasArchived) return;
    tap();
    setArchivedExpanded(value => !value);
  }
  const bankRows = snapshot?.status === 'shared' && snapshot.value.status === 'ready' && !pendingRecovery
    ? (snapshot.value.rows ?? []).filter(row => row.account.type === 'bank' && row.account.status === 'active').map(row => ({
      id: row.account.id, name: row.account.name, amount: formatAccountAmount(row.balance, preferences),
    })) : [];
  const sheetCurrent = editor && runtime === editor.runtime && canManage && current && isCurrentCashManagementTarget(editor.target, current);
  const sheet = editor ? {
    key: editor.key, kind: editor.kind, name: editor.name, accountName: editor.target.row.account.name,
    amount: amount(editor.target.row), busy: isSubmitting,
    canChoose: !!sheetCurrent && !isSubmitting,
    canArchive: !!sheetCurrent && !isSubmitting && editor.target.row.balance.minorUnits === 0,
    canConfirm: !!sheetCurrent && !isSubmitting && editor.kind !== 'actions' &&
      !!prepareCashManagementIntent(editor.target, current!, editor.kind, editor.name),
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
