import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import type { buildIntegratedAccountOverviewPresentation } from './integrated-account-overview-presentation';
import type { useIntegratedAccountDetail } from './use-integrated-account-detail';
import { buildAccountDetail, type AccountDetailModel } from './account-detail-model';
import { useAccountDetailMonth } from './use-account-detail-month';
import { useAccountDetailBilling } from './use-account-detail-billing';
import { formatAccountAmount, type AccountOverview } from './account-overview';
import type { SharedAccountHistory } from './application/account-history';
import type { V9Runtime } from './application/loan-confirmation-interaction';
import type { V10Runtime } from './application/investment-confirmation-interaction';
type ReadRuntime = V9Runtime | V10Runtime;

type Selection = Readonly<{ id: string; view: ReturnType<ReadRuntime['getSnapshot']> }>;
type ReadResult = Readonly<{ selection: Selection; history: SharedAccountHistory | null; failed: boolean }>;
const warning = 'Isolated synthetic read only. Do not enter real financial data.';
const noop = () => {};
type ReadPresentation = Readonly<{ kind: 'detail'; props: ReturnType<typeof useIntegratedAccountDetail> }> |
  Readonly<{ kind: 'list'; props: ReturnType<typeof buildIntegratedAccountOverviewPresentation> }>;

/** Explicit injected test composition. Reuse existing screens, no new
 * navigation route, native opener, account writer or provider activation.
 * The caller owns the initialized exclusive V9 or V10 runtime and recovery. */
export function useIsolatedV9AccountRead(runtime: ReadRuntime): ReadPresentation {
  const initial = useRef(runtime);
  if (initial.current !== runtime) throw new Error('Account read owner changed');
  const view = useSyncExternalStore<ReturnType<ReadRuntime['getSnapshot']>>(runtime.subscribe, runtime.getSnapshot, runtime.getSnapshot);
  const { preferences, isReady, hasReadError } = useCurrencyPreferences();
  const { tap } = useHapticFeedback();
  const reduceMotion = useReduceMotion();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [read, setRead] = useState<ReadResult | null>(null);
  const currencyReady = isReady && !hasReadError;
  let model: AccountDetailModel | null = null;
  const month = useAccountDetailMonth(selection, selection && read?.selection === selection && !read.failed ? read.history : null,
    () => !!model && !!selection && selection.view === view && runtime.getSnapshot() === view && currencyReady && read?.selection === selection && !read.failed && !!read.history, reduceMotion);
  useEffect(() => {
    if (!selection || selection.view !== view || runtime.getSnapshot() !== view) return;
    let active = true;
    void runtime.readHistory(selection.id, view.revision).then(history => {
      if (active && runtime.getSnapshot() === view) setRead({ selection, history, failed: false });
    }, () => {
      if (active && runtime.getSnapshot() === view) setRead({ selection, history: null, failed: true });
    });
    return () => { active = false; };
  }, [runtime, selection, view]);

  let message = 'Loading verified history...';
  const current = selection !== null && selection.view === view && runtime.getSnapshot() === view;
  let retryable = false;
  if (selection) {
    if (!current) message = 'Account changed. Return to Account and select it again.';
    else if (!currencyReady) message = 'Currency preferences unavailable.';
    else if (read?.selection === selection) {
      try {
        if (read.failed) throw new Error('History unavailable');
        if (read.history) {
          model = buildAccountDetail(selection.id, read.history, money => formatAccountAmount(money, preferences), month.month);
          message = model.investment ? 'Recorded opening position only. Not a contribution, funding transaction or market valuation.' : 'Posted movements only. Loan schedule is shown separately.';
        } else message = 'Account not found or inactive.';
      } catch { message = 'Account history could not be verified.'; retryable = true; }
    }
  }
  const { presentation: billing, resetSelection: resetBillingSelection } = useAccountDetailBilling(model);
  if (selection) {
    return { kind: 'detail', props: { model, ...billing, monthPicker: model ? month.picker : null,
      processing: false, sheetScope: model && current && currencyReady ? [runtime, selection, preferences] : null,
      monthAction: { label: month.label, accessibilityLabel: 'Choose summary month, ' + month.fullLabel,
        disabled: !model || month.picker !== null, onPress: month.open }, paymentModes: null, paymentSheet: null, canAddPaymentMode: false,
      modeEditor: null, savedModeActions: null, deleteConfirmation: null, modeWritesAvailable: false, isSubmitting: false,
      notice: null, reduceMotion, onOpenPaymentModes: noop, onAddPaymentMode: noop,
      onDismissPaymentSheet: noop, onPressDismissPaymentSheet: noop, message: warning + ' ' + message,
      onRetry: retryable && current ? () => { if (runtime.getSnapshot() === view) { tap(); setSelection({ ...selection }); } } : undefined,
      onBack: () => { if (month.isOpen()) { month.close(); return; } tap(); resetBillingSelection(); setSelection(null); },
    } };

  }

  let overview: AccountOverview | null = null;
  try { if (currencyReady && runtime.getSnapshot() === view) overview = runtime.getOverview(preferences); } catch { /* fail closed */ }
  const ready = view.status === 'ready' && !view.busy && !view.recovery && !view.bankRecovery && !view.editor;
  return { kind: 'list', props: { onAdd: noop, addDisabled: true, overview,
    message: overview ? null : 'Verified accounts unavailable. Resolve storage or recovery in the owner.',
    footerNotice: warning, refreshing: false, refreshLabel: 'Refresh accounts',
    onRefresh: ready ? () => { if (runtime.getSnapshot() === view) { tap(); void runtime.refresh().catch(() => {}); } } : undefined,
    onPullRefresh: undefined, recovery: undefined,
    onOpenAccount: id => {
      if (!ready || runtime.getSnapshot() !== view || !overview?.groups.some(group => group.rows.some(row => row.id === id))) return;
      tap(); setSelection(Object.freeze({ id, view }));
    },
  } };
}
