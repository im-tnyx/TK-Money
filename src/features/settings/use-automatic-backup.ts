import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { preferenceAdmission } from '../../data/preferences/preference-admission';
import { AUTOMATIC_BACKUP_KEY, createAutomaticSettingsStore, defaultAutomaticSettings, type AutomaticSettings } from '../../data/automatic-backup/policy';
const store = createAutomaticSettingsStore({ read: () => AsyncStorage.getItem(AUTOMATIC_BACKUP_KEY), write: value => preferenceAdmission.write(() => AsyncStorage.setItem(AUTOMATIC_BACKUP_KEY, value)) });
export function useAutomaticBackup() {
  const router = useRouter(), [settings, setSettings] = useState<AutomaticSettings>(defaultAutomaticSettings), [ready, setReady] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const writing = useRef(false);
  useFocusEffect(useCallback(() => { let live = true; void store.read().then(p => { if (live) { setSettings(p); setReady(true); } }).catch(() => { if (live) setError('Automatic backup settings unavailable. Close other operations and try again.'); }); return () => { live = false; }; }, []));
  const update = async (patch: Partial<AutomaticSettings>) => {
    if (!ready || writing.current) return; writing.current = true; setBusy(true); setError(null);
    try { const value = { ...await store.read(), ...patch, enabled: false as const }; await store.write(value); setSettings(value); }
    catch { setReady(false); setError('Settings not confirmed. Reopen this screen to retry.'); } finally { writing.current = false; setBusy(false); }
  };
  return { settings, ready, busy, error, status: ready ? 'Off' : 'Unavailable', connection: 'Not connected', lastSuccess: 'Unavailable',
    prerequisite: 'Cloud backup is unavailable in this installation. Secure account connection and recoverable encryption must be verified first. Your manual backup password is never saved or reused. Scheduling is best-effort; the OS may delay or skip work.',
    destination: (v: AutomaticSettings['destination']) => { void update({ destination: v }); }, schedule: (v: AutomaticSettings['schedule']) => { void update({ schedule: v }); },
    retention: (v: AutomaticSettings['retention']) => { void update({ retention: v }); }, wifi: () => { void update({ wifiOnly: !settings.wifiOnly }); }, back: () => { if (!busy) router.back(); } };
}
