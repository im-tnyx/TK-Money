import { useRef, useState } from 'react';
import { usePreventRemove, useRouter } from 'expo-router';
import { Keyboard } from 'react-native';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { currencyInfo } from '../../shared/currency/currency-catalog';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { ACCOUNT_GROUPS, accountCurrencies, createAccountSetupSession, reconcileAccountSetup, updateAccountSetup, type AccountSetupAction } from './account-setup-session';

export function useAddAccount() {
  const router = useRouter();
  const { tap } = useHapticFeedback();
  const reduceMotion = useReduceMotion();
  const { preferences, isReady, hasReadError, retryRead } = useCurrencyPreferences();
  const available = isReady && !hasReadError;
  const [session, setSession] = useState(createAccountSetupSession);
  const closing = useRef(false);

  // Persist the reconciled transient draft immediately, so re-adding a removed unit cannot restore stale amounts.
  const current = available ? reconcileAccountSetup(session, preferences) : session;
  if (current !== session) setSession(current);

  function dispatch(action: AccountSetupAction) {
    setSession((previous) => updateAccountSetup(previous, action, available ? preferences : null));
  }

  function dismissPicker() { dispatch({ type: 'picker.close' }); }
  usePreventRemove(current.pickerOpen, dismissPicker);

  function close() {
    if (current.pickerOpen) { dismissPicker(); return; }
    if (closing.current) return;
    closing.current = true;
    Keyboard.dismiss();
    try {
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/account');
    } catch (error) {
      closing.current = false;
      throw error;
    }
  }

  const group = current.group;
  const draft = group === null ? undefined : current.drafts[group];
  const codes = available ? accountCurrencies(preferences) : [];
  const status = hasReadError ? 'Currency settings unavailable.' : !isReady ? 'Loading currency settings…' : null;

  return {
    groupLabel: ACCOUNT_GROUPS.find((choice) => choice.id === group)?.label ?? 'Choose Account Group',
    pickerOpen: current.pickerOpen,
    reduceMotion,
    status,
    onRetry: hasReadError ? () => { void retryRead(); } : undefined,
    onOpenPicker: () => { Keyboard.dismiss(); tap(); dispatch({ type: 'picker.open' }); },
    onDismissPicker: dismissPicker,
    onClose: close,
    saveAction: { label: 'Save', icon: 'save' as const, accessibilityLabel: 'Save Account', disabled: true, onPress: () => {} },
    choices: ACCOUNT_GROUPS.map((choice) => ({
      id: choice.id,
      label: choice.label,
      detail: choice.detail,
      selected: choice.id === group,
      disabled: !choice.enabled || !available,
      unavailable: !choice.enabled,
      onSelect: () => {
        if (!choice.enabled || !available) return;
        tap();
        dispatch({ type: 'group.select', group: choice.id });
      },
    })),
    form: group !== null && draft ? {
      name: draft.name,
      openingAmount: draft.openingAmount,
      currencySymbol: currencyInfo(draft.currency).symbol,
      currencyCode: draft.currency,
      disabled: !available,
      currencyChoices: codes.length > 1 ? codes.map((code) => ({
        code, symbol: currencyInfo(code).symbol, selected: code === draft.currency,
        onSelect: () => {
          if (code !== draft.currency) { tap(); dispatch({ type: 'currency', group, value: code }); }
        },
      })) : [],
      onName: (value: string) => dispatch({ type: 'name', group, value }),
      onAmount: (value: string) => dispatch({ type: 'amount', group, value }),
    } : null,
  };
}
