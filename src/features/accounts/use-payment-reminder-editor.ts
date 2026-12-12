import { useCallback, useRef, useState, type SetStateAction } from 'react';
import { useFocusEffect, useNavigation } from 'expo-router';
import { useV10AccountsSelection } from '../../platform/accounts/accounts-provider';
import type { ReminderPreferences, ReminderSaveCommand } from '../../domain/reminders/payment-reminder-preferences';
import type { ReminderSchedulingOutcome } from './application/payment-reminder-service';

export type ReminderEditorRow = { id: number; days: number; minutes: number };
function schedulingMessage(result: ReminderSchedulingOutcome, prefix = 'Preferences saved.'): string {
  if (result.status === 'retry-required') return prefix + ' Local notifications are unavailable or need another check.';
  if (result.status === 'permission-required') return prefix + ' Allow notifications, then check scheduling.';
  if (result.status === 'permission-denied') return prefix + ' Notifications are blocked in device settings.';
  if (result.status === 'incomplete') return prefix + ' Some reminders are deferred or have an unresolved time. Check again later.';
  return prefix + (result.pending ? ' Upcoming local reminders verified; delivery depends on device settings.' : ' No local reminders pending.');
}

/** Editing is explicit. Unknown Save retains the exact command until retry or
 * reload; persistence success and OS scheduling are reported separately. */
export function usePaymentReminderEditor(accountId: string | undefined, visible: boolean, allowed: boolean) {
  const selected = useV10AccountsSelection();
  const navigation = useNavigation();
  const [preferences, setPreferences] = useState<ReminderPreferences | null>(null);
  const [rows, setRows] = useState<ReminderEditorRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Loading reminder preferences…');
  const [uncertain, setUncertain] = useState<ReminderSaveCommand | null>(null);
  const retainedCommand = useRef<ReminderSaveCommand | null>(null);
  const lock = useRef(false), sequence = useRef(0), epoch = useRef<object | null>(null);
  const current = useRef({ accountId, visible, allowed });
  current.current = { accountId, visible, allowed };
  const service = selected.status === 'selected' ? selected.getReminders() : null;
  const live = (id: string, token: object | null) => token !== null && epoch.current === token &&
    current.current.accountId === id && current.current.visible && current.current.allowed && navigation.isFocused();
  async function load() {
    if (!accountId || !service || lock.current || !live(accountId, epoch.current)) return;
    const token = epoch.current, id = accountId;
    lock.current = true; setBusy(true);
    try {
      const result = await service.load(id);
      if (!live(id, token)) return;
      if (result.status !== 'loaded') { setPreferences(null); setMessage('Reminder preferences unavailable. Account storage remains usable.'); return; }
      setPreferences(result.preferences); retainedCommand.current = null; setUncertain(null);
      setRows(result.draftRules.map((rule, index) => ({ id: index + 1, ...rule })));
      setMessage(result.preferences.rules === null ? 'Suggestions only. Save to configure reminders.' :
        result.preferences.rules.length ? 'Saved preferences loaded. Check scheduling after changing device settings.' : 'Reminders disabled.');
    } catch { if (live(id, token)) { setPreferences(null); setMessage('Local reminders unavailable. Try loading preferences again.'); } }
    finally { lock.current = false; setBusy(false); }
  }
  useFocusEffect(useCallback(() => {
    const token = {}; epoch.current = token;
    setPreferences(null); retainedCommand.current = null; setUncertain(null);
    if (visible && allowed && service) void load();
    else setMessage('Local reminders unavailable. Account storage remains usable.');
    return () => { if (epoch.current === token) epoch.current = null; };
  }, [accountId, visible, allowed, service]));
  async function save() {
    if (!accountId || !service || !preferences || lock.current || !live(accountId, epoch.current)) return;
    const token = epoch.current, id = accountId;
    const command: ReminderSaveCommand = retainedCommand.current ?? { payloadVersion: 1, accountId: id,
      operationKey: `synthetic:d1:${Date.now()}:${++sequence.current}:${preferences.revision}`,
      expectedRevision: preferences.revision, expectedDueDay: preferences.dueDay,
      rules: rows.map(({ days, minutes }) => ({ days, minutes })) };
    lock.current = true; setBusy(true);
    try {
      const result = await service.save(command);
      if (!live(id, token)) return;
      if (result.status === 'save-unconfirmed') {
        retainedCommand.current = result.command; setUncertain(result.command); setMessage('Save outcome unconfirmed. Retry this Save or reload saved preferences.');
      } else {
        retainedCommand.current = null; setUncertain(null); setPreferences(result.preferences); setMessage(schedulingMessage(result.scheduling));
      }
    } catch { if (live(id, token)) setMessage('Reminders are busy or unavailable. Try again.'); }
    finally { lock.current = false; setBusy(false); }
  }
  async function observe(permission: boolean) {
    if (!accountId || !service || !preferences || lock.current || retainedCommand.current || !live(accountId, epoch.current)) return;
    const token = epoch.current, id = accountId;
    lock.current = true; setBusy(true);
    try {
      if (permission) {
        const result = await service.requestPermission(id);
        if (live(id, token)) setMessage(result.status === 'observed' ?
          `Notification permission: ${result.permission}. Check scheduling to apply saved preferences.` : 'Local notification permission is unavailable.');
      } else {
        const result = await service.reconcile(id);
        if (live(id, token)) setMessage(result.status === 'observed' ? schedulingMessage(result.scheduling, result.preferences.rules === null ? 'No preferences saved.' : 'Saved preferences checked.') : 'Reminder scheduling unavailable.');
      }
    } catch { if (live(id, token)) setMessage('Local notifications unavailable. Account storage remains usable.'); }
    finally { lock.current = false; setBusy(false); }
  }
  return { rows, setRows: (value: SetStateAction<ReminderEditorRow[]>) => {
      if (!lock.current && !retainedCommand.current && current.current.allowed && current.current.visible && navigation.isFocused()) setRows(value);
    }, busy, message, loaded: preferences !== null, locked: busy || uncertain !== null || !preferences,
    canSave: !!service && !!preferences && allowed && !busy,
    save: () => { void save(); }, reload: () => { void load(); },
    permission: () => { void observe(true); }, reconcile: () => { void observe(false); } };
}
