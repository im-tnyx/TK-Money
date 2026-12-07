import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect, usePreventRemove, useRouter } from 'expo-router';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { CURRENCY_CATALOG, currencyInfo, MAX_SUB_CURRENCIES, type CurrencyCode } from '../../shared/currency/currency-catalog';
import { formatCurrencyPreview } from '../../shared/currency/currency-formatter';
import { CURRENCY_POSITION_OPTIONS as positions, DECIMAL_POINT_OPTIONS as decimals, NUMBER_FORMAT_OPTIONS as groupings, getAvailableSubCurrencies, resolveNumberGrouping, savedSubCode, subCurrencyDisplay, type CurrencyAction, type CurrencyDisplayPreferences, type CurrencyPreferences } from '../../shared/currency/currency-preference';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { createSettingsNavigationGate } from '../settings/settings-navigation';
import type { CurrencyDisplayRow } from './currency-display-settings';
import type { CurrencySheetOption, CurrencySheetProps } from './currency-option-sheet';

type Mode = 'main' | 'sub' | 'detail';
type Picker = 'change' | 'add' | 'position' | 'decimals' | 'grouping';
type Sheet = { kind: Picker } | { kind: 'confirm-main' | 'confirm-remove'; code: CurrencyCode; expected: CurrencyPreferences };

export function useCurrencySettings(mode: Mode, routeCode?: unknown) {
  const router = useRouter();
  const { tap } = useHapticFeedback();
  const state = useCurrencyPreferences();
  const { preferences, isReady, isSaving, hasReadError } = state;
  // Keep the last presentation during the native modal's exit transition.
  // Only active controls can dismiss, select or prevent navigation.
  const [sheetState, setSheetState] = useState<{ active: Sheet | null; last: Sheet | null }>({ active: null, last: null });
  const activeSheet = sheetState.active;
  const presentedSheet = activeSheet ?? sheetState.last;
  const setActiveSheet = useCallback((next: Sheet | null) => {
    setSheetState((current) => current.active === next ? current : { active: next, last: next ?? current.last });
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [removingCode, setRemovingCode] = useState<CurrencyCode | null>(null);
  const [returnAfterRemove, setReturnAfterRemove] = useState(false);
  const pending = useRef(false);
  const focused = useRef(false);
  const gate = useRef(createSettingsNavigationGate());
  const detailCode = savedSubCode(routeCode, preferences);
  const code = mode === 'main' ? preferences.mainCode : mode === 'detail' ? detailCode : null;
  const display = code ? (mode === 'main' ? preferences.mainDisplay : subCurrencyDisplay(preferences, code)) : null;
  const disabled = !isReady || hasReadError || isSaving;
  const availableSubCurrencies = getAvailableSubCurrencies(preferences);
  const canAdd = !disabled && availableSubCurrencies.length > 0;
  const subCurrencyLimitMessage = preferences.subCodes.length > MAX_SUB_CURRENCIES
    ? 'Only the first ' + MAX_SUB_CURRENCIES + ' Sub Currencies are available in Add Account. Remove a Sub Currency to meet the new limit.'
    : 'Maximum ' + MAX_SUB_CURRENCIES + ' Sub Currencies can be added.';
  const goBackRoute = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace(mode === 'detail' ? '/(tabs)/more/currency-sub' : '/(tabs)/more');
  }, [router, mode]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    gate.current.reset();
    return () => { focused.current = false; setActiveSheet(null); setError(null); };
  }, []));
  usePreventRemove(activeSheet !== null || isSaving, () => {
    if (!isSaving && !pending.current) setActiveSheet(null);
  });
  useEffect(() => {
    if (returnAfterRemove && !isSaving && activeSheet === null) {
      setReturnAfterRemove(false);
      if (focused.current) goBackRoute();
    }
  }, [returnAfterRemove, isSaving, activeSheet, goBackRoute]);

  function dismiss() {
    if (!pending.current && !isSaving) { setActiveSheet(null); setError(null); }
  }
  function open(kind: Picker, haptic = true) {
    if (activeSheet !== null || disabled || pending.current || (kind === 'add' && !canAdd)) return;
    setError(null);
    setActiveSheet({ kind });
    if (haptic) tap();
  }
  function goBack() {
    if (activeSheet) dismiss();
    else if (!isSaving && !pending.current) goBackRoute();
  }
  async function save(action: CurrencyAction, expected = preferences) {
    if (disabled || pending.current) return;
    pending.current = true;
    setError(null);
    try {
      const saved = await state.commit(action, expected);
      if (!focused.current) return;
      if (saved) {
        setActiveSheet(null);
        if (action.type === 'remove' && mode === 'detail') setReturnAfterRemove(true);
      } else setError('Couldn’t save this selection. Your previous settings are unchanged. Try again.');
    } catch {
      if (focused.current) setError('This selection is no longer available. Close and reopen the options.');
    } finally { pending.current = false; }
  }
  function chooseMain(next: CurrencyCode) {
    if (disabled || pending.current) return;
    tap();
    if (next === preferences.mainCode) { dismiss(); return; }
    if (preferences.subCodes.includes(next)) {
      setActiveSheet({ kind: 'confirm-main', code: next, expected: preferences });
    } else void save({ type: 'main', code: next });
  }
  function chooseDisplay(patch: Partial<CurrencyDisplayPreferences>, unchanged: boolean) {
    if (!code || disabled || pending.current) return;
    tap();
    if (unchanged) { dismiss(); return; }
    void save({ type: 'display', target: mode === 'main' ? 'main' : code, patch });
  }
  // An explicit list Delete or completed long swipe authorizes removal of a display preference.
  // The detail toolbar retains its separate confirmation. Both use the guarded committed snapshot.
  function requestRemove(selected: unknown, haptic = false, expected = preferences): boolean {
    if ((mode !== 'sub' && mode !== 'detail') || !focused.current || activeSheet !== null || disabled || pending.current) return false;
    if (state.getSnapshot().preferences !== expected) return false;
    const target = savedSubCode(selected, expected);
    if (!target || (mode === 'detail' && target !== detailCode)) return false;
    setError(null);
    if (mode === 'sub') {
      setRemovingCode(target);
      if (haptic) tap();
      void save({ type: 'remove', code: target, confirmed: true }, expected).finally(() => setRemovingCode(null));
      return true;
    }
    setActiveSheet({ kind: 'confirm-remove', code: target, expected });
    if (haptic) tap();
    return true;
  }
  function remove() { requestRemove(detailCode); }
  const decimal = display && code ? (display.decimalDigits === 'currency' ? currencyInfo(code).minorDigits : display.decimalDigits) : 2;
  const grouping = code && display ? resolveNumberGrouping(code, display.grouping) : null;
  const rows: CurrencyDisplayRow[] = display ? [
    { key: 'position', label: 'Currency Position', value: positions.find((option) => option.value === display.position)!.label, onPress: () => open('position') },
    { key: 'decimals', label: 'Decimal Point', value: decimals.find((option) => option.value === decimal)!.label, onPress: () => open('decimals') },
    { key: 'grouping', label: 'Number Format', value: groupings.find((option) => option.value === grouping)!.label, onPress: () => open('grouping') },
  ] : [];
  let sheet: CurrencySheetProps | null = null;
  if (presentedSheet) {
    let title = '';
    let description: string | undefined;
    let confirmation = false;
    let options: CurrencySheetOption[] = [];
    const kind = presentedSheet.kind;
    if (kind === 'change') {
      title = 'Main Currency';
      options = CURRENCY_CATALOG.map((item) => ({ key: item.code, label: item.code + ' · ' + item.name, selected: item.code === preferences.mainCode, onPress: () => chooseMain(item.code) }));
    } else if (kind === 'add') {
      title = 'Add Sub Currency';
      options = availableSubCurrencies.map((item) => ({
        key: item.code, label: item.code + ' · ' + item.name, selected: false, onPress: () => { tap(); void save({ type: 'add', code: item.code }); },
      }));
    } else if (kind === 'position' && display) {
      title = 'Currency Position';
      options = positions.map(({ value, label }) => ({ key: value, label, selected: display.position === value, onPress: () => chooseDisplay({ position: value }, display.position === value) }));
    } else if (kind === 'decimals' && display) {
      title = 'Decimal Point';
      options = decimals.map(({ value, label }) => ({ key: String(value), label, selected: decimal === value, onPress: () => chooseDisplay({ decimalDigits: value }, display.decimalDigits === value || decimal === value) }));
    } else if (kind === 'grouping' && code && display) {
      title = 'Number Format';
      options = groupings.map(({ value, label }) => ({
        key: value,
        label: label + ' (' + formatCurrencyPreview(code, { position: 'none', decimalDigits: 0, grouping: value }, 1_000_000) + ')',
        selected: grouping === value,
        onPress: () => chooseDisplay({ grouping: value }, display.grouping === value),
      }));
    } else if (presentedSheet.kind === 'confirm-main' || presentedSheet.kind === 'confirm-remove') {
      confirmation = true;
      const { code: selected, expected } = presentedSheet;
      const promotion = presentedSheet.kind === 'confirm-main';
      title = promotion ? 'Change Main Currency?' : 'Remove Currency?';
      description = promotion ? selected + ' will become your Main Currency and be removed from Sub Currencies. Other Sub Currency settings will be kept.'
        : 'Remove ' + selected + ' and its display settings? Other currencies will not be affected.';
      options = [{ key: 'confirm', label: promotion ? 'Change Main Currency' : 'Remove Currency', onPress: () => {
        tap(); void save(promotion ? { type: 'main', code: selected, confirmedCollision: true } : { type: 'remove', code: selected, confirmed: true }, expected);
      } }];
    }
    sheet = { visible: activeSheet !== null, title, description, options, confirmation, error, isSaving,
      onDismiss: dismiss, onPressDismiss: () => { if (!pending.current && !isSaving) { tap(); dismiss(); } } };
  }
  const currentMain = currencyInfo(preferences.mainCode);
  const subCurrencies = preferences.subCodes.map((item) => {
    const info = currencyInfo(item);
    return { ...info, onPress: () => { if (!disabled && !pending.current) gate.current.open(() => router.push({ pathname: '/(tabs)/more/currency-detail', params: { code: item } }), tap); } };
  });
  return {
    sheet,
    requestRemove,
    removingCode,
    screenProps: {
      removeError: mode === 'sub' && activeSheet === null && !state.hasSaveError ? error : null,
      status: { isReady, isSaving, hasReadError, hasSaveError: state.hasSaveError, recovered: state.recovered, retryRead: () => { tap(); void state.retryRead(); } },
      isReady, disabled, goBack, canAdd, subCurrencyLimitMessage, currentMain, subCurrencies, rows, active: activeSheet?.kind ?? null,
      label: code ? code + ' · ' + currencyInfo(code).name : '',
      preview: code && display ? formatCurrencyPreview(code, display) : '',
      title: mode === 'detail' ? (detailCode ? detailCode + ' Details' : 'Sub Currency Details') : mode === 'main' ? 'Main Currency' : 'Sub Currency',
      detailCode, onChange: () => open('change', false), onAdd: () => open('add', false), onRemove: remove,
    },
  };
}
