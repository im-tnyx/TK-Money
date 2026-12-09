import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Keyboard } from 'react-native';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { currencyInfo } from '../../shared/currency/currency-catalog';
import { createCreditCardOpeningEditor } from './application/credit-card-opening-editor';
import type { CreditCardFormContext } from './application/shared-v6-account-form';
import type { createSharedV6AccountRuntime } from './application/shared-v6-account-runtime';
import type { CreditCardOpeningFieldsProps } from './credit-card-opening-fields';

type Runtime = ReturnType<typeof createSharedV6AccountRuntime>;

/** Isolated host adapter only. The parent owns one injected runtime and its
 * setup reducer; pass a live focus/overlay/queued-edit-aware readContext.
 * Do not call the legacy native provider or mount a second owner. The host
 * must use blocksEdits for every base-form action and route-close admission.
 * A changed runtime requires a new host after releasing the previous owner. */
export function useIsolatedV6CreditCardEditor(runtime: Runtime, rendered: CreditCardFormContext,
    readContext: () => CreditCardFormContext, clock: () => Date = () => new Date()) {
  const { tap } = useHapticFeedback();
  const live = useRef(readContext);
  useLayoutEffect(() => { live.current = readContext; }, [readContext]);
  const [owner] = useState(() => ({
    runtime,
    binding: createCreditCardOpeningEditor(runtime, () => live.current(), clock),
  }));
  const { binding } = owner;
  const enabled = __DEV__ && runtime === owner.runtime;
  useLayoutEffect(() => {
    if (!enabled) return;
    binding.activate();
    return () => binding.deactivate();
  }, [binding, enabled]);
  useLayoutEffect(() => { if (enabled) binding.synchronize(); });
  const draft = useSyncExternalStore(binding.subscribe, binding.getSnapshot, binding.getSnapshot);
  const snapshot = useSyncExternalStore(owner.runtime.subscribe, owner.runtime.getSnapshot, owner.runtime.getSnapshot);
  const view = binding.view(rendered, draft, snapshot);
  const currencyCode = rendered.draft?.currency;
  const openingConfirmation: CreditCardOpeningFieldsProps | null = enabled && rendered.group === 'credit-card' && currencyCode ? {
    currencyCode, currencySymbol: currencyInfo(currencyCode).symbol, moneyInputKey: view.inputKey,
    debt: view.debt, rejected: view.rejected, confirmed: view.confirmed,
    disabled: view.disabled, canConfirm: view.canConfirm,
    onDebt: value => { binding.edit(view, value); },
    onConfirm: () => { if (binding.confirm(view)) { Keyboard.dismiss(); tap(); } },
  } : null;
  let detail = 'Enter and confirm the independent opening debt and available limit.';
  if (snapshot.recovery || snapshot.bankRecovery) detail = 'Resolve pending recovery on Account before saving.';
  switch (view.editorStatus) {
    case 'preparing': case 'saving': detail = 'Saving synthetic account. Keep this screen open.'; break;
    case 'refreshing': detail = 'Account saved. Refreshing the account list.'; break;
    case 'saved': detail = 'Account saved. Use Close to return to Account.'; break;
    case 'saved-refresh-failed': detail = 'Account saved. Retry only the list refresh, or use Close for Account recovery.'; break;
    case 'recovery-required': detail = 'Save requires reconciliation. Use Close for Account recovery; do not submit another Save.'; break;
    case 'invalid': detail = 'Check the current account draft and confirmation before saving.'; break;
    default:
      if (!snapshot.recovery && !snapshot.bankRecovery && snapshot.status !== 'ready') detail = 'Initialize isolated synthetic V6 storage first.';
  }
  return {
    openingConfirmation,
    saveAction: { label: 'Save', icon: 'save' as const, accessibilityLabel: 'Save Account',
      disabled: !enabled || !view.canSave, onPress: () => {
        if (!enabled || !view.canSave) return;
        // The binding independently checks the exact live form and lease.
        Keyboard.dismiss(); void binding.save(view);
      } },
    locked: view.locked || !enabled, running: view.running,
    blocksEdits: () => !enabled || binding.blocksEdits(),
    isRunning: binding.isRunning, isSaved: binding.isSaved,
    message: enabled ? 'Synthetic test storage only. Do not enter real financial data. ' + detail : null,
    onRetryRefresh: enabled && view.canRetryRefresh ? () => { void binding.retryRefresh(view); } : undefined,
  };
}
