import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createSharedV11ReminderOwner } from '../../src/data/accounts/shared-v11-reminder-owner';
import { makeBackupPayload, backupDigest } from '../../src/data/backup/container';
import { sealV2Backup, openV2Backup } from '../../src/data/backup/v2-container';
import { encodeRecoveryCode } from '../../src/data/backup/v2-recovery';
import { inspectV2StructureForReview } from '../../src/data/backup/v2-contract';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import type { DriveHttp, DriveRequest, DriveResponse } from '../../src/platform/backup/google-drive-http';
import type { CloudAdmission } from '../../src/data/backup/cloud-coordinator';
import { fixture, seedSix, driver, at } from './data-backup-financial';
export const driveAccount: CloudAdmission = { provider: 'google-drive', accountId: 'synthetic-subject', connectionId: '4'.repeat(32) };
export function fakeDrive() {
  const sessions = new Map<string, Record<string, unknown>>();
  const requests: DriveRequest[] = [], objects = new Map<string, { metadata: Record<string, unknown>; content: string }>();
  let ids = 0, uploads = 0, uploadStatus = 200, lost = false, tamper = false, permissionId = 'synthetic-permission', pageSize = 100;
  const http: DriveHttp = { async request(request): Promise<DriveResponse> {
    requests.push(request); const url = new URL(request.url), id = url.pathname.split('/').at(-1)!;
    const out = (body: unknown, status = 200) => ({ status, body: JSON.stringify(body) });
    if (id === 'about') return out({ user: { permissionId } });
    if (id === 'generateIds') return out({ ids: ['synthetic-remote-' + ++ids], space: 'appDataFolder' });
    if (request.method === 'POST' && url.searchParams.get('uploadType') === 'resumable') {
      const meta = JSON.parse(request.body!); const session = 'synthetic-session-' + meta.id; sessions.set(session, meta);
      return { status: 200, body: '', location: 'https://www.googleapis.com/upload/drive/v3/files?upload_id=' + session };
    }
    if (request.method === 'PUT') {
      const meta = sessions.get(url.searchParams.get('upload_id')!)!; if (!meta) return out({}, 410); uploads++;
      const content = request.body!, metadata = { id: meta.id, name: meta.name, size: String(content.length), mimeType: meta.mimeType,
        spaces: ['appDataFolder'], trashed: false, appProperties: meta.appProperties };
      objects.set(meta.id as string, { content, metadata }); return out(metadata);
    }
    if (request.method === 'POST') {
      uploads++;
      const boundary = request.contentType!.split('boundary=')[1], parts = request.body!.split('--' + boundary);
      const meta = JSON.parse(parts[1].split('\r\n\r\n')[1].trim()), content = parts[2].split('\r\n\r\n')[1].slice(0, -2);
      if (uploadStatus !== 200 && uploadStatus !== 409) return out({ error: { errors: [{ reason: uploadStatus === 403 ? 'storageQuotaExceeded' : 'synthetic' }] } }, uploadStatus);
      if (objects.has(meta.id)) return out({}, 409);
      const metadata = { id: meta.id, name: meta.name, size: String(content.length), mimeType: meta.mimeType,
        spaces: ['appDataFolder'], trashed: false, appProperties: meta.appProperties };
      objects.set(meta.id, { metadata, content });
      if (uploadStatus === 409) return out({}, 409);
      if (lost) throw new Error('synthetic lost create response');
      return out(metadata);
    }
    if (id === 'files') {
      const start = Number(url.searchParams.get('pageToken') ?? 0), values = [...objects.values()].map(x => x.metadata), limit = Math.min(Number(url.searchParams.get('pageSize')), pageSize);
      return out({ files: values.slice(start, start + limit), ...(start + limit < values.length ? { nextPageToken: String(start + limit) } : {}) });
    }
    const found = objects.get(id); if (!found) return out({}, 404);
    return url.searchParams.get('alt') === 'media' ? { status: 200, body: tamper ? found.content.slice(0, -2) + '00' : found.content } : out(found.metadata);
  } };
  return { http, requests, objects, counts: () => ({ ids, uploads }),
    setStatus(value: number) { uploadStatus = value; }, setLost(value: boolean) { lost = value; }, setTamper(value: boolean) { tamper = value; },
    setPermission(value: string) { permissionId = value; }, setPageSize(value: number) { pageSize = value; } };
}
export async function driveImage(work: (value: Awaited<ReturnType<typeof image>>) => Promise<void>) {
  await fixture(async path => { await seedSix(path); const value = await image(path); await work(value); });
}
async function image(path: string) {
  const owner = createSharedV11ReminderOwner(async () => driver(path));
  try {
    await owner.initialize(); const preferences = BACKUP_PREFERENCE_KEYS.map((key, index) => [key, index % 2 ? null : '{ "synthetic": true }'] as const);
    const payload = makeBackupPayload(await owner.captureBackup(), preferences, at), root = new Uint8Array(randomBytes(32)), device = new Uint8Array(randomBytes(32));
    const code = encodeRecoveryCode(root);
    let content: string;
    try { content = await sealV2Backup(payload, 'off', { device: { keyId: '1'.repeat(32), root: device }, recovery: { root } }, async size => new Uint8Array(randomBytes(size))); }
    finally { root.fill(0); device.fill(0); }
    const artifact = { id: inspectV2StructureForReview(content).header.backupId, createdAt: payload.createdAt, content, digest: backupDigest(content),
      async verifyRemote(raw: string) { assert.deepEqual(await openV2Backup(raw, { kind: 'recovery-code', code }), payload); } };
    return { artifact, code, payload };
  } finally { await owner.close(); }
}
