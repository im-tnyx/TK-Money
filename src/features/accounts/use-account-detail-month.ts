import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useFocusEffect, useNavigation } from 'expo-router';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { currentAccountMonth } from './account-detail-model';
import { CALENDAR_MONTHS, encodeCalendarDate, formatCalendarNavigationLabel, parseCalendarDate, type CalendarMode, type CalendarStep } from './calendar-date-draft';
import { calendarHeaderPageSpan, calendarPageIndex, calendarPagePart, calendarPeriodChoices, calendarYearPageStart, calendarYearPageYears, calendarYearRange, navigateCalendarPicker, type CalendarNavigationIntent, type CalendarNavigationState } from './calendar-picker-navigation';

type Scope = string | object;
type Picker = Readonly<CalendarNavigationState & { scope: Scope; read: Scope; key: number }>;
type Selection = Readonly<{ scope: Scope; month: string }>;

/** Read-only period selection with the same Month/Year navigation and
 * animated calendar surface as Add Account. No day selection or writes. */
export function useAccountDetailMonth(scope: Scope | null, read: Scope | null, canOpen: () => boolean, reduceMotion: boolean) {
  const { tap } = useHapticFeedback();
  const navigation = useNavigation();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [requested, setRequested] = useState<Picker | null>(null);
  const pickerRef = useRef<Picker | null>(null);
  const nextKey = useRef(1);
  const live = useRef({ scope, read, canOpen });
  const update = useCallback((value: Picker | null) => {
    pickerRef.current = value;
    setRequested(value);
  }, []);
  const close = useCallback(() => { update(null); }, [update]);
  useLayoutEffect(() => {
    live.current = { scope, read, canOpen };
    const active = pickerRef.current;
    if (active && (active.scope !== scope || active.read !== read)) close();
  }, [scope, read, canOpen, close]);
  useFocusEffect(useCallback(() => close, [scope, close]));
  const month = selection && selection.scope === scope ? selection.month : currentAccountMonth();
  const parts = parseCalendarDate(month + '-01')!;
  const fullLabel = CALENDAR_MONTHS[parts.month - 1] + ' ' + String(parts.year).padStart(4, '0');
  const label = CALENDAR_MONTHS[parts.month - 1].slice(0, 3) + ' ' + String(parts.year).padStart(4, '0').slice(-2);
  const isOpen = () => pickerRef.current !== null;
  const active = requested && requested.scope === scope && requested.read === read ? requested : null;
  const isCurrent = (displayed: Picker) => pickerRef.current === displayed &&
    live.current.scope === displayed.scope && live.current.read === displayed.read && live.current.canOpen() && navigation.isFocused();
  const dismiss = (displayed: Picker) => {
    if (pickerRef.current === displayed) close();
  };
  function open() {
    if (!scope || !read || isOpen() || live.current.scope !== scope ||
        live.current.read !== read || !live.current.canOpen() || !navigation.isFocused()) return;
    update(Object.freeze({ scope, read, key: nextKey.current++, revision: 0, mode: 'month',
      year: parts.year, month: parts.month, yearPageStart: calendarYearPageStart(parts.year) }));
  }
  function navigate(displayed: Picker, intent: CalendarNavigationIntent): boolean {
    if (!isCurrent(displayed) || (intent.type === 'mode' && intent.mode === 'date')) return false;
    const target = navigateCalendarPicker(displayed, intent);
    if (!target) return false;
    update(Object.freeze(target));
    tap();
    return true;
  }
  function select(displayed: Picker, value: number) {
    if (!isCurrent(displayed)) return;
    if (displayed.mode === 'year') {
      if (!calendarYearPageYears(displayed.yearPageStart).includes(value)) return;
      const chosen = value === displayed.year ? displayed : navigateCalendarPicker(displayed, { type: 'choose', part: 'year', value });
      const next = chosen && navigateCalendarPicker(chosen, { type: 'mode', mode: 'month' });
      if (!next) return;
      update(Object.freeze(next));
      tap();
      return;
    }
    if (displayed.mode !== 'month') return;
    const next = encodeCalendarDate(displayed.year, value, 1);
    if (!next) return;
    close();
    const selected = next.slice(0, 7);
    if (selected !== month) { setSelection({ scope: displayed.scope, month: selected }); tap(); }
  }
  const pagePart = calendarPagePart(active?.mode ?? 'month');
  const previousPage = active && navigateCalendarPicker(active, { type: 'step', part: pagePart, step: -1 });
  const nextPage = active && navigateCalendarPicker(active, { type: 'step', part: pagePart, step: 1 });
  function choices(picker: Picker, interactive: boolean) {
    return calendarPeriodChoices(picker).map(choice => ({ ...choice, disabled: false,
      onSelect: () => { if (interactive) select(picker, choice.day); },
    }));
  }
  const picker = active ? {
    title: 'Select Month',
    mode: active.mode,
    yearRange: active.mode === 'year' ? calendarYearRange(active.yearPageStart) : null,
    pagePart,
    onMode: (mode: CalendarMode) => navigate(active, { type: 'mode', mode }),
    swipe: {
      enabled: true, reduceMotion,
      canPrevious: previousPage !== null, canNext: nextPage !== null,
      origin: active.key + ':' + active.revision,
      trackKey: active.key + ':' + active.mode,
      page: calendarPageIndex(active),
      onStep: (step: CalendarStep) => navigate(active, { type: 'step', part: pagePart, step }),
    },
    navigation: (['month', 'year'] as const).map(part => ({
      part,
      ...formatCalendarNavigationLabel(active, part),
      labelSpan: calendarHeaderPageSpan(active, part),
      previousLabel: previousPage ? { label: formatCalendarNavigationLabel(previousPage, part).label, span: calendarHeaderPageSpan(previousPage, part) } : null,
      nextLabel: nextPage ? { label: formatCalendarNavigationLabel(nextPage, part).label, span: calendarHeaderPageSpan(nextPage, part) } : null,
      previousDisabled: !navigateCalendarPicker(active, { type: 'step', part, step: -1 }),
      nextDisabled: !navigateCalendarPicker(active, { type: 'step', part, step: 1 }),
      onPrevious: () => navigate(active, { type: 'step', part, step: -1 }),
      onNext: () => navigate(active, { type: 'step', part, step: 1 }),
    })),
    previousChoices: previousPage ? choices(previousPage, false) : null,
    nextChoices: nextPage ? choices(nextPage, false) : null,
    choices: choices(active, true),
    onDismiss: () => dismiss(active),
    onPressDismiss: () => { if (pickerRef.current === active) { dismiss(active); tap(); } },
  } : null;
  return { month, label, fullLabel, picker, isOpen, open, close };
}
