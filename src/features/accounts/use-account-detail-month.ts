import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { currentAccountMonth } from './account-detail-model';
import { CALENDAR_MONTHS, encodeCalendarDate, parseCalendarDate } from './calendar-date-draft';

type Scope = string | object;
type Picker = Readonly<{ scope: Scope; read: Scope; year: number }>;
type Selection = Readonly<{ scope: Scope; month: string }>;

/** Presentation-only month selection, scoped to the verified Detail read.
 * Changing the month never writes an account, requests a new owner or
 * changes the reconciliation of the full history. */
export function useAccountDetailMonth(scope: Scope | null, read: Scope | null, canOpen: () => boolean) {
  const { tap } = useHapticFeedback();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [requested, setRequested] = useState<Picker | null>(null);
  const pickerRef = useRef<Picker | null>(null);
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
    live.current.scope === displayed.scope && live.current.read === displayed.read && live.current.canOpen();
  const dismiss = (displayed: Picker) => {
    if (pickerRef.current === displayed) close();
  };
  function open() {
    if (!scope || !read || isOpen() || live.current.scope !== scope ||
        live.current.read !== read || !live.current.canOpen()) return;
    update(Object.freeze({ scope, read, year: parts.year }));
  }
  function move(displayed: Picker, step: -1 | 1) {
    const year = displayed.year + step;
    if (!isCurrent(displayed) || year < 1 || year > 9999) return;
    update(Object.freeze({ ...displayed, year }));
    tap();
  }
  function select(displayed: Picker, index: number) {
    if (!isCurrent(displayed)) return;
    const next = encodeCalendarDate(displayed.year, index + 1, 1);
    if (!next) return;
    close();
    const value = next.slice(0, 7);
    if (value !== month) { setSelection({ scope: displayed.scope, month: value }); tap(); }
  }
  const picker = active ? {
    year: String(active.year).padStart(4, '0'),
    previousDisabled: active.year <= 1, nextDisabled: active.year >= 9999,
    onPrevious: () => move(active, -1), onNext: () => move(active, 1),
    choices: CALENDAR_MONTHS.map((name, index) => ({
      day: index + 1, label: name.slice(0, 3), accessibilityLabel: name + ' ' + active.year,
      selected: active.year === parts.year && index + 1 === parts.month, disabled: false,
      onSelect: () => select(active, index),
    })),
    onDismiss: () => dismiss(active),
    onPressDismiss: () => { if (pickerRef.current === active) { dismiss(active); tap(); } },
  } : null;
  return { month, label, fullLabel, picker, isOpen, open, close };
}
