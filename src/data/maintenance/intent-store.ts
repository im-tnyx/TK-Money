import { backupDigest } from '../backup/container';
import { validateMaintenanceIntent, type MaintenanceIntent } from './coordinator';
/** Separate from the seven preference keys and financial rows; reset never owns
 * this key. Only non-financial preferences + operation metadata, no password,
 * encryption key or financial payload. Caller must hold exclusive maintenance. */
export function createMaintenanceIntentStore(storage: { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> }, scope: string) {
  if (!scope || scope.length > 1024) throw new Error('Invalid maintenance scope');
  const key = 'data-maintenance-intent-v1:' + backupDigest(scope);
  async function loadIntent(): Promise<MaintenanceIntent | null> {
    const raw = await storage.getItem(key); if (raw === null) return null;
    if (raw.length > 65536) throw new Error('Maintenance intent too large');
    const value: unknown = JSON.parse(raw); validateMaintenanceIntent(value);
    if (value.scope !== scope) throw new Error('Maintenance scope mismatch');
    return value;
  }
  return Object.freeze({ loadIntent, async saveIntent(intent: MaintenanceIntent, expected: MaintenanceIntent | null) {
    validateMaintenanceIntent(intent); if (intent.scope !== scope) throw new Error('Maintenance scope mismatch');
    if (JSON.stringify(await loadIntent()) !== JSON.stringify(expected)) throw new Error('Maintenance intent changed');
    await storage.setItem(key, JSON.stringify(intent));
    if (JSON.stringify(await loadIntent()) !== JSON.stringify(intent)) throw new Error('Maintenance intent write uncertain');
  } });
}
