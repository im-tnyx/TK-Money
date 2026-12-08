import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Keyboard } from 'react-native';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useSyntheticAccountsRoot } from '../../platform/accounts/accounts-provider';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { createSettingsNavigationGate } from '../settings/settings-navigation';
import { buildAccountDetail, parseAccountDetailTarget, type AccountDetailModel } from './account-detail-model';
import { formatAccountAmount } from './account-overview';
import { sampleAccountHistory } from './account-overview-preview';
import { BANK_MODE_TYPES, bankModeAvailability, createBankModeState, updateBankModes, type BankModeAction, type BankModeState } from './bank-payment-mode-draft';
import type { AccountHistory, SharedAccountHistory } from './application/account-history';

type ReadState = Readonly<{ accountId: string; retry: number; revision: number; status: 'loading' | 'missing' | 'error' | 'ready'; history: SharedAccountHistory | null }>;

type PaymentSheet = Readonly<{ accountId: string; retry: number; revision: number; kind: 'list' | 'add'; draft: BankModeState }>;

export function useAccountDetail() {
  const { accountId: idParam, source: sourceParam } = useLocalSearchParams();
  const target = parseAccountDetailTarget(idParam, sourceParam);
  const accountId = target?.accountId;
  const source = target?.source;
  const router = useRouter();
  const { tap } = useHapticFeedback();
  const gate = useRef(createSettingsNavigationGate());
  const { root, snapshot, synthetic } = useSyntheticAccountsRoot();
  const readHistory = root?.readHistory;
  const { preferences } = useCurrencyPreferences();
  const [read, setRead] = useState<ReadState | null>(null);
  const [retry, setRetry] = useState(0);
  const [requestedSheet, setRequestedSheet] = useState<PaymentSheet | null>(null);
  const reduceMotion = useReduceMotion();
  const rootStatus = !snapshot ? 'blocked' : snapshot.status === 'shared'
    ? snapshot.value.status === 'ready' && !snapshot.value.recovery ? 'ready' : 'recovering' : snapshot.status;
  const revision = snapshot?.status === 'shared' ? snapshot.value.revision : -1;
  useFocusEffect(useCallback(() => {
    gate.current.reset();
    return () => { setRequestedSheet(null); Keyboard.dismiss(); };
  }, []));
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
  let model: AccountDetailModel | null = null;
  let message = 'Account is unavailable.';
  let onRetry: (() => void) | undefined;
  function retryHistory() { tap(); setRetry(value => value + 1); }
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
    if (target && history) model = buildAccountDetail(target.accountId, history, money => formatAccountAmount(money, preferences));
  } catch {
    model = null; message = 'Transaction history could not be verified.';
    if (target?.source === 'saved' && rootStatus === 'ready') onRetry = retryHistory;
  }
  const paymentModes = model && target?.source === 'saved' && rootStatus === 'ready' && current?.history?.account.type === 'bank'
    ? current.history.paymentModes.map(mode => ({ id: mode.id, name: mode.name, kind: mode.kind, label: BANK_MODE_TYPES.find(choice => choice.kind === mode.kind)!.label })) : null;
  // Saved Bank metadata is read-only at C3e. Reuse the transient editor without
  // admitting an Apply command or showing draft rows as persisted payment modes.
  const bankItems = paymentModes !== null && current?.history ? current.history.paymentModes : [];
  const initialDraft: BankModeState = { ...createBankModeState(),
    items: bankItems.map((mode, index) => ({ id: index + 1, name: mode.name, kind: mode.kind })), nextId: bankItems.length + 1 };
  const canAddPaymentMode = paymentModes !== null && bankModeAvailability(initialDraft).canAdd;
  const paymentSheet = paymentModes !== null && requestedSheet?.accountId === accountId && requestedSheet?.retry === retry && requestedSheet?.revision === revision ? requestedSheet : null;
  function openPaymentSheet(kind: PaymentSheet['kind']) {
    if (!accountId || paymentModes === null || paymentSheet !== null || (kind === 'add' && !canAddPaymentMode)) return;
    const draft = kind === 'add' ? updateBankModes(initialDraft, { type: 'open' }) : initialDraft;
    tap();
    setRequestedSheet(previous => previous?.accountId === accountId && previous.retry === retry && previous.revision === revision
      ? previous : { accountId, retry, revision, kind, draft });
  }
  function closePaymentSheet() { Keyboard.dismiss(); setRequestedSheet(null); }
  function pressDismissPaymentSheet() {
    if (!paymentSheet) return;
    tap();
    closePaymentSheet();
  }
  const editor = paymentSheet?.kind === 'add' ? paymentSheet.draft.editor : null;
  function changeMode(action: BankModeAction) {
    if (!paymentSheet || paymentSheet.kind !== 'add') return;
    setRequestedSheet(previous => previous && previous.accountId === paymentSheet.accountId && previous.retry === paymentSheet.retry && previous.revision === paymentSheet.revision && previous.kind === 'add'
      ? { ...previous, draft: updateBankModes(previous.draft, action) } : previous);
  }
  const modeEditor = editor && paymentSheet ? {
    title: 'Add Payment Mode', name: editor.name, disabled: false, canApply: false,
    choices: BANK_MODE_TYPES.map(({ kind, label, limit }) => ({ kind, label, limit, selected: editor.kind === kind,
      disabled: !bankModeAvailability(paymentSheet.draft).availableTypes.includes(kind),
      onSelect: () => {
        if (kind === editor.kind || !bankModeAvailability(paymentSheet.draft).availableTypes.includes(kind)) return;
        tap();
        changeMode({ type: 'kind', key: editor.key, value: kind });
      } })),
    onName: (value: string) => changeMode({ type: 'name', key: editor.key, value }),
    onApply: () => {}, // No saved Bank mode write contract at this checkpoint.
  } : null;
  if (synthetic) message = 'Synthetic test storage only. ' + message;
  return { model, paymentModes, paymentSheet: paymentSheet?.kind ?? null, canAddPaymentMode, modeEditor, reduceMotion,
    onOpenPaymentModes: () => openPaymentSheet('list'), onAddPaymentMode: () => openPaymentSheet('add'), onDismissPaymentSheet: closePaymentSheet,
    onPressDismissPaymentSheet: pressDismissPaymentSheet,
    message, onRetry, onBack: () => { gate.current.open(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/account');
  }, () => {}); } };
}
