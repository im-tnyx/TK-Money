import { BACKUP_PREFERENCE_KEYS, type PreferenceSnapshot } from '../backup/preference-keys';
import { defaultCurrencyPreferences, parseCurrencyPreferences } from '../../shared/currency/currency-preference';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';

export type MaintenanceKind = 'restore' | 'reset-financial' | 'reset-app';
export function verifyPreferenceSnapshot(value: PreferenceSnapshot): void {
  if (value.length !== BACKUP_PREFERENCE_KEYS.length || value.some((entry, i) =>
    entry.length !== 2 || entry[0] !== BACKUP_PREFERENCE_KEYS[i] || (entry[1] !== null && typeof entry[1] !== 'string'))) throw new Error('Preference ownership mismatch');
}
export function verifiedMainCurrency(preferences: PreferenceSnapshot): CurrencyCode {
  verifyPreferenceSnapshot(preferences);
  const parsed = parseCurrencyPreferences(preferences[0][1]);
  if (parsed.recovered) throw new Error('Main Currency could not be verified. Resolve currency preferences first.');
  return parsed.preferences.mainCode;
}
export function resetPreferencePolicy(kind: Exclude<MaintenanceKind, 'restore'>, current: PreferenceSnapshot): PreferenceSnapshot {
  verifyPreferenceSnapshot(current);
  if (kind === 'reset-financial') { verifiedMainCurrency(current); return current.map(([key, value]) => [key, value] as const); }
  const defaults = [JSON.stringify(defaultCurrencyPreferences()), 'system', 'solid', 'green', 'system', 'on',
    JSON.stringify({ version: 1, nextId: 1, groups: [] })];
  return BACKUP_PREFERENCE_KEYS.map((key, i) => [key, defaults[i]] as const);
}
export type PreferencePort = Readonly<{ read(): Promise<PreferenceSnapshot>; set(key: string, value: string): Promise<void>; remove(key: string): Promise<void> }>;
/** Runs under preferenceAdmission.snapshot, held through recovery. Each key is
 * idempotently applied and then reread. No unowned key or global clear. */
export async function applyPreferenceImage(port: PreferencePort, expected: PreferenceSnapshot): Promise<void> {
  verifyPreferenceSnapshot(expected);
  for (const [key, value] of expected) {
    if (value === null) await port.remove(key); else await port.set(key, value);
  }
  const actual = await port.read(); verifyPreferenceSnapshot(actual);
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('Preference readback differs');
}
