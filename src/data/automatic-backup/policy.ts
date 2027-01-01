export const AUTOMATIC_BACKUP_KEY = 'automatic-backup-v1';
export type AutomaticSettings = Readonly<{ version: 1; enabled: false; destination: 'icloud' | 'google-drive'; schedule: 'daily' | 'weekly' | 'monthly'; wifiOnly: boolean; retention: 7 | 15 | 30 }>;
export const defaultAutomaticSettings = (): AutomaticSettings => ({ version: 1, enabled: false, destination: 'icloud', schedule: 'daily', wifiOnly: true, retention: 7 });
export function parseAutomaticSettings(raw: string | null): AutomaticSettings {
  if (raw === null) return defaultAutomaticSettings();
  const p = JSON.parse(raw);
  if (!p || Object.keys(p).sort().join(',') !== 'destination,enabled,retention,schedule,version,wifiOnly' || p.version !== 1 || p.enabled !== false ||
    !['icloud', 'google-drive'].includes(p.destination) || !['daily', 'weekly', 'monthly'].includes(p.schedule) || typeof p.wifiOnly !== 'boolean' || ![7, 15, 30].includes(p.retention)) throw Error('Automatic backup settings unavailable');
  return p;
}
export const CLOUD_PREREQUISITES = Object.freeze({
  icloud: 'Unavailable: requires a signed Apple app with iCloud capability, approved container/team entitlements, verified iCloud account access and native integration. Expo Go is not a verified automatic iCloud backup host.',
  'google-drive': 'Unavailable: requires owner-configured OAuth clients/redirects, verified account consent for drive.appdata, protected tokens and native/background integration. No Google account is connected.',
});
export const AUTOMATIC_KEY_PREREQUISITE = 'Enabling also requires protected encryption-key storage, verified recovery on another device, background access policy and safe disconnection. Your manual backup password is never saved or reused. Scheduling is best-effort; the OS may delay or skip work.';
export function automaticDue(last: string | null, now: string, schedule: AutomaticSettings['schedule']): boolean {
  const n = Date.parse(now); if (!Number.isFinite(n)) return false;
  if (last === null) return true;
  const previous = new Date(last); if (!Number.isFinite(previous.getTime()) || n < previous.getTime()) return false;
  const next = new Date(previous);
  if (schedule === 'monthly') {
    const day = previous.getUTCDate(); next.setUTCDate(1); next.setUTCMonth(next.getUTCMonth() + 1);
    const end = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate(); next.setUTCDate(Math.min(day, end));
  } else next.setUTCDate(next.getUTCDate() + (schedule === 'weekly' ? 7 : 1));
  return n >= next.getTime();
}
export function createAutomaticSettingsStore(port: { read(): Promise<string | null>; write(value: string): Promise<void> }) {
  return Object.freeze({ read: async () => parseAutomaticSettings(await port.read()), async write(value: AutomaticSettings) {
    const text = JSON.stringify(value); parseAutomaticSettings(text); await port.write(text);
    if (await port.read() !== text) throw Error('Automatic backup settings not confirmed');
  } });
}
