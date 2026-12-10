import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { Keyboard } from 'react-native';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useSyntheticAccountsRoot } from '../../platform/accounts/accounts-provider';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { createSettingsNavigationGate } from '../settings/settings-navigation';
import { buildAccountDetail, parseAccountDetailTarget, type AccountDetailModel } from './account-detail-model';
import { formatAccountAmount } from './account-overview';
import { useAccountDetailMonth } from './use-account-detail-month';
import { sampleAccountHistory } from './account-overview-preview';
import { BANK_MODE_TYPES, bankModeAvailability, createBankModeState, updateBankModes, type BankModeAction, type BankModeState } from './bank-payment-mode-draft';
import type { AccountHistory, SharedAccountHistory } from './application/account-history';

import { getSavedBankModeTarget, prepareSavedBankModeIntent, type SavedModeAction } from './saved-bank-mode-intent';
import type { BankManagementTarget } from './bank-management-intent';
import type { createSharedAccountRuntime } from './application/shared-account-runtime';

type BankRuntime = ReturnType<typeof createSharedAccountRuntime>;
type ReadState = Readonly<{ accountId: string; retry: number; revision: number; status: 'loading' | 'missing' | 'error' | 'ready'; history: SharedAccountHistory | null }>;

type PaymentSheet = Readonly<{ key: number; accountId: string; retry: number; revision: number;
  kind: 'list' | 'add' | 'edit' | 'delete'; draft: BankModeState; modeId?: string;
  binding: Readonly<{ runtime: BankRuntime; target: BankManagementTarget }> | null }>;

export function useAccountDetail() {
  const { accountId: idParam, source: sourceParam } = useLocalSearchParams();
  const target = parseAccountDetailTarget(idParam, sourceParam);
  const accountId = target?.accountId;
  const source = target?.source;
  const router = useRouter();
  const navigation = useNavigation();
  const { tap } = useHapticFeedback();
  const gate = useRef(createSettingsNavigationGate());
  const { root, snapshot, synthetic } = useSyntheticAccountsRoot();
  const readHistory = root?.readHistory;
  const { preferences } = useCurrencyPreferences();
  const [read, setRead] = useState<ReadState | null>(null);
  const [retry, setRetry] = useState(0);
  const [requestedSheet, setRequestedSheet] = useState<PaymentSheet | null>(null);
  const sheetRef = useRef<PaymentSheet | null>(null);
  const nextKey = useRef(1);
  const focus = useRef(false);
  const focusEpoch = useRef(0);
  const submitting = useRef<object | null>(null);
  const [isSubmitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const updateSheet = useCallback((next: PaymentSheet | null) => {
    sheetRef.current = next;
    setRequestedSheet(next);
  }, []);
  const reduceMotion = useReduceMotion();
  const rootStatus = !snapshot ? 'blocked' : snapshot.status === 'shared'
    ? snapshot.value.status === 'ready' && !snapshot.value.recovery && !snapshot.value.bankRecovery &&
      (snapshot.value.bankManagement === undefined || !snapshot.value.busy) ? 'ready' : 'recovering' : snapshot.status;
  const revision = snapshot?.status === 'shared' ? snapshot.value.revision : -1;
  useFocusEffect(useCallback(() => {
    gate.current.reset();
    focus.current = true;
    focusEpoch.current++;
    setNotice(null);
    return () => { focus.current = false; focusEpoch.current++; updateSheet(null); Keyboard.dismiss(); };
  }, [accountId, source, updateSheet]));
  useFocusEffect(useCallback(() => {
    if (!accountId || source !== 'saved' || rootStatus !== 'ready' || !readHistory) return;
    let active = true;
    setRead({ accountId, retry, revision, status: 'loading', history: null });
    void readHistory(accountId).then(history => {
      if (active) setRead({ accountId, retry, revision, status: history ? 'ready' : 'missing', history });
    }, () => {
      if (active) setRead({ accountId, retry, revision, status: 'error', history: null });
    });
    return () => { active = false; };
  }, [accountId, source, rootStatus, readHistory, retry, revision]));

  // Reject stale results for a different account or retry, even before the next effect runs.
  const current = read?.accountId === accountId && read?.retry === retry && read.revision === revision ? read : null;
  const monthScope = target ? target.source + ':' + target.accountId : null;
  const monthRead = source === 'sample' && __DEV__ && rootStatus === 'blocked' ? monthScope
    : rootStatus === 'ready' && current?.status === 'ready' ? current.history : null;
  const month = useAccountDetailMonth(monthScope, monthRead, () => !!model && focused() &&
    !submitting.current && !sheetRef.current &&
    (source === 'sample' ? __DEV__ && rootStatus === 'blocked' && (!root || root.getSnapshot() === snapshot) : currentRead()), reduceMotion);
  let model: AccountDetailModel | null = null;
  let message = 'Account is unavailable.';
  let onRetry: (() => void) | undefined;
  function focused() { return focus.current && navigation.isFocused(); }
  function currentRead(): boolean {
    return focused() && source === 'saved' && rootStatus === 'ready' && !!root &&
      root.getSnapshot() === snapshot && current?.status === 'ready' && current.history !== null;
  }
  function retryHistory() {
    if (!focused() || submitting.current || !root || root.getSnapshot() !== snapshot || rootStatus !== 'ready') return;
    tap();
    setRetry(value => value + 1);
  }
  try {
    let history: AccountHistory | null = null;
    if (target?.source === 'sample' && __DEV__ && rootStatus === 'blocked') {
      history = sampleAccountHistory(target.accountId);
      message = history ? 'Sample account only. These are not saved transactions.' : 'Sample account not found.';
    } else if (target?.source === 'saved' && rootStatus === 'ready') {
      history = current?.status === 'ready' ? current.history : null;
      message = current?.status === 'missing' ? 'Account not found or inactive.' : current?.status === 'error' ? 'Transaction history could not be verified.' : history ? 'All posted movements, including opening balances, transfers and reversals.' : 'Loading transaction history...';
      if (current?.status === 'error') onRetry = retryHistory;
    }
    if (target && history) model = buildAccountDetail(target.accountId, history, money => formatAccountAmount(money, preferences), month.month);
  } catch {
    model = null; message = 'Transaction history could not be verified.';
    if (target?.source === 'saved' && rootStatus === 'ready') onRetry = retryHistory;
  }
  const paymentModes = model && target?.source === 'saved' && rootStatus === 'ready' && current?.history?.account.type === 'bank'
    ? current.history.paymentModes.map(mode => ({ id: mode.id, name: mode.name, kind: mode.kind, label: BANK_MODE_TYPES.find(choice => choice.kind === mode.kind)!.label })) : null;
  const bankItems = paymentModes !== null && current?.history ? current.history.paymentModes : [];
  const initialDraft: BankModeState = { ...createBankModeState(),
    items: bankItems.map((mode, index) => ({ id: index + 1, name: mode.name, kind: mode.kind })), nextId: bankItems.length + 1 };
  const writableTarget = __DEV__ && synthetic && snapshot?.status === 'shared' && paymentModes !== null && current?.history
    ? getSavedBankModeTarget(current.history, snapshot.value, revision) : null;
  const binding = writableTarget && snapshot?.status === 'shared' ? { runtime: snapshot.runtime, target: writableTarget } : null;
  // A V3 read-only Add preview is intentional. A V5 runtime with a blocked
  // target must not masquerade as that preview.
  const canPreviewModeAdd = snapshot?.status === 'shared' && snapshot.value.bankManagement === undefined;
  const canAddPaymentMode = !isSubmitting && paymentModes !== null && (binding !== null || canPreviewModeAdd) && bankModeAvailability(initialDraft).canAdd;
  const paymentSheet = paymentModes !== null && requestedSheet?.accountId === accountId && requestedSheet?.retry === retry && requestedSheet?.revision === revision ? requestedSheet : null;
  function currentSheet(displayed: PaymentSheet): boolean {
    return !submitting.current && sheetRef.current === displayed && displayed.accountId === accountId &&
      displayed.retry === retry && displayed.revision === revision && currentRead();
  }
  function liveIntent(displayed: PaymentSheet, action: SavedModeAction) {
    const now = root?.getSnapshot();
    if (!__DEV__ || !synthetic || !currentSheet(displayed) || !displayed.binding || now?.status !== 'shared' ||
        now.runtime !== displayed.binding.runtime) return null;
    return prepareSavedBankModeIntent(displayed.binding.target, now.runtime.getSnapshot(), action);
  }
  function openPaymentSheet(kind: 'list' | 'add') {
    if (month.isOpen() || !accountId || paymentModes === null || paymentSheet !== null || submitting.current || !currentRead() ||
        (kind === 'add' && !canAddPaymentMode)) return;
    const existing = sheetRef.current;
    if (existing?.accountId === accountId && existing.retry === retry && existing.revision === revision) return;
    const draft = kind === 'add' ? updateBankModes(initialDraft, { type: 'open' }) : initialDraft;
    if (kind === 'add' && !draft.editor) return;
    tap();
    setNotice(null);
    updateSheet({ key: nextKey.current++, accountId, retry, revision, kind, draft, binding });
  }
  function closePaymentSheet(displayed: PaymentSheet | null) {
    if (!displayed || submitting.current || sheetRef.current?.key !== displayed.key) return;
    Keyboard.dismiss();
    updateSheet(null);
  }
  function pressDismissPaymentSheet() {
    if (!paymentSheet || submitting.current || !focused() || sheetRef.current?.key !== paymentSheet.key) return;
    tap();
    closePaymentSheet(paymentSheet);
  }
  function openModeAction(displayed: PaymentSheet, kind: 'edit' | 'delete', modeId: string) {
    if (displayed.kind !== 'list' || !liveIntent(displayed, { kind: 'delete', modeId })) return;
    const index = bankItems.findIndex(mode => mode.id === modeId);
    if (index < 0) return;
    const draft = kind === 'edit' ? updateBankModes(initialDraft, { type: 'open', id: index + 1 }) : initialDraft;
    if (kind === 'edit' && !draft.editor) return;
    tap();
    updateSheet({ ...displayed, key: nextKey.current++, kind, modeId, draft });
  }
  function changeMode(displayed: PaymentSheet, action: Extract<BankModeAction, { type: 'name' | 'kind' }>) {
    const live = sheetRef.current;
    if (!live || live.key !== displayed.key || (live.kind !== 'add' && live.kind !== 'edit') || !currentSheet(live)) return;
    const draft = updateBankModes(live.draft, action);
    if (draft === live.draft) return;
    if (action.type === 'kind') tap();
    updateSheet({ ...live, draft });
  }
  function editorAction(displayed: PaymentSheet): SavedModeAction | null {
    const draft = displayed.draft.editor;
    if (!draft || !bankModeAvailability(displayed.draft).canApply) return null;
    if (displayed.kind === 'add') return { kind: 'add', name: draft.name, modeKind: draft.kind };
    if (displayed.kind === 'edit' && displayed.modeId) return { kind: 'edit', modeId: displayed.modeId, name: draft.name, modeKind: draft.kind };
    return null;
  }
  async function confirmMode(displayed: PaymentSheet, action: SavedModeAction) {
    const intent = liveIntent(displayed, action);
    if (!intent || !displayed.binding) return;
    const { runtime } = displayed.binding;
    const epoch = focusEpoch.current;
    const token = {};
    submitting.current = token;
    setSubmitting(true);
    // The verified history is deliberately hidden while the runtime writes.
    // Close the admitted editor once; never remount an old draft on refresh.
    updateSheet(null);
    Keyboard.dismiss();
    tap();
    try {
      const handled = await runtime.manageBankPaymentMode(intent, displayed.revision);
      if (!focused() || focusEpoch.current !== epoch) return;
      if (!handled) {
        setNotice('The account changed or is no longer eligible. Select it again.');
        return;
      }
      const now = runtime.getSnapshot();
      const result = now.bankManagement;
      if (now.status !== 'ready' || now.recovery || now.bankRecovery || result?.status !== 'settled' || result.outcome === 'uncertain') {
        setNotice('The change could not be verified. Check recovery on Account; do not repeat the change automatically.');
      } else if (result.outcome === 'updated') {
        setNotice(action.kind === 'add' ? 'Payment mode added.' : action.kind === 'edit' ? 'Payment mode updated.' : 'Payment mode deleted.');
      } else if (result.outcome === 'unchanged') setNotice('Payment mode unchanged.');
      else if (result.outcome === 'replayed') setNotice('This change was already recorded. Account history refreshed.');
      else setNotice('The payment mode change was blocked. Select the account again.');
    } catch {
      if (focused() && focusEpoch.current === epoch) setNotice('The change could not be verified. Check recovery on Account.');
    } finally {
      if (submitting.current === token) {
        submitting.current = null;
        setSubmitting(false);
        if (focusEpoch.current === epoch) updateSheet(null);
      }
    }
  }
  usePreventRemove(isSubmitting || month.picker !== null, () => { if (!submitting.current && month.isOpen()) month.close(); });
  const editor = paymentSheet && (paymentSheet.kind === 'add' || paymentSheet.kind === 'edit') ? paymentSheet.draft.editor : null;
  const action = paymentSheet ? editorAction(paymentSheet) : null;
  function displayedIntent(displayed: PaymentSheet, requested: SavedModeAction) {
    if (!binding || !displayed.binding || displayed.binding.runtime !== binding.runtime || !writableTarget ||
        displayed.binding.target.row !== writableTarget.row || displayed.revision !== revision || snapshot?.status !== 'shared') return null;
    return prepareSavedBankModeIntent(displayed.binding.target, snapshot.value, requested);
  }
  const modeEditor = editor && paymentSheet ? {
    title: paymentSheet.kind === 'edit' ? 'Edit Payment Mode' : 'Add Payment Mode', name: editor.name,
    disabled: isSubmitting, canApply: !isSubmitting && action !== null && !!displayedIntent(paymentSheet, action),
    choices: BANK_MODE_TYPES.map(({ kind, label, limit }) => ({ kind, label, limit, selected: editor.kind === kind,
      disabled: isSubmitting || !bankModeAvailability(paymentSheet.draft).availableTypes.includes(kind),
      onSelect: () => changeMode(paymentSheet, { type: 'kind', key: editor.key, value: kind }) })),
    onName: (value: string) => changeMode(paymentSheet, { type: 'name', key: editor.key, value }),
    onApply: () => { if (action) void confirmMode(paymentSheet, action); },
  } : null;
  const deleteMode = paymentSheet?.kind === 'delete' ? bankItems.find(mode => mode.id === paymentSheet.modeId) : null;
  const deleteConfirmation = deleteMode && paymentSheet ? {
    name: deleteMode.name, canConfirm: !isSubmitting && !!displayedIntent(paymentSheet, { kind: 'delete', modeId: deleteMode.id }),
    onConfirm: () => { void confirmMode(paymentSheet, { kind: 'delete', modeId: deleteMode.id }); },
  } : null;
  const savedModeActions = paymentSheet?.kind === 'list' && paymentSheet.binding && writableTarget && !isSubmitting ? {
    onEdit: (id: string) => openModeAction(paymentSheet, 'edit', id),
    onDelete: (id: string) => openModeAction(paymentSheet, 'delete', id),
  } : null;
  if (isSubmitting) message = 'Saving payment mode change. Keep this screen open.';
  else if (snapshot?.status === 'legacy-recovery' || snapshot?.status === 'prior-create-recovery' ||
      (snapshot?.status === 'shared' && (snapshot.value.recovery || snapshot.value.bankRecovery)))
    message = 'Resolve pending recovery on Account before changing payment modes.';
  if (synthetic) message = 'Synthetic test storage only. ' + message;
  return { model, monthPicker: model ? month.picker : null,
    monthAction: { label: month.label, trailingIcon: 'arrow_drop_down' as const, accessibilityLabel: 'Choose summary month, ' + month.fullLabel,
      disabled: !model || isSubmitting || paymentSheet !== null || month.picker !== null, onPress: month.open },
    paymentModes, paymentSheet: paymentSheet?.kind ?? null, canAddPaymentMode, modeEditor, reduceMotion,
    savedModeActions, deleteConfirmation, modeWritesAvailable: binding !== null, isSubmitting, notice,
    onOpenPaymentModes: () => openPaymentSheet('list'), onAddPaymentMode: () => openPaymentSheet('add'), onDismissPaymentSheet: () => closePaymentSheet(paymentSheet),
    onPressDismissPaymentSheet: pressDismissPaymentSheet,
    message, onRetry, onBack: () => { if (submitting.current || !focused()) return; if (month.isOpen()) { month.close(); return; } gate.current.open(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/account');
  }, () => {}); } };
}
