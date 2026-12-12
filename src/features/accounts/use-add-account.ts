import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFocusEffect, useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { Keyboard } from 'react-native';
import type { NativePopupAnchor } from '../../shared/ui/use-anchored-popup';
import { useScenePresentationReady } from '../../shared/ui/use-scene-presentation-ready';
import { useAmountKeypad } from '../../shared/ui/use-amount-keypad';
import type { AmountKeypadSaveApplication } from '../../shared/ui/amount-keypad-session';
import { prepareAccountKeypadAmount, isAccountAmountSaveRender } from './account-amount-save';
import type { CalculatorKey } from '../../domain/money/calculator';
import { accountEditorInteraction, requestAccountEditorClose, requestSavedAccountEditorClose, scheduleAccountEditorClose } from './account-entry-navigation';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { ACCOUNT_AMOUNT_INTEGER_DIGITS, accountAmountLimits } from '../../domain/money/amount-policy';
import { currencyInfo, type CurrencyCode } from '../../shared/currency/currency-catalog';
import { getAvailableSubCurrencies, resolveNumberGrouping, subCurrencyDisplay, type CurrencyPreferences } from '../../shared/currency/currency-preference';
import { formatAccountAmount, formatExactAccountAmount } from './account-overview';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { BANK_MODE_TYPES, bankModeAvailability, type BankModeAction, type BankModeEditorDraft } from './bank-payment-mode-draft';
import { CARD_DAY_LABELS, CARD_MONTH_DAYS, formatCardMonthDay, creditCardDraftMetrics, type CardDayField, type CardDayPicker } from './credit-card-draft';
import { daysInCalendarMonth, encodeCalendarDate, formatCalendarDate, formatCalendarDateDisplay, formatCalendarNavigationLabel, localCalendarToday, type CalendarAccountGroup, type CalendarDatePicker, type CalendarMode, type CalendarStep, type LoanDateField } from './calendar-date-draft';
import { calendarHeaderPageSpan, calendarPageIndex, calendarPagePart, calendarPeriodChoices, calendarYearRange, navigateCalendarPicker, type CalendarNavigationIntent } from './calendar-picker-navigation';
import { ACCOUNT_GROUPS, accountCurrencies, createAccountSetupSession, reconcileAccountSetup, updateAccountSetup, type AccountSetupAction, type AccountSetupSession, type CurrencyChange } from './account-setup-session';
import { useV9AccountEditor } from './use-v9-account-editor';
import { sharedV9FormContext } from './application/shared-v9-account-runtime';
import type { V9Runtime } from './application/loan-confirmation-interaction';
import type { V10Runtime } from './application/investment-confirmation-interaction';
import { sharedV10FormContext } from './application/shared-v10-account-runtime';
import type { IntegratedAddOptions } from './integrated-add-account-binding';

/** The live route supplies its admitted V10 runtime; explicit isolated V9/V10
 * fixtures may inject their owner. No default or legacy Save path. */
export function useAddAccount(v9Runtime: V9Runtime | V10Runtime | null, integrated?: IntegratedAddOptions) {
  const initialV9 = useRef(v9Runtime);
  const isolated = integrated !== undefined;
  const initialIsolated = useRef(isolated);
  if (initialIsolated.current !== isolated) throw new Error('Account editor composition changed');
  const entryCurrent = () => !integrated || integrated.isCurrent();
  if (initialV9.current !== v9Runtime) throw new Error('Account editor owner changed');
  const router = useRouter();
  const navigation = useNavigation();
  const { tap } = useHapticFeedback();
  const reduceMotion = useReduceMotion();
  const { ready: sceneReady, onSceneLayout } = useScenePresentationReady();
  const { preferences, isReady, hasReadError, retryRead, getSnapshot, isSaving, commit: commitCurrencyPreference } = useCurrencyPreferences();
  const available = isReady && !hasReadError;
  const [draftState, setDraftState] = useState(() => ({ session: createAccountSetupSession(), editRevision: 0 }));
  const { session, editRevision } = draftState;
  // Native events can queue a reducer update before React commits the new draft.
  // A Save callback must not submit the previous render in that interval.
  const latestEdit = useRef(0);
  type PendingAmountSave = Readonly<{ application: AmountKeypadSaveApplication; session: AccountSetupSession;
    before: AccountSetupSession; beforeRevision: number; editRevision: number; preferences: CurrencyPreferences;
    origin: string; focus: object; owner: typeof v9Runtime }>;
  const amountSave = useRef<PendingAmountSave | null>(null);
  const amountFocus = useRef<object | null>(null);
  const amountController = useRef<ReturnType<typeof useAmountKeypad>['controller'] | null>(null);
  const amountMounted = useRef(false);
  const [amountSavePending, setAmountSavePending] = useState(false);
  function cancelAmountSave() {
    amountSave.current = null;
    amountController.current?.cancelSave();
    if (amountMounted.current) setAmountSavePending(false);
  }
  useLayoutEffect(() => {
    amountMounted.current = true;
    return () => { amountMounted.current = false; cancelAmountSave(); };
  }, []);
  const closing = useRef(false);
  const autoCloseAttempt = useRef<string | null>(null);
  const exitToAccount = useRef(false);
  const [exitRequested, setExitRequested] = useState(false);
  const exitRoute = useRef({ navigation, router, integrated });
  useLayoutEffect(() => { exitRoute.current = { navigation, router, integrated }; });
  useFocusEffect(useCallback(() => {
    amountFocus.current = {};
    if (closing.current) {
      closing.current = false;
      setExitRequested(false);
    }
    return () => { amountFocus.current = null; cancelAmountSave(); };
  }, []));
  const [lastModeEditor, setLastModeEditor] = useState<BankModeEditorDraft | null>(null);
  const [lastCardDayPicker, setLastCardDayPicker] = useState<CardDayPicker | null>(null);
  const [lastCalendarDatePicker, setLastCalendarDatePicker] = useState<CalendarDatePicker | null>(null);
  const [lastCurrencyChange, setLastCurrencyChange] = useState<CurrencyChange | null>(null);
  // Form-local picker identity rejects delayed native callbacks.
  type SubCurrencyOrigin = Readonly<{ expected: CurrencyPreferences }>;
  const [activeSubCurrencyPicker, setActiveSubCurrencyPicker] = useState<SubCurrencyOrigin | null>(null);
  const [lastSubCurrencyPicker, setLastSubCurrencyPicker] = useState<SubCurrencyOrigin | null>(null);
  const subCurrencyOrigin = useRef<SubCurrencyOrigin | null>(null);
  const subCurrencyPending = useRef(false);
  const [subCurrencySaving, setSubCurrencySaving] = useState(false);
  const [subCurrencyError, setSubCurrencyError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    setActiveSubCurrencyPicker(null); setLastSubCurrencyPicker(null);
    setSubCurrencySaving(false); setSubCurrencyError(null);
    return () => { subCurrencyOrigin.current = null; };
  }, []));

  // Persist the reconciled transient draft immediately, so re-adding a removed unit cannot restore stale amounts.
  const current = available ? reconcileAccountSetup(session, preferences) : session;
  if (current !== session) setDraftState({ ...draftState, session: current });

  function dispatch(action: AccountSetupAction) {
    // Any intervening native/form edit retires an admitted Save continuation.
    if (amountSave.current) cancelAmountSave();
    if (closing.current || saveEditor.blocksEdits()) return;
    if (!entryCurrent()) return;
    if (subCurrencyOrigin.current || subCurrencyPending.current) return;
    if (v9Editor.hasActiveReview()) return;
    // Old native callbacks must not reconcile with their render's obsolete preferences.
    const latest = getSnapshot();
    const activePreferences = latest.isReady && !latest.hasReadError ? latest.preferences : null;
    const revision = ++latestEdit.current;
    setDraftState(({ session: previous }) => ({ session: updateAccountSetup(previous, action, activePreferences), editRevision: revision }));
  }

  const activeModeEditor = current.bankModes.editor;
  const activeCardDayPicker = current.cardDayPicker;
  const activeCalendarDatePicker = current.calendarDatePicker;
  const calendarMoveOrigin = useRef<CalendarDatePicker | null>(null);
  useLayoutEffect(() => { calendarMoveOrigin.current = activeCalendarDatePicker; }, [activeCalendarDatePicker]);
  const activeCurrencyChange = current.currencyChange;
  // Keep the last sheet body visually stable during native dismissal, with all interactions disabled.
  const presentedModeEditor = current.pickerOpen || activeCardDayPicker || activeCalendarDatePicker || activeCurrencyChange || activeSubCurrencyPicker ? null : activeModeEditor ?? lastModeEditor;
  const presentedCardDayPicker = current.pickerOpen || activeModeEditor || activeCalendarDatePicker || activeCurrencyChange || activeSubCurrencyPicker ? null : activeCardDayPicker ?? lastCardDayPicker;
  const presentedCalendarDatePicker = current.pickerOpen || activeModeEditor || activeCardDayPicker || activeCurrencyChange || activeSubCurrencyPicker ? null : activeCalendarDatePicker ?? lastCalendarDatePicker;
  const presentedCurrencyChange = current.pickerOpen || activeModeEditor || activeCardDayPicker || activeCalendarDatePicker || activeSubCurrencyPicker ? null : activeCurrencyChange ?? lastCurrencyChange;
  const presentedSubCurrencyPicker = current.pickerOpen || activeModeEditor || activeCardDayPicker || activeCalendarDatePicker || activeCurrencyChange ? null : activeSubCurrencyPicker ?? lastSubCurrencyPicker;
  if (presentedSubCurrencyPicker !== lastSubCurrencyPicker) setLastSubCurrencyPicker(presentedSubCurrencyPicker);
  if (presentedCurrencyChange !== lastCurrencyChange) setLastCurrencyChange(presentedCurrencyChange);
  if (presentedCalendarDatePicker !== lastCalendarDatePicker) setLastCalendarDatePicker(presentedCalendarDatePicker);
  if (presentedModeEditor !== lastModeEditor) setLastModeEditor(presentedModeEditor);
  if (presentedCardDayPicker !== lastCardDayPicker) setLastCardDayPicker(presentedCardDayPicker);
  // A requested sheet blocks the underlying editor even before the first Android layout settles.
  const baseSheetRequested = current.pickerOpen || activeModeEditor !== null || activeCardDayPicker !== null || activeCalendarDatePicker !== null || activeCurrencyChange !== null || activeSubCurrencyPicker !== null;
  const activeMenu = current.modeMenu;
  const menuItem = activeMenu ? current.bankModes.items.find(({ id }) => id === activeMenu.id) : undefined;
  const menuOrigin = useRef<typeof activeMenu>(null);
  const menuAnchors = useRef(new Map<number, NativePopupAnchor>());
  useLayoutEffect(() => { menuOrigin.current = activeMenu; }, [activeMenu]);
  const formOverlayBlocked = baseSheetRequested || activeMenu !== null || exitRequested;
  // The review sheet blocks native edits, but must not block its own live
  // origin validation. All other overlays still block financial admission.
  const isolatedFormContext = v9Runtime && 'version' in v9Runtime ? sharedV10FormContext : sharedV9FormContext;
  const v9Editor = useV9AccountEditor(v9Runtime,
    isolatedFormContext(current, available ? accountCurrencies(preferences) : [], editRevision, available && sceneReady && !formOverlayBlocked && entryCurrent()),
    () => {
      const latest = getSnapshot();
      const ready = latest.isReady && !latest.hasReadError;
      return isolatedFormContext(ready ? reconcileAccountSetup(current, latest.preferences) : current,
        ready ? accountCurrencies(latest.preferences) : [], editRevision,
        ready && sceneReady && !formOverlayBlocked && !subCurrencyOrigin.current && !subCurrencyPending.current && entryCurrent() && navigation.isFocused() && !closing.current && latestEdit.current === editRevision);
    }, () => navigation.isFocused() && !closing.current && !exitRequested, integrated);
  const saveEditor = v9Editor;
  if (v9Editor.reviewActive && !activeSubCurrencyPicker && lastSubCurrencyPicker !== null) setLastSubCurrencyPicker(null);
  const sheetRequested = current.pickerOpen || activeModeEditor !== null || activeCardDayPicker !== null || activeCalendarDatePicker !== null || activeCurrencyChange !== null || activeSubCurrencyPicker !== null || v9Editor.reviewActive;
  const sheetVisible = sceneReady && sheetRequested && !exitRequested;
  const { interactionBlocked: overlayBlocked, preventRemove } = accountEditorInteraction(sheetRequested, activeMenu !== null, exitRequested);
  const interactionBlocked = overlayBlocked || saveEditor.locked || !entryCurrent();
  function dismissModeMenu() {
    if (closing.current || !activeMenu || menuOrigin.current?.key !== activeMenu.key) return;
    menuOrigin.current = null;
    dispatch({ type: 'mode.menu.close', key: activeMenu.key });
  }
  function pressDismissModeMenu() {
    if (closing.current || !navigation.isFocused() || !activeMenu || menuOrigin.current?.key !== activeMenu.key) return;
    tap();
    dismissModeMenu();
  }
  function chooseModeMenu(intent: 'edit' | 'remove') {
    const latest = getSnapshot();
    if (closing.current || !activeMenu || menuOrigin.current?.key !== activeMenu.key || !menuItem || !latest.isReady || latest.hasReadError) return;
    menuOrigin.current = null;
    tap(); dispatch({ type: 'mode.menu.action', key: activeMenu.key, intent });
  }

  function modeAction(action: BankModeAction) { dispatch({ type: 'mode', action }); }
  function dismissPicker() { dispatch({ type: 'picker.close' }); }
  function dismissSheet() {
    if (closing.current) return;
    if (activeSubCurrencyPicker) {
      if (subCurrencyOrigin.current !== activeSubCurrencyPicker || subCurrencyPending.current) return;
      subCurrencyOrigin.current = null;
      setActiveSubCurrencyPicker(null);
      return;
    }
    if (subCurrencyOrigin.current || subCurrencyPending.current) return;
    Keyboard.dismiss();
    // A dismissal from an old review body cannot close a replacement picker.
    if (v9Editor.investmentReview?.active) {
      v9Editor.dismissReview(v9Editor.investmentReview.state);
      return;
    }
    if (v9Editor.loanReview?.active || v9Editor.hasActiveReview()) {
      if (v9Editor.loanReview?.active) v9Editor.dismissReview(v9Editor.loanReview.state);
      return;
    }
    if (activeModeEditor) modeAction({ type: 'cancel', key: activeModeEditor.key });
    else if (activeCardDayPicker) dispatch({ type: 'card.day.close', key: activeCardDayPicker.key });
    else if (activeCalendarDatePicker) {
      calendarMoveOrigin.current = null;
      dispatch({ type: 'calendar.close', key: activeCalendarDatePicker.key });
    }
    else if (activeCurrencyChange) dispatch({ type: 'currency.cancel', key: activeCurrencyChange.key });
    else dismissPicker();
  }
  function pressDismissSheet() {
    if (closing.current || !sheetVisible || !navigation.isFocused() || saveEditor.blocksEdits()) return;
    tap();
    dismissSheet();
  }
  usePreventRemove(preventRemove || (!exitRequested && saveEditor.locked), () => {
    if (closing.current || saveEditor.isRunning()) return;
    if (saveEditor.blocksEdits()) close();
    else if (activeMenu) dismissModeMenu();
    else dismissSheet();
  });

  // Exit only after the render above has removed the overlay guard. Do not
  // replay a prevented action while the native stack still prevents removal.
  useEffect(() => {
    if (!exitRequested) return;
    return scheduleAccountEditorClose(closing, {
      isFocused: () => exitRoute.current.navigation.isFocused() && (exitRoute.current.integrated?.isSceneCurrent?.() ?? true),
      canGoBack: () => !exitToAccount.current && exitRoute.current.navigation.canGoBack(),
      back: () => exitRoute.current.navigation.goBack(),
      replace: (href) => exitRoute.current.router.replace(href),
      ...(exitRoute.current.integrated ? {
        canGoBack: () => true,
        back: () => exitRoute.current.integrated?.onExit(exitToAccount.current),
        replace: () => exitRoute.current.integrated?.onExit(exitToAccount.current),
      } : {}),
    }, requestAnimationFrame, cancelAnimationFrame, () => setExitRequested(false));
  }, [exitRequested]);

  function close() {
    if (!navigation.isFocused() || closing.current || saveEditor.isRunning()) return;
    if (subCurrencyPending.current) return;
    if (integrated?.isSceneCurrent && !integrated.isSceneCurrent()) return;
    exitToAccount.current = saveEditor.blocksEdits();
    requestAccountEditorClose(closing, () => {
      Keyboard.dismiss();
      setExitRequested(true);
    });
  }

  // A settled Save may dismiss only its own focused route. Keep the lease
  // until actual unmount and use the same two-phase Close as manual recovery.
  useFocusEffect(useCallback(() => {
    requestSavedAccountEditorClose(autoCloseAttempt, saveEditor.savedEditorId,
      id => !closing.current && navigation.isFocused() && saveEditor.isSavedEditor(id), close);
  }, [saveEditor.savedEditorId, saveEditor.isSavedEditor, navigation, close]));

  const group = current.group;
  const draft = group === null ? undefined : current.drafts[group];
  const balanceDraft = group !== null && group !== 'credit-card' && group !== 'loan' && group !== 'investment' ? current.drafts[group] : undefined;
  const cardDraft = group === 'credit-card' ? current.drafts[group] : undefined;
  const cardMetrics = available && cardDraft
    ? creditCardDraftMetrics(cardDraft, !!current.moneyInputErrors['credit-card']?.length) : null;
  let availableLimitDisplay: string | null = null;
  if (cardMetrics) {
    const currency = cardMetrics.availableLimit.currency;
    const display = currency === preferences.mainCode ? preferences.mainDisplay : subCurrencyDisplay(preferences, currency);
    availableLimitDisplay = formatExactAccountAmount(cardMetrics.availableLimit, {
      grouping: resolveNumberGrouping(currency, display.grouping), position: display.position,
      symbol: currencyInfo(currency).symbol,
    });
  }
  const creditUtilizationDisplay = cardMetrics ? (cardMetrics.utilizationBasisPoints / 100).toFixed(2) + '%' : null;
  const loanDraft = group === 'loan' ? current.drafts.loan : undefined;
  const investmentDraft = group === 'investment' ? current.drafts.investment : undefined;
  const codes = available ? accountCurrencies(preferences) : [];
  const status = hasReadError ? 'Currency settings unavailable.' : !isReady ? 'Loading currency settings…' : null;
  const amountError = group !== null && draft && current.moneyInputErrors[group]?.length
    ? 'Amount rejected. Use up to ' + ACCOUNT_AMOUNT_INTEGER_DIGITS + ' whole-number digits and ' + accountAmountLimits(draft.currency).precision +
      ' decimal digits' + (group === 'bank' ? '. Negative opening is allowed.' : '. Negative amounts are not allowed.') + ' Correct the amount before saving.'
    : null;
  const availability = bankModeAvailability(current.bankModes);
  const modeControlsDisabled = !available || interactionBlocked;
  function openMode() {
    if (modeControlsDisabled || group !== 'bank' || !availability.canAdd) return;
    Keyboard.dismiss(); tap(); modeAction({ type: 'open' });
  }
  function openModeMenu(id: number) {
    const latest = getSnapshot();
    if (closing.current || modeControlsDisabled || !latest.isReady || latest.hasReadError || group !== 'bank' || !current.bankModes.items.some(item => item.id === id)) return;
    Keyboard.dismiss(); tap(); dispatch({ type: 'mode.menu.open', id, formRevision: current.formRevision, key: current.nextModeMenuKey });
  }
  const editorEnabled = available && activeModeEditor !== null;
  const modeEditor = presentedModeEditor ? {
    title: presentedModeEditor.id === null ? 'Add Payment Mode' : 'Edit Payment Mode',
    name: presentedModeEditor.name,
    disabled: !editorEnabled,
    canApply: editorEnabled && availability.canApply,
    choices: BANK_MODE_TYPES.map(({ kind, label, limit }) => ({
      kind, label, limit,
      selected: kind === presentedModeEditor.kind,
      disabled: !editorEnabled || !availability.availableTypes.includes(kind),
      onSelect: () => {
        if (editorEnabled && kind !== presentedModeEditor.kind && availability.availableTypes.includes(kind)) {
          tap(); modeAction({ type: 'kind', key: presentedModeEditor.key, value: kind });
        }
      },
    })),
    onName: (value: string) => modeAction({ type: 'name', key: presentedModeEditor.key, value }),
    onApply: () => {
      if (!editorEnabled || !availability.canApply) return;
      Keyboard.dismiss(); tap(); modeAction({ type: 'apply', key: presentedModeEditor.key });
    },
  } : null;

  const canAddSubCurrency = available && getAvailableSubCurrencies(preferences).length > 0;
  function openSubCurrency() {
    if (!canAddSubCurrency || !sceneReady || interactionBlocked || group === null || !draft ||
      closing.current || !navigation.isFocused() || !entryCurrent() || saveEditor.blocksEdits() || v9Editor.hasActiveReview() ||
      subCurrencyOrigin.current || subCurrencyPending.current || latestEdit.current !== editRevision) return;
    const latest = getSnapshot();
    if (!latest.isReady || latest.hasReadError || latest.isSaving || latest.preferences !== preferences ||
      getAvailableSubCurrencies(latest.preferences).length === 0) return;
    const origin: SubCurrencyOrigin = { expected: latest.preferences };
    subCurrencyOrigin.current = origin;
    setSubCurrencyError(null);
    Keyboard.dismiss(); tap();
    setActiveSubCurrencyPicker(origin);
  }

  async function addSubCurrency(origin: SubCurrencyOrigin, code: CurrencyCode) {
    if (subCurrencyOrigin.current !== origin || subCurrencyPending.current || closing.current ||
      !navigation.isFocused() || !entryCurrent() || saveEditor.blocksEdits() || v9Editor.hasActiveReview()) return;
    const latest = getSnapshot();
    if (!latest.isReady || latest.hasReadError || latest.isSaving || latest.preferences !== origin.expected ||
      !getAvailableSubCurrencies(latest.preferences).some(item => item.code === code)) {
      setSubCurrencyError('Currency settings changed. Close and reopen the options.');
      return;
    }
    subCurrencyPending.current = true;
    setSubCurrencySaving(true);
    setSubCurrencyError(null);
    tap();
    let saved = false;
    let error = 'Couldn’t save this selection. Your previous settings are unchanged. Try again.';
    try {
      saved = await commitCurrencyPreference({ type: 'add', code }, origin.expected);
    } catch {
      error = 'This selection is no longer available. Close and reopen the options.';
    } finally {
      subCurrencyPending.current = false;
    }
    if (subCurrencyOrigin.current !== origin || !navigation.isFocused()) return;
    setSubCurrencySaving(false);
    if (saved) {
      subCurrencyOrigin.current = null;
      setActiveSubCurrencyPicker(null);
    } else setSubCurrencyError(error);
  }

  const commonForm = group !== null && draft ? {
    name: draft.name,
    currencySymbol: currencyInfo(draft.currency).symbol,
    currencyCode: draft.currency,
    moneyInputKey: group + ':' + draft.currency + ':' + current.moneyRevisions[group] + ':' + current.formRevision,
    disabled: !available || interactionBlocked,
    currencyChoices: codes.map((code) => ({
      code, symbol: currencyInfo(code).symbol, selected: code === draft.currency,
      onSelect: () => {
        if (code !== draft.currency) { Keyboard.dismiss(); tap(); }
        dispatch({ type: 'currency', group, value: code, currency: draft.currency,
          moneyRevision: current.moneyRevisions[group], formRevision: current.formRevision });
      },
    })),
    onAddCurrency: canAddSubCurrency ? openSubCurrency : undefined,
    onName: (value: string) => dispatch({ type: 'name', group, formRevision: current.formRevision, value }),
  } : null;
  const dayEnabled = available && activeCardDayPicker !== null;
  const dayPicker = presentedCardDayPicker && cardDraft ? {
    title: CARD_DAY_LABELS[presentedCardDayPicker.field],
    choices: CARD_MONTH_DAYS.map((day) => ({
      day, label: formatCardMonthDay(day), selected: cardDraft[presentedCardDayPicker.field] === day,
      disabled: !dayEnabled,
      onSelect: () => {
        if (!dayEnabled) return;
        tap(); dispatch({ type: 'card.day.select', key: presentedCardDayPicker.key, value: day });
      },
    })),
  } : null;
  function openCardDay(field: CardDayField) {
    if (!available || sheetRequested || group !== 'credit-card') return;
    Keyboard.dismiss(); tap(); dispatch({ type: 'card.day.open', field });
  }

  const calendarDateEnabled = available && activeCalendarDatePicker !== null;
  function admittedCalendarOrigin(): CalendarDatePicker | null {
    const origin = calendarMoveOrigin.current;
    const latest = getSnapshot();
    if (closing.current || !calendarDateEnabled || !latest.isReady || latest.hasReadError || !origin || !presentedCalendarDatePicker ||
      origin.key !== presentedCalendarDatePicker.key || origin.revision !== presentedCalendarDatePicker.revision) return null;
    return origin;
  }
  function navigateDatePicker(intent: CalendarNavigationIntent): boolean {
    const origin = admittedCalendarOrigin();
    if (!origin) return false;
    const target = navigateCalendarPicker(origin, intent);
    if (!target) return false;
    // Reserve the next revision before React commits; reject duplicate/stale native callbacks.
    calendarMoveOrigin.current = target;
    tap(); dispatch({ type: 'calendar.navigate', key: origin.key, revision: origin.revision, intent });
    return true;
  }
  const selectedCalendarDate = presentedCalendarDatePicker?.group === 'loan' ? loanDraft?.[presentedCalendarDatePicker.loanField ?? 'firstEmiDate']
    : presentedCalendarDatePicker?.group === 'investment' ? investmentDraft?.startDate : undefined;
  const pagePart = calendarPagePart(presentedCalendarDatePicker?.mode ?? 'date');
  const previousPage = presentedCalendarDatePicker && navigateCalendarPicker(presentedCalendarDatePicker, { type: 'step', part: pagePart, step: -1 });
  const nextPage = presentedCalendarDatePicker && navigateCalendarPicker(presentedCalendarDatePicker, { type: 'step', part: pagePart, step: 1 });
  function calendarChoices(picker: CalendarDatePicker, interactive: boolean) {
    const disabled = interactive && !calendarDateEnabled;
    if (picker.mode !== 'date') {
      const part = picker.mode;
      return calendarPeriodChoices(picker).map(choice => ({ ...choice, disabled,
        onSelect: () => { if (interactive) navigateDatePicker({ type: 'choose', part, value: choice.day }); } }));
    }
    return Array.from({ length: daysInCalendarMonth(picker.year, picker.month) }, (_, index) => {
      const day = index + 1;
      const date = encodeCalendarDate(picker.year, picker.month, day)!;
      return { day, label: String(day).padStart(2, '0'), accessibilityLabel: formatCalendarDate(date),
        selected: selectedCalendarDate === date, disabled, onSelect: () => {
          if (!interactive) return;
          const origin = admittedCalendarOrigin();
          if (!origin || origin.mode !== 'date' || origin.key !== picker.key || origin.revision !== picker.revision) return;
          calendarMoveOrigin.current = null;
          tap(); dispatch({ type: 'calendar.select', key: picker.key, revision: picker.revision, value: date });
        } };
    });
  }
  const calendarPicker = presentedCalendarDatePicker && selectedCalendarDate ? {
    title: presentedCalendarDatePicker.group === 'loan' ? (presentedCalendarDatePicker.loanField === 'startDate' ? 'Loan Start Date' : 'First EMI Date') : 'Start Date',
    mode: presentedCalendarDatePicker.mode,
    yearRange: presentedCalendarDatePicker.mode === 'year' ? calendarYearRange(presentedCalendarDatePicker.yearPageStart) : null,
    pagePart,
    onMode: (mode: CalendarMode) => navigateDatePicker({ type: 'mode', mode }),
    swipe: {
      enabled: calendarDateEnabled,
      reduceMotion,
      canPrevious: previousPage !== null,
      canNext: nextPage !== null,
      origin: presentedCalendarDatePicker.key + ':' + presentedCalendarDatePicker.revision,
      trackKey: presentedCalendarDatePicker.key + ':' + presentedCalendarDatePicker.mode,
      page: calendarPageIndex(presentedCalendarDatePicker),
      onStep: (step: CalendarStep) => navigateDatePicker({ type: 'step', part: pagePart, step }),
    },
    navigation: (['month', 'year'] as const).map((part) => ({
      part,
      ...formatCalendarNavigationLabel(presentedCalendarDatePicker, part),
      labelSpan: calendarHeaderPageSpan(presentedCalendarDatePicker, part),
      previousLabel: previousPage ? { label: formatCalendarNavigationLabel(previousPage, part).label, span: calendarHeaderPageSpan(previousPage, part) } : null,
      nextLabel: nextPage ? { label: formatCalendarNavigationLabel(nextPage, part).label, span: calendarHeaderPageSpan(nextPage, part) } : null,
      previousDisabled: !calendarDateEnabled || !navigateCalendarPicker(presentedCalendarDatePicker, { type: 'step', part, step: -1 }),
      nextDisabled: !calendarDateEnabled || !navigateCalendarPicker(presentedCalendarDatePicker, { type: 'step', part, step: 1 }),
      onPrevious: () => navigateDatePicker({ type: 'step', part, step: -1 }),
      onNext: () => navigateDatePicker({ type: 'step', part, step: 1 }),
    })),
    // Neighbor pages are decorative and never admit selection callbacks.
    previousChoices: previousPage ? calendarChoices(previousPage, false) : null,
    nextChoices: nextPage ? calendarChoices(nextPage, false) : null,
    choices: calendarChoices(presentedCalendarDatePicker, true),
  } : null;

  function openCalendarDate(target: CalendarAccountGroup, loanField?: LoanDateField) {
    if (!available || sheetRequested || group !== target) return;
    Keyboard.dismiss(); tap(); dispatch({ type: 'calendar.open', group: target, ...(loanField === undefined ? {} : { loanField }) });
  }

  const reset = group === null ? undefined : current.currencyNotices[group];
  const currencyChange = presentedCurrencyChange ? {
    description: 'Changing from ' + presentedCurrencyChange.currency + ' to ' + presentedCurrencyChange.value + ' will clear the entered amounts. No currency conversion will be performed.',
    disabled: !available || activeCurrencyChange === null,
    onConfirm: () => {
      if (!available || !activeCurrencyChange) return;
      tap(); dispatch({ type: 'currency.confirm', key: presentedCurrencyChange.key });
    },
  } : null;

  const view = {
    currencyChange,
    subCurrencyAdd: !v9Editor.reviewActive && presentedSubCurrencyPicker ? {
      options: getAvailableSubCurrencies(presentedSubCurrencyPicker.expected).map(item => ({
        code: item.code, label: item.code + ' · ' + item.name,
        onSelect: () => { void addSubCurrency(presentedSubCurrencyPicker, item.code); },
      })),
      disabled: !sheetVisible || activeSubCurrencyPicker !== presentedSubCurrencyPicker || !available || isSaving || subCurrencySaving || preferences !== presentedSubCurrencyPicker.expected,
      isSaving: subCurrencySaving && activeSubCurrencyPicker !== null,
      error: subCurrencyError ?? (activeSubCurrencyPicker && !subCurrencySaving && preferences !== activeSubCurrencyPicker.expected ? 'Currency settings changed. Close and reopen the options.' : null),
    } : null,
    investmentReview: !baseSheetRequested && v9Editor.investmentReview && v9Runtime && 'version' in v9Runtime ? {
      ...v9Editor.investmentReview, disabled: !sheetVisible || !v9Editor.investmentReview.active || !available || saveEditor.locked || !entryCurrent(),
      format: (money: Parameters<typeof formatExactAccountAmount>[0]) => {
        const display = money.currency === preferences.mainCode ? preferences.mainDisplay : subCurrencyDisplay(preferences, money.currency);
        return formatExactAccountAmount(money, { grouping: resolveNumberGrouping(money.currency, display.grouping), position: 'none', symbol: '' });
      },
    } : null,
    loanReview: !baseSheetRequested && v9Editor.loanReview && v9Runtime ? {
      ...v9Editor.loanReview, disabled: !sheetVisible || !v9Editor.loanReview.active || !available || saveEditor.locked || !entryCurrent(),
      format: (money: Parameters<typeof formatAccountAmount>[0]) => formatAccountAmount(money, preferences),
    } : null,
    currencyNotice: reset ? 'Amounts cleared when currency changed from ' + reset.from + ' to ' + reset.to + '.' : null,
    groupLabel: ACCOUNT_GROUPS.find((choice) => choice.id === group)?.label ?? 'Choose Account Group',
    pickerOpen: current.pickerOpen && sheetVisible,
    onSceneLayout,
    sheetVisible,
    modeEditor,
    paymentMenu: !exitRequested && activeMenu && menuItem ? {
      name: menuItem.name, disabled: !available,
      anchor: menuAnchors.current.get(activeMenu.id) ?? null,
      onDismiss: dismissModeMenu, onPressDismiss: pressDismissModeMenu, onEdit: () => chooseModeMenu('edit'), onRemove: () => chooseModeMenu('remove'),
    } : null,
    dayPicker,
    calendarPicker,
    bankModes: group === 'bank' && draft ? {
      canAdd: availability.canAdd && !modeControlsDisabled,
      limitReached: !availability.canAdd,
      disabled: modeControlsDisabled,
      onAdd: () => openMode(),
      rows: current.bankModes.items.map(({ id, name, kind }) => ({
        id, name, kind, label: BANK_MODE_TYPES.find((choice) => choice.kind === kind)!.label,
        menuExpanded: activeMenu?.id === id,
        anchorRef: (view: NativePopupAnchor | null) => { if (view) menuAnchors.current.set(id, view); else menuAnchors.current.delete(id); },
        onOpenMenu: () => openModeMenu(id),
      })),
    } : null,
    reduceMotion,
    status,
    onRetry: hasReadError ? () => {
      if (closing.current || !navigation.isFocused() || !getSnapshot().hasReadError) return;
      tap();
      void retryRead();
    } : undefined,
    groupDisabled: saveEditor.locked || exitRequested || !entryCurrent(),
    onOpenPicker: () => { if (!closing.current && !interactionBlocked && !saveEditor.blocksEdits()) { Keyboard.dismiss(); tap(); dispatch({ type: 'picker.open' }); } },
    onDismissSheet: dismissSheet,
    onPressDismissSheet: pressDismissSheet,
    onClose: close,
    cashMessage: isolated && !entryCurrent() && !saveEditor.running
      ? 'Synthetic test storage only. Account entry unavailable. Return to Account and select Add again.' : saveEditor.message,
    amountError,
    onCashRetryRefresh: !exitRequested && saveEditor.onRetryRefresh ? () => {
      if (!closing.current && navigation.isFocused() && entryCurrent()) saveEditor.onRetryRefresh?.();
    } : undefined,
    saveAction: { label: 'Save', icon: 'save' as const, accessibilityLabel: 'Save Account', disabled: !saveEditor.canSave || exitRequested || sheetRequested || activeMenu !== null || !entryCurrent(),
      onPress: () => { if (!closing.current && !sheetRequested && !subCurrencyOrigin.current && !subCurrencyPending.current && activeMenu === null && navigation.isFocused() && entryCurrent()) { Keyboard.dismiss(); saveEditor.save(); } } },
    choices: ACCOUNT_GROUPS.map((choice) => ({
      id: choice.id,
      label: choice.label,
      selected: choice.id === group,
      disabled: !sheetVisible || !current.pickerOpen || !choice.enabled || !available,
      unavailable: !choice.enabled,
      onSelect: () => {
        if (!sheetVisible || !current.pickerOpen || !choice.enabled || !available) return;
        tap();
        const today = choice.id === 'loan' || choice.id === 'investment' ? localCalendarToday(new Date()) : null;
        dispatch({ type: 'group.select', group: choice.id, ...(today ? { today } : {}) });
      },
    })),
    form: group !== null && group !== 'credit-card' && group !== 'loan' && group !== 'investment' && balanceDraft && commonForm ? {
      ...commonForm,
      openingAmount: balanceDraft.openingAmount,
      allowNegativeOpening: group === 'bank',
      onAmount: (value: string) => dispatch({ type: 'amount', group, currency: balanceDraft.currency, moneyRevision: current.moneyRevisions[group], value, formRevision: current.formRevision }),
    } : null,
    loanForm: loanDraft && commonForm ? {
      ...commonForm,
      principal: loanDraft.principal,
      emiAmount: loanDraft.emiAmount,
      fees: loanDraft.fees,
      otherCharges: loanDraft.otherCharges,
      interestRate: loanDraft.interestRate,
      startDate: formatCalendarDate(loanDraft.startDate),
      startDateDisplay: formatCalendarDateDisplay(loanDraft.startDate),
      startDateExpanded: activeCalendarDatePicker?.group === 'loan' && activeCalendarDatePicker.loanField === 'startDate',
      firstEmiDate: formatCalendarDate(loanDraft.firstEmiDate),
      firstEmiDateDisplay: formatCalendarDateDisplay(loanDraft.firstEmiDate),
      dateExpanded: activeCalendarDatePicker?.group === 'loan' && activeCalendarDatePicker.loanField !== 'startDate',
      dateDisabled: !available || sheetRequested,
      moreDetailsOpen: loanDraft.moreDetailsOpen,
      onPrincipal: (value: string) => dispatch({ type: 'loan.money', field: 'principal', currency: loanDraft.currency, moneyRevision: current.moneyRevisions.loan, value, formRevision: current.formRevision }),
      onEmiAmount: (value: string) => dispatch({ type: 'loan.money', field: 'emiAmount', currency: loanDraft.currency, moneyRevision: current.moneyRevisions.loan, value, formRevision: current.formRevision }),
      onFees: (value: string) => dispatch({ type: 'loan.money', field: 'fees', currency: loanDraft.currency, moneyRevision: current.moneyRevisions.loan, value, formRevision: current.formRevision }),
      onOtherCharges: (value: string) => dispatch({ type: 'loan.money', field: 'otherCharges', currency: loanDraft.currency, moneyRevision: current.moneyRevisions.loan, value, formRevision: current.formRevision }),
      onInterestRate: (value: string) => dispatch({ type: 'loan.rate', value }),
      onOpenStartDate: () => openCalendarDate('loan', 'startDate'),
      onOpenDate: () => openCalendarDate('loan'),
      onToggleDetails: () => {
        if (!available || sheetRequested) return;
        Keyboard.dismiss(); tap(); dispatch({ type: 'loan.details.toggle' });
      },
    } : null,
    investmentForm: investmentDraft && commonForm ? {
      ...commonForm,
      amount: investmentDraft.amount,
      startDate: formatCalendarDate(investmentDraft.startDate),
       startDateDisplay: formatCalendarDateDisplay(investmentDraft.startDate),
      dateExpanded: activeCalendarDatePicker?.group === 'investment',
      dateDisabled: !available || sheetRequested,
      tenure: investmentDraft.tenure,
      onAmount: (value: string) => dispatch({ type: 'investment.amount', currency: investmentDraft.currency, moneyRevision: current.moneyRevisions.investment, value, formRevision: current.formRevision }),
      onTenure: (value: string) => dispatch({ type: 'investment.tenure', value }),
      onOpenDate: () => openCalendarDate('investment'),
    } : null,
    creditCardForm: cardDraft && commonForm ? {
      ...commonForm,
      outstandingAmount: cardDraft.outstandingAmount,
      creditLimit: cardDraft.creditLimit,
      availableLimitDisplay,
      creditUtilizationDisplay,
      creditUtilizationBasisPoints: cardMetrics?.utilizationBasisPoints ?? null,
      onOutstandingAmount: (value: string) => dispatch({ type: 'card.money', field: 'outstandingAmount', currency: cardDraft.currency, moneyRevision: current.moneyRevisions['credit-card'], value, formRevision: current.formRevision }),
      onCreditLimit: (value: string) => dispatch({ type: 'card.money', field: 'creditLimit', currency: cardDraft.currency, moneyRevision: current.moneyRevisions['credit-card'], value, formRevision: current.formRevision }),
      days: (['billingDay', 'dueDay'] as const).map((field) => ({
        field, label: CARD_DAY_LABELS[field], value: formatCardMonthDay(cardDraft[field]),
        expanded: activeCardDayPicker?.field === field,
        disabled: !available || sheetRequested,
        onOpen: () => openCardDay(field),
      })),
    } : null,
  };

  // Route-owned interaction policy belongs here, not in AddAccountScreen.
  const activeForm = view.form ?? view.creditCardForm ?? view.loanForm ?? view.investmentForm;
  const keypadEnabled = !view.sheetVisible && view.paymentMenu === null && !!activeForm && !activeForm.disabled;
  const keypad = useAmountKeypad(keypadEnabled);
  const keypadSession = keypad.session;
  useLayoutEffect(() => { amountController.current = keypad.controller; }, [keypad.controller]);
  const routeSaveReady = available && sceneReady && !isSaving && !exitRequested && !closing.current && !sheetRequested &&
    activeMenu === null && !subCurrencyOrigin.current && !subCurrencyPending.current && entryCurrent() &&
    navigation.isFocused() && amountFocus.current !== null && latestEdit.current === editRevision;
  const amountProposal = keypadSession ? keypad.controller.proposeSave(keypadSession) : null;
  const prospectiveSession = amountProposal ? prepareAccountKeypadAmount(current, preferences,
    amountProposal.session.target, amountProposal.amount) : null;
  const prospectiveOrigin = routeSaveReady && prospectiveSession ? v9Editor.saveOrigin(isolatedFormContext(
    prospectiveSession, accountCurrencies(preferences), editRevision + 1, true)) : null;

  function saveWithAmount() {
    if (!routeSaveReady || amountSave.current || amountSavePending) return;
    keypad.cancelOutsideTap();
    if (!keypadSession) {
      if (!keypad.controller.blocksSave()) view.saveAction.onPress();
      return;
    }
    if (!amountProposal || !prospectiveSession || !prospectiveOrigin || !amountFocus.current) return;
    const latest = getSnapshot();
    if (!latest.isReady || latest.hasReadError || latest.isSaving || latest.preferences !== preferences) return;
    const focus = amountFocus.current;
    const application = keypad.controller.applyForSave(amountProposal, (_amount, claimed) => {
      if (amountSave.current || amountFocus.current !== focus || closing.current || !navigation.isFocused() ||
          !entryCurrent() || latestEdit.current !== editRevision || getSnapshot().preferences !== preferences ||
          v9Editor.saveOrigin(isolatedFormContext(prospectiveSession, accountCurrencies(preferences), editRevision + 1, true)) !== prospectiveOrigin) return false;
      const revision = editRevision + 1;
      amountSave.current = { application: claimed, session: prospectiveSession, before: current, beforeRevision: editRevision,
        editRevision: revision, preferences, origin: prospectiveOrigin, focus, owner: v9Runtime };
      latestEdit.current = revision;
      setAmountSavePending(true);
      setDraftState({ session: prospectiveSession, editRevision: revision });
      return true;
    });
    if (!application) cancelAmountSave();
  }

  // useAmountKeypad acknowledges the exact closed publication in its earlier
  // layout effect. The editor's live context is also updated before this effect.
  // Never retain or invoke the pre-application render's Save callback.
  useLayoutEffect(() => {
    const pending = amountSave.current;
    if (!pending) return;
    const latest = getSnapshot();
    if (!keypad.controller.hasSave(pending.application) || !amountMounted.current || amountFocus.current !== pending.focus ||
        v9Runtime !== pending.owner || !entryCurrent() || !navigation.isFocused() || closing.current || exitRequested ||
        sheetRequested || activeMenu !== null || subCurrencyOrigin.current || subCurrencyPending.current ||
        !available || !sceneReady || !v9Editor.saveAvailable() || !latest.isReady || latest.hasReadError || latest.isSaving ||
        latest.preferences !== pending.preferences || preferences !== pending.preferences) { cancelAmountSave(); return; }
    // React may publish keypad closure before the form update. Only that exact
    // old render may wait; an unrelated edit/revision must cancel immediately.
    if (current === pending.before && editRevision === pending.beforeRevision && latestEdit.current === pending.editRevision) return;
    const verified = isAccountAmountSaveRender(pending, { session: current, preferences, editRevision,
      owner: v9Runtime, focus: amountFocus.current, mounted: amountMounted.current, focused: navigation.isFocused(),
      latestEdit: latestEdit.current, origin: v9Editor.saveOrigin(isolatedFormContext(current, accountCurrencies(preferences), editRevision, true)) });
    if (!verified) { cancelAmountSave(); return; }
    keypad.controller.finishSave(pending.application, true, () => {
      amountSave.current = null;
      setAmountSavePending(false);
      view.saveAction.onPress();
    });
  });
  return {
    ...view,
    amountKeypadContext: { controller: keypad.controller, session: keypadSession },
    amountKeypad: keypadEnabled && keypadSession ? {
      onKey: (key: CalculatorKey) => keypad.controller.press(keypadSession.target, key),
      onDismiss: () => keypad.controller.cancel(keypadSession.target),
    } : null,
    keyboardDockTouches: keypad.outsideTouches,
    onKeyboardDockDrag: keypad.cancelOutsideTap,
    saveAction: { ...view.saveAction, disabled: amountSavePending || (keypadSession ? prospectiveOrigin === null : view.saveAction.disabled),
      onPressIn: keypad.cancelOutsideTap, onPress: saveWithAmount },
    onClose: () => { cancelAmountSave(); keypad.controller.dismiss(); view.onClose(); },
  };
}
