import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect, useNavigation, usePreventRemove } from 'expo-router';
import { Keyboard } from 'react-native';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import type { CurrencyPreferences } from '../../shared/currency/currency-preference';
import { createSettingsNavigationGate } from '../settings/settings-navigation';
import { bindIntegratedAccountDetail, type IntegratedDetailRead } from './integrated-account-detail-binding';
import type { IntegratedAccountEntry, createIntegratedAccountScreenAdapter } from './integrated-account-screen-adapter';
import { BANK_MODE_TYPES, bankModeAvailability, createBankModeState, updateBankModes,
  type BankModeAction, type BankModeState } from './bank-payment-mode-draft';
import type { SavedModeAction } from './saved-bank-mode-intent';
import { useAccountDetailMonth } from './use-account-detail-month';
import { useAccountDetailBilling } from './use-account-detail-billing';

type Adapter = ReturnType<typeof createIntegratedAccountScreenAdapter>;
type Selection = Readonly<{ ticket: IntegratedAccountEntry; focus: object; retry: number }>;
type ReadState = Readonly<{ selection: Selection; status: 'loading' | 'ready' | 'missing' | 'error'; verified: IntegratedDetailRead | null }>;
type Sheet = Readonly<{ key: number; verified: IntegratedDetailRead; preferences: CurrencyPreferences;
  kind: 'list' | 'add' | 'edit' | 'delete'; draft: BankModeState; modeId?: string }>;

export function useIntegratedAccountDetail(adapter: Adapter, entry: IntegratedAccountEntry,
    onExit: (entry: IntegratedAccountEntry) => void, isSceneCurrent: () => boolean = () => true) {
  const [initial] = useState(() => ({ adapter, entry, binding: bindIntegratedAccountDetail(adapter, entry, isSceneCurrent) }));
  const binding = initial.binding;
  const shown = useSyncExternalStore(initial.adapter.subscribe, initial.adapter.getSnapshot, initial.adapter.getSnapshot);
  const navigation = useNavigation(), { tap } = useHapticFeedback(), reduceMotion = useReduceMotion();
  const currency = useCurrencyPreferences(), preferences = currency.preferences;
  const live = useRef({ adapter, entry, onExit });
  useLayoutEffect(() => { live.current = { adapter, entry, onExit }; }, [adapter, entry, onExit]);
  const sameHost = adapter === initial.adapter && entry === initial.entry;
  const hostCurrent = () => sameHost && live.current.adapter === initial.adapter && live.current.entry === initial.entry;
  const gate = useRef(createSettingsNavigationGate());
  const focusRef = useRef<object | null>(null);
  const [focus, setFocus] = useState<object | null>(null);
  const activeRead = useRef<Selection | null>(null);
  const [read, setRead] = useState<ReadState | null>(null);
  const retryRef = useRef(0);
  const [retry, setRetry] = useState(0);
  const sheetRef = useRef<Sheet | null>(null);
  const [requestedSheet, setRequestedSheet] = useState<Sheet | null>(null);
  const nextKey = useRef(1);
  const mounted = useRef(false);
  useLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const submitting = useRef<object | null>(null);
  const [isSubmitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => { setNotice(null); }, [preferences]);
  const updateSheet = useCallback((value: Sheet | null) => {
    sheetRef.current = value;
    setRequestedSheet(value);
  }, []);
  useFocusEffect(useCallback(() => {
    const token = {};
    focusRef.current = token;
    gate.current.reset();
    setFocus(token);
    setNotice(null);
    return () => {
      focusRef.current = null;
      activeRead.current = null;
      updateSheet(null);
      Keyboard.dismiss();
      binding?.clearDisplay();
    };
  }, [updateSheet]));
  const focused = () => mounted.current && hostCurrent() && focus !== null && focusRef.current === focus && navigation.isFocused() && isSceneCurrent();
  const currencyCurrent = () => {
    const now = currency.getSnapshot();
    return now.isReady && !now.hasReadError && now.preferences === preferences;
  };
  useEffect(() => {
    if (!binding || !focus || !sameHost || !focused()) return;
    const ticket = binding.capture(shown, focused);
    if (!ticket) return;
    const selection = Object.freeze({ ticket, focus, retry });
    activeRead.current = selection;
    const selected = () => activeRead.current === selection && retryRef.current === retry;
    const current = () => selected() && binding.isCurrent(ticket, focused);
    setRead({ selection, status: 'loading', verified: null });
    void binding.read(ticket, selected, focused).then(verified => {
      if (current()) setRead({ selection, status: verified ? 'ready' : 'missing', verified });
    }, () => {
      if (current()) setRead({ selection, status: 'error', verified: null });
    });
    return () => { if (activeRead.current === selection) activeRead.current = null; };
  }, [binding, shown, focus, retry, adapter, entry, navigation]);
  const current = sameHost && focus !== null && read?.selection.focus === focus &&
    read.selection.retry === retry && read.selection.ticket.snapshot === shown && isSceneCurrent() &&
    activeRead.current === read.selection && binding?.isCurrent(read.selection.ticket, () => true) ? read : null;
  const verified = current?.status === 'ready' ? current.verified : null;
  const month = useAccountDetailMonth(entry, verified, () => !!model && liveRead() && !submitting.current && !sheetRef.current, reduceMotion);
  let projection: ReturnType<NonNullable<typeof binding>['project']> = null;
  let message = !binding || !sameHost ? 'Account entry unavailable. Return to Account and select again.'
    : !initial.adapter.getStatus(shown).entryAllowed ? 'Verified history unavailable. Check storage or recovery on Account.'
    : !binding.eligible(shown) ? 'Account not found or inactive. Return to Account and select again.'
    : 'Loading verified history...';
  let retryable = false;
  if (binding && sameHost && binding.eligible(shown)) {
    if (!currency.isReady || currency.hasReadError) message = 'Currency preferences unavailable.';
    else if (current?.status === 'error') { message = 'Transaction history could not be verified.'; retryable = true; }
    else if (current?.status === 'missing') message = 'Account not found or inactive.';
    else if (verified) {
      try {
        projection = binding.project(verified, preferences, month.month);
        if (projection) message = 'All posted movements, including opening balances, transfers and reversals.';
      } catch {
        message = 'Transaction history could not be verified.';
        retryable = true;
      }
    }
  }
  const scope = sameHost && focused() && currency.isReady && !currency.hasReadError && currencyCurrent() ? focus : null;
  const reading = !!binding?.eligible(shown) && (!current || current.status === 'loading');
  const display = binding?.display(shown, verified, preferences, scope, reading, month.month) ?? null;
  const model = display?.value.model ?? null, paymentModes = display?.value.paymentModes ?? null;
  if (display) message = 'All posted movements, including opening balances, transfers and reversals.';
  const processing = isSubmitting || display?.retained === true;
  const { presentation: billing } = useAccountDetailBilling(model);
  const bankItems = paymentModes !== null && verified ? verified.history.paymentModes : [];
  const writableTarget = verified && projection ? binding?.modeTarget(verified) ?? null : null;
  const initialDraft: BankModeState = { ...createBankModeState(),
    items: bankItems.map((mode, index) => ({ id: index + 1, name: mode.name, kind: mode.kind })), nextId: bankItems.length + 1 };
  const canAddPaymentMode = !isSubmitting && writableTarget !== null && bankModeAvailability(initialDraft).canAdd;
  const paymentSheet = paymentModes !== null && requestedSheet !== null && requestedSheet.verified === verified &&
    requestedSheet.preferences === preferences ? requestedSheet : null;
  function liveRead() {
    return focused() && currencyCurrent() && !!current && activeRead.current === current.selection &&
      retryRef.current === current.selection.retry && !!verified && !!binding && binding.currentRead(verified);
  }
  function currentSheet(displayed: Sheet) {
    return !submitting.current && sheetRef.current === displayed &&
      displayed.verified === verified && displayed.preferences === preferences && liveRead();
  }
  function retryHistory() {
    if (!focused() || submitting.current || !currencyCurrent() || !current || !binding ||
        activeRead.current !== current.selection || retryRef.current !== retry ||
        !binding.isCurrent(current.selection.ticket, focused)) return;
    activeRead.current = null;
    const next = ++retryRef.current;
    updateSheet(null);
    tap();
    setRetry(next);
  }
  function openPaymentSheet(kind: 'list' | 'add') {
    if (month.isOpen() || !verified || paymentModes === null || !liveRead() || submitting.current ||
        (kind === 'add' && !canAddPaymentMode)) return;
    const existing = sheetRef.current;
    if (existing?.verified === verified && existing.preferences === preferences) return;
    const draft = kind === 'add' ? updateBankModes(initialDraft, { type: 'open' }) : initialDraft;
    if (kind === 'add' && !draft.editor) return;
    updateSheet({ key: nextKey.current++, verified, preferences, kind, draft });
    setNotice(null);
    tap();
  }
  function closePaymentSheet(displayed: Sheet | null) {
    if (!displayed || submitting.current || sheetRef.current?.key !== displayed.key || !focused()) return;
    updateSheet(null);
    Keyboard.dismiss();
  }
  function pressDismissPaymentSheet() {
    if (!paymentSheet || !currentSheet(paymentSheet)) return;
    closePaymentSheet(paymentSheet);
    tap();
  }
  function openModeAction(displayed: Sheet, kind: 'edit' | 'delete', modeId: string) {
    if (!currentSheet(displayed) || displayed.kind !== 'list' ||
        !binding?.modeIntent(displayed.verified, { kind: 'delete', modeId })) return;
    const index = bankItems.findIndex(mode => mode.id === modeId);
    if (index < 0) return;
    const draft = kind === 'edit' ? updateBankModes(initialDraft, { type: 'open', id: index + 1 }) : initialDraft;
    if (kind === 'edit' && !draft.editor) return;
    updateSheet({ ...displayed, key: nextKey.current++, kind, modeId, draft });
    tap();
  }
  function changeMode(displayed: Sheet, action: Extract<BankModeAction, { type: 'name' | 'kind' }>) {
    const currentSheetDraft = sheetRef.current;
    if (!currentSheetDraft || currentSheetDraft.key !== displayed.key ||
        (currentSheetDraft.kind !== 'add' && currentSheetDraft.kind !== 'edit') || !currentSheet(currentSheetDraft)) return;
    const draft = updateBankModes(currentSheetDraft.draft, action);
    if (draft === currentSheetDraft.draft) return;
    updateSheet({ ...currentSheetDraft, draft });
    if (action.type === 'kind') tap();
  }
  function editorAction(displayed: Sheet): SavedModeAction | null {
    const draft = displayed.draft.editor;
    if (!draft || !bankModeAvailability(displayed.draft).canApply) return null;
    if (displayed.kind === 'add') return { kind: 'add', name: draft.name, modeKind: draft.kind };
    if (displayed.kind === 'edit' && displayed.modeId) return { kind: 'edit', modeId: displayed.modeId, name: draft.name, modeKind: draft.kind };
    return null;
  }
  async function confirmMode(displayed: Sheet, action: SavedModeAction) {
    if (!binding || !currentSheet(displayed) || !binding.modeIntent(displayed.verified, action)) return;
    const admittedBinding = binding;
    const token = {}, epoch = focus;
    // Latch before synchronous publication; the binding checks the exact
    // captured read and only emits feedback after owner admission.
    const selected = () => sheetRef.current === displayed && liveRead() && (!submitting.current || submitting.current === token);
    submitting.current = token;
    setSubmitting(true);
    const completionCurrent = () => mounted.current && hostCurrent() && focusRef.current === epoch &&
      navigation.isFocused() && isSceneCurrent() && admittedBinding.ownerCurrent() &&
      currencyCurrent() && currency.getSnapshot().preferences === displayed.preferences;
    try {
      const operation = binding.dispatchMode(displayed.verified, action, selected, tap);
      if (!operation) {
        if (completionCurrent()) setNotice('The account changed or is no longer eligible. Select it again.');
        return;
      }
      updateSheet(null);
      Keyboard.dismiss();
      const handled = await operation;
      if (!completionCurrent()) return;
      const now = binding.getSnapshot(), result = now.bankManagement;
      if (!handled) setNotice('The account changed or is no longer eligible. Select it again.');
      else if (now.status !== 'ready' || now.recovery || now.bankRecovery || result?.status !== 'settled' || result.outcome === 'uncertain')
        setNotice('The change could not be verified. Check recovery on Account; do not repeat the change automatically.');
      else if (result.outcome === 'updated') setNotice(action.kind === 'add' ? 'Payment mode added.' : action.kind === 'edit' ? 'Payment mode updated.' : 'Payment mode deleted.');
      else if (result.outcome === 'unchanged') setNotice('Payment mode unchanged.');
      else if (result.outcome === 'replayed') setNotice('This change was already recorded. Account history refreshed.');
      else setNotice('The payment mode change was blocked. Select the account again.');
    } catch {
      if (completionCurrent()) setNotice('The change could not be verified. Check recovery on Account.');
    } finally {
      if (submitting.current === token) {
        submitting.current = null;
        if (mounted.current) {
          setSubmitting(false);
          if (focusRef.current === epoch && sheetRef.current === displayed) updateSheet(null);
        }
      }
    }
  }
  usePreventRemove(paymentSheet !== null || isSubmitting || month.picker !== null, () => {
    if (!submitting.current && month.isOpen()) month.close();
    else if (paymentSheet) closePaymentSheet(paymentSheet);
  });
  const editor = paymentSheet && (paymentSheet.kind === 'add' || paymentSheet.kind === 'edit') ? paymentSheet.draft.editor : null;
  const action = paymentSheet ? editorAction(paymentSheet) : null;
  const modeEditor = editor && paymentSheet ? {
    title: paymentSheet.kind === 'edit' ? 'Edit Payment Mode' : 'Add Payment Mode', name: editor.name,
    disabled: isSubmitting, canApply: !isSubmitting && action !== null && !!binding?.modeIntent(paymentSheet.verified, action),
    choices: BANK_MODE_TYPES.map(({ kind, label, limit }) => ({ kind, label, limit, selected: editor.kind === kind,
      disabled: isSubmitting || !bankModeAvailability(paymentSheet.draft).availableTypes.includes(kind),
      onSelect: () => changeMode(paymentSheet, { type: 'kind', key: editor.key, value: kind }) })),
    onName: (value: string) => changeMode(paymentSheet, { type: 'name', key: editor.key, value }),
    onApply: () => { if (action) void confirmMode(paymentSheet, action); },
  } : null;
  const deleteMode = paymentSheet?.kind === 'delete' ? bankItems.find(mode => mode.id === paymentSheet.modeId) : null;
  const deleteConfirmation = deleteMode && paymentSheet ? {
    name: deleteMode.name, canConfirm: !isSubmitting && !!binding?.modeIntent(paymentSheet.verified, { kind: 'delete', modeId: deleteMode.id }),
    onConfirm: () => { void confirmMode(paymentSheet, { kind: 'delete', modeId: deleteMode.id }); },
  } : null;
  const savedModeActions = paymentSheet?.kind === 'list' && writableTarget && !isSubmitting ? {
    onEdit: (id: string) => openModeAction(paymentSheet, 'edit', id),
    onDelete: (id: string) => openModeAction(paymentSheet, 'delete', id),
  } : null;

  return { model, ...billing, monthPicker: model ? month.picker : null,
    monthAction: { label: month.label, accessibilityLabel: 'Choose summary month, ' + month.fullLabel,
      disabled: !model || !verified || processing || paymentSheet !== null || month.picker !== null, onPress: month.open },
    selectCycle: (value: Parameters<typeof billing.selectCycle>[0]) => { if (liveRead() && !submitting.current) billing.selectCycle(value); },
    processing, sheetScope: scope && display && binding?.ownerCurrent() ? [binding, scope, preferences] : null,
    paymentModes, paymentSheet: paymentSheet?.kind ?? null, canAddPaymentMode, modeEditor, reduceMotion,
    savedModeActions, deleteConfirmation, modeWritesAvailable: writableTarget !== null, isSubmitting, notice,
    onOpenPaymentModes: () => openPaymentSheet('list'), onAddPaymentMode: () => openPaymentSheet('add'),
    onDismissPaymentSheet: () => closePaymentSheet(paymentSheet), onPressDismissPaymentSheet: pressDismissPaymentSheet,
    message: 'Synthetic test storage only. Do not enter real financial data. ' + message,
    onRetry: retryable ? retryHistory : undefined,
    onBack: () => {
      if (submitting.current || !focused()) return;
      if (month.isOpen()) { month.close(); return; }
      if (sheetRef.current) { closePaymentSheet(sheetRef.current); return; }
      gate.current.open(() => live.current.onExit(initial.entry), () => {});
    },
  };
}
