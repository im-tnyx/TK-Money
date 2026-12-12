import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect, useNavigation, usePreventRemove } from 'expo-router';
import { Keyboard } from 'react-native';
import { ACCOUNT_NAME_MAX_LENGTH, isAccountNameDraft } from '../../domain/accounts/account-validation';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import type { CurrencyPreferences } from '../../shared/currency/currency-preference';
import { createSettingsNavigationGate } from '../settings/settings-navigation';
import { formatAccountAmount } from './account-overview';
import { bindIntegratedManageAccounts, type IntegratedManagementList, type IntegratedManagementTarget, type ReadOnlyManagementGroup } from './integrated-manage-accounts-binding';
import type { IntegratedAccountEntry, createIntegratedAccountScreenAdapter } from './integrated-account-screen-adapter';

type Adapter = ReturnType<typeof createIntegratedAccountScreenAdapter>;
type Editor = Readonly<{ key: number; target: IntegratedManagementTarget; preferences: CurrencyPreferences;
  kind: 'actions' | 'rename' | 'archive'; name: string; error: string | null }>;
const staleMessage = 'The account list or storage changed. Close this sheet and select the account again.';

export function useIntegratedManageAccounts(adapter: Adapter, entry: IntegratedAccountEntry,
    onEntry: (entry: IntegratedAccountEntry) => void,
    onExit: (entry: IntegratedAccountEntry) => void, isSceneCurrent: () => boolean = () => true) {
  const [initial] = useState(() => ({ adapter, entry, binding: bindIntegratedManageAccounts(adapter, entry, isSceneCurrent) }));
  const binding = initial.binding;
  const shown = useSyncExternalStore(initial.adapter.subscribe, initial.adapter.getSnapshot, initial.adapter.getSnapshot);
  const navigation = useNavigation(), { tap } = useHapticFeedback();
  const currency = useCurrencyPreferences(), preferences = currency.preferences;
  const live = useRef({ adapter, entry, onEntry, onExit });
  useLayoutEffect(() => { live.current = { adapter, entry, onEntry, onExit }; }, [adapter, entry, onEntry, onExit]);
  const sameHost = adapter === initial.adapter && entry === initial.entry;
  const hostCurrent = () => sameHost && live.current.adapter === initial.adapter && live.current.entry === initial.entry;
  const mounted = useRef(false);
  useLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const focusRef = useRef<object | null>(null);
  const [focus, setFocus] = useState<object | null>(null);
  const gate = useRef(createSettingsNavigationGate());
  const editorRef = useRef<Editor | null>(null);
  const [requestedEditor, setRequestedEditor] = useState<Editor | null>(null);
  const nextKey = useRef(1);
  const submitting = useRef<object | null>(null);
  const [isSubmitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => { setNotice(null); }, [preferences]);
  const [archivedExpanded, setArchivedExpanded] = useState(false);
  const updateEditor = useCallback((next: Editor | null) => {
    editorRef.current = next;
    setRequestedEditor(next);
  }, []);
  useFocusEffect(useCallback(() => {
    const token = {};
    focusRef.current = token;
    gate.current.reset();
    setFocus(token);
    setNotice(null);
    return () => {
      focusRef.current = null;
      binding?.clearDisplay();
      updateEditor(null);
      Keyboard.dismiss();
    };
  }, [updateEditor]));
  const focused = () => mounted.current && hostCurrent() && focus !== null && focusRef.current === focus && navigation.isFocused() && isSceneCurrent();
  const currencyCurrent = () => {
    const now = currency.getSnapshot();
    return now.isReady && !now.hasReadError && now.preferences === preferences;
  };
  const scope = sameHost && focused() && currency.isReady && !currency.hasReadError && currencyCurrent() ? focus : null;
  const display = binding?.display(shown, preferences, scope) ?? null;
  // The retained list is display-only. All action paths still require list/currentList.
  const list: IntegratedManagementList | null = display && !display.retained ? display.value.list : null;
  const readOnlyGroups: readonly ReadOnlyManagementGroup[] = display?.value.groups ?? [];
  const projectionFailed = !!binding && !!scope && binding.ready(shown) && !display;
  let message = display ? 'Cash and Bank management are available. Other account groups are read-only here.'
    : !currency.isReady || currency.hasReadError ? 'Currency preferences unavailable.'
    : !binding || !sameHost ? 'Account entry unavailable. Return to Account and select again.'
    : 'Accounts could not be verified. Check storage or recovery on Account before another change.';
  const editor = requestedEditor && list && requestedEditor.target.list === list &&
    requestedEditor.preferences === preferences ? requestedEditor : null;
  useEffect(() => {
    const old = editorRef.current;
    if (old && !submitting.current && (old.target.list !== list || old.preferences !== preferences)) {
      updateEditor(null);
      Keyboard.dismiss();
      setNotice(staleMessage);
    }
  }, [list, preferences, updateEditor]);
  function liveList(displayed: IntegratedManagementList) {
    return focused() && currencyCurrent() && !!binding && binding.currentList(displayed);
  }
  function currentEditor(displayed: Editor) {
    return editorRef.current === displayed && !submitting.current && displayed.preferences === preferences &&
      liveList(displayed.target.list) && !!binding && binding.currentTarget(displayed.target);
  }
  function openActions(displayed: IntegratedManagementList, lane: 'cash' | 'bank', id: string) {
    if (!binding || editorRef.current || submitting.current || !liveList(displayed)) return;
    const target = binding.capture(displayed, lane, id, focused);
    if (!target) return;
    updateEditor({ key: nextKey.current++, target, preferences, kind: 'actions', name: target.target.row.account.name, error: null });
    setNotice(null);
    tap();
  }
  function dismissEditor(displayed: Editor) {
    if (!focused() || submitting.current || editorRef.current !== displayed) return;
    updateEditor(null);
    Keyboard.dismiss();
  }
  usePreventRemove(editor !== null || isSubmitting, () => {
    const value = editorRef.current;
    if (value) dismissEditor(value);
  });
  function chooseAction(displayed: Editor, kind: 'rename' | 'archive') {
    if (!currentEditor(displayed) || displayed.kind !== 'actions' ||
        (kind === 'archive' && displayed.target.target.row.balance.minorUnits !== 0)) return;
    updateEditor({ ...displayed, kind, error: null });
    tap();
  }
  function changeName(key: number, name: string) {
    const current = editorRef.current;
    if (!current || current.key !== key || current.kind !== 'rename' ||
        !currentEditor(current) || !isAccountNameDraft(name)) return;
    updateEditor({ ...current, name, error: null });
  }
  async function confirm(displayed: Editor) {
    if (!binding || !currentEditor(displayed) || displayed.kind === 'actions') return;
    const admittedBinding = binding, kind = displayed.kind;
    if (!binding.intent(displayed.target, kind, displayed.name)) {
      updateEditor({ ...displayed, error: 'Enter a valid account name (maximum ' + ACCOUNT_NAME_MAX_LENGTH + ' characters) or select an eligible account.' });
      return;
    }
    const token = {}, epoch = focus;
    submitting.current = token;
    setSubmitting(true);
    const selected = () => editorRef.current === displayed && submitting.current === token &&
      displayed.preferences === preferences && liveList(displayed.target.list);
    const completionCurrent = () => mounted.current && hostCurrent() && focusRef.current === epoch &&
      navigation.isFocused() && isSceneCurrent() && admittedBinding.ownerCurrent() &&
      currencyCurrent() && currency.getSnapshot().preferences === displayed.preferences;
    try {
      const operation = admittedBinding.dispatch(displayed.target, kind, displayed.name, selected, tap);
      if (!operation) {
        if (completionCurrent()) setNotice(staleMessage);
        return;
      }
      updateEditor(null);
      Keyboard.dismiss();
      const handled = await operation;
      if (!completionCurrent()) return;
      setNotice(handled ? admittedBinding.outcome(displayed.target.lane, kind) : staleMessage);
    } catch {
      if (completionCurrent()) setNotice('The change could not be verified. Check recovery on Account before another change.');
    } finally {
      if (submitting.current === token) {
        submitting.current = null;
        if (mounted.current) {
          setSubmitting(false);
          if (focusRef.current === epoch && editorRef.current === displayed) updateEditor(null);
        }
      }
    }
  }
  const amount = (row: IntegratedManagementTarget['target']['row']) => formatAccountAmount(row.balance, preferences);
  const displayedList = display?.value.list ?? null;
  const active = displayedList ? displayedList.model.active.map(row => ({
    id: row.account.id, name: row.account.name, amount: amount(row),
    disabled: !list || editor !== null || isSubmitting, onPress: () => openActions(displayedList, 'cash', row.account.id),
  })) : [];
  const bankRows = displayedList ? displayedList.bankActive.map(row => ({
    id: row.account.id, name: row.account.name, amount: amount(row),
    disabled: !list || editor !== null || isSubmitting, onPress: () => openActions(displayedList, 'bank', row.account.id),
  })) : [];
  const archived = displayedList ? [...displayedList.model.archived, ...displayedList.bankArchived].map(row => ({
    id: row.account.id, name: row.account.name, amount: amount(row),
  })) : [];
  const hasArchived = archived.length > 0;
  useEffect(() => { if (list && !hasArchived) setArchivedExpanded(false); }, [list, hasArchived]);
  const sheetCurrent = !!(editor && binding?.currentTarget(editor.target));
  const sheet = editor ? {
    key: editor.key, kind: editor.kind, lane: editor.target.lane, name: editor.name,
    accountName: editor.target.target.row.account.name, amount: amount(editor.target.target.row), busy: isSubmitting,
    canChoose: sheetCurrent && !isSubmitting,
    canArchive: sheetCurrent && !isSubmitting && editor.target.target.row.balance.minorUnits === 0,
    canConfirm: sheetCurrent && !isSubmitting && editor.kind !== 'actions' && !!binding?.intent(editor.target, editor.kind, editor.name),
    error: editor.error ?? (!sheetCurrent && !isSubmitting ? staleMessage : null),
    onRename: () => chooseAction(editor, 'rename'), onArchive: () => chooseAction(editor, 'archive'),
    onName: (name: string) => changeName(editor.key, name), onConfirm: () => { void confirm(editor); },
    onDismiss: () => dismissEditor(editor),
    onPressDismiss: () => {
      if (!focused() || editorRef.current !== editor || submitting.current) return;
      dismissEditor(editor);
      tap();
    },
  } : null;
  const processing = isSubmitting || display?.retained === true;
  return {
    active, bankRows, readOnlyGroups, archived, showRows: display !== null, processing,
    sheetScope: scope && display && binding?.ownerCurrent() ? [binding, scope, preferences] : null, archivedExpanded: hasArchived && archivedExpanded,
    onToggleArchived: () => {
      if (!list || !hasArchived || editorRef.current || submitting.current || !liveList(list)) return;
      setArchivedExpanded(value => !value);
      tap();
    },
    message: 'Synthetic test storage only. Do not enter real financial data. ' + message, notice, sheet,
    addDisabled: !list || editor !== null || isSubmitting,
    onRefresh: projectionFailed && !editor && !isSubmitting ? () => {
      if (!binding || !focused() || !currencyCurrent() || editorRef.current || submitting.current || !binding.ready(shown)) return;
      try {
        const verified = binding.list(shown);
        if (verified && binding.readOnlyGroups(verified, preferences) !== null) return;
      } catch { /* A read-only refresh may re-verify the projection. */ }
      void binding.refresh(shown, focused, tap)?.catch(() => false);
    } : undefined,
    onBack: () => {
      if (!focused() || submitting.current) return;
      const current = editorRef.current;
      if (current) { dismissEditor(current); return; }
      gate.current.open(() => live.current.onExit(initial.entry), () => {});
    },
    onAdd: () => {
      if (!binding || !list || !liveList(list) || editorRef.current || submitting.current) return;
      const ticket = binding.captureAdd(list, focused);
      if (!ticket) return;
      gate.current.open(() => {
        if (adapter.isEntryCurrent(ticket, focused) && currencyCurrent()) live.current.onEntry(ticket);
      }, () => {});
    },
  };
}
