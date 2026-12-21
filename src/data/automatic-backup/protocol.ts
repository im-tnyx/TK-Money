import { backupDigest, openBackup, sealBackup, type BackupPayload } from '../backup/container';
import { automaticDue, type AutomaticSettings } from './policy';
/** No native key/provider issuer exists. Verified ports require separately
 * configured consent, protected credentials and independently recoverable keys. */
export async function runAutomaticBackup(settings: Omit<AutomaticSettings, 'enabled'> & { enabled: boolean }, port: {
  admission(): Promise<{ verified: boolean; consent: boolean; maintenance: boolean; wifi: boolean; accountId: string; keyRecoverable: boolean }>;
  lastSuccess(): Promise<string | null>; now(): string;
  exclusive<T>(work: () => Promise<T>): Promise<T>;
  capture(): Promise<BackupPayload>; protectedSecret(): Promise<string>; random(n: number): Promise<Uint8Array>;
  uploadUnique(ciphertext: string): Promise<{ id: string; accountId: string }>;
  download(id: string): Promise<string>;
  recordVerified(id: string, at: string, digest: string): Promise<void>;
}) {
  if (!settings.enabled) return 'disabled' as const;
  return port.exclusive(async () => {
    const a = await port.admission();
    if (!a.verified || !a.consent || a.maintenance || !a.accountId || !a.keyRecoverable || (settings.wifiOnly && !a.wifi)) return 'unavailable' as const;
    const now = port.now(); if (!automaticDue(await port.lastSuccess(), now, settings.schedule)) return 'not-due' as const;
    const payload = await port.capture(), secret = await port.protectedSecret();
    const encrypted = await sealBackup(payload, secret, port.random);
    const current = await port.admission();
    if (JSON.stringify(a) !== JSON.stringify(current)) return 'unavailable' as const;
    const saved = await port.uploadUnique(encrypted);
    if (saved.accountId !== a.accountId) throw Error('Cloud identity changed');
    const received = await port.download(saved.id);
    if (received !== encrypted || JSON.stringify(await openBackup(received, secret)) !== JSON.stringify(payload)) throw Error('Cloud backup not verified');
    const final = await port.admission(); if (JSON.stringify(final) !== JSON.stringify(a)) throw Error('Cloud identity changed');
    await port.recordVerified(saved.id, now, backupDigest(received)); return 'verified' as const;
  });
}
/** Preview only. No delete port: retention activation needs verified provider
 * ownership/consent and a safely verified replacement; no cloud deletion shipped. */
export function planRetention(records: readonly { id: string; owned: boolean; verified: boolean; createdAt: string }[], keep: 7 | 15 | 30, replacementId: string) {
  if (![7, 15, 30].includes(keep) || !records.some(r => r.id === replacementId && r.owned && r.verified)) return [];
  const valid = records.filter(r => r.owned && r.verified && Number.isFinite(Date.parse(r.createdAt))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (new Set(records.map(r => r.id)).size !== records.length) throw Error('Ambiguous retention inventory');
  return valid.slice(keep).filter(r => r.id !== replacementId).map(r => r.id);
}
/** Never deletes preserved backup objects or the only recovery key. */
export async function disconnectCompleteReset(port: { recoveryVerified(): Promise<boolean>; stopBackground(): Promise<void>; disconnect(): Promise<{ remoteRevoked: boolean }>; clearLocalCredentials(): Promise<void> }) {
  if (!await port.recoveryVerified()) throw Error('Preserved backup recovery unavailable');
  await port.stopBackground(); const result = await port.disconnect(); await port.clearLocalCredentials();
  return { localDisconnected: true, remoteRevoked: result.remoteRevoked };
}
