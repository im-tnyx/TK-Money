import { DriveProviderError } from './google-drive-errors';
import { backupDigest, openBackup, type BackupPayload } from './container';
import { inspectBackupVersionForReview, openV2Backup, type V2Credential } from './v2-container';
import { inspectV2StructureForReview, MAX_V2_CONTAINER_BYTES } from './v2-contract';
import { requireBackupDevelopment, type BackupDevelopmentAdmission } from './development-admission';
import { fitsUtf8 } from './byte-bounds';
import type { CloudAdmission, CloudPending, VerifiedLocalArtifact } from './cloud-coordinator';
import type { DriveHttp, DriveResponse } from '../../platform/backup/google-drive-http';
export type GoogleDriveCredentials = Readonly<{
  withAccessToken<T>(admission: CloudAdmission, work: (token: string, permissionId: string, assertCurrent: () => void) => Promise<T>): Promise<T>;
  invalidate(): void;
}>;
export { DriveProviderError } from './google-drive-errors';
const base = 'https://www.googleapis.com/drive/v3/';
const fields = 'id,name,size,mimeType,spaces,trashed,appProperties';
const validId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(value);
const hexId = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
function invalid(): never { throw new DriveProviderError('invalid'); }
function json(response: DriveResponse): Record<string, unknown> {
  if (!fitsUtf8(response.body, 256 * 1024)) invalid();
  let value: unknown; try { value = JSON.parse(response.body); } catch { invalid(); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(); return value as Record<string, unknown>;
}
function status(response: DriveResponse, allowMissing = false) {
  if (response.status >= 200 && response.status < 300 || allowMissing && response.status === 404) return;
  const code = response.status;
  let quota = false;
  if (code === 403) { try { quota = /storageQuotaExceeded|quotaExceeded/.test(JSON.stringify(json(response))); } catch { /* bounded error */ } }
  throw new DriveProviderError(code === 401 || code === 403 && !quota ? 'authorization' : code === 404 ? 'missing' : code === 409 ? 'conflict' :
    code === 429 ? 'rate-limit' : quota ? 'quota' : code >= 500 ? 'server' : 'invalid');
}
export type DriveInventoryItem = Readonly<{ remoteId: string; name: string; bytes: number; versionHint: 'v1' | 'v2' | 'unknown' }>;
function metadata(row: Record<string, unknown>) {
  if (!validId(row.id) || typeof row.name !== 'string' || row.name.length > 512 || !Array.isArray(row.spaces) || !row.spaces.includes('appDataFolder') ||
    row.trashed !== false || row.mimeType !== 'application/octet-stream' || typeof row.size !== 'string' || !/^\d{1,12}$/.test(row.size) ||
    Number(row.size) < 1 || Number(row.size) > MAX_V2_CONTAINER_BYTES) invalid();
  return { id: row.id, name: row.name, bytes: Number(row.size), appProperties: row.appProperties as Record<string, unknown> | undefined };
}
/** Explicit scope verification uses actual appDataFolder read access, not a configured/requested scope list. */
export async function verifyGoogleDriveAccess(http: DriveHttp, token: string): Promise<{ permissionId: string }> {
  const about = await http.request({ method: 'GET', url: base + 'about?fields=user(permissionId)', token, maximumBytes: 16 * 1024 }); status(about);
  const user = json(about).user as { permissionId?: unknown } | undefined; if (!validId(user?.permissionId)) invalid();
  const listing = await http.request({ method: 'GET', url: base + 'files?spaces=appDataFolder&pageSize=1&fields=files(id),nextPageToken&' + new URLSearchParams({ q: 'trashed=false' }), token, maximumBytes: 16 * 1024 });
  status(listing); if (!Array.isArray(json(listing).files)) invalid(); return { permissionId: user.permissionId };
}
export function createGoogleDriveProvider(admission: BackupDevelopmentAdmission, input: {
  http: DriveHttp; credentials: GoogleDriveCredentials;
  /** Composition reads the actual generation-bound durable journal BEFORE the effect. */
  pending(): Promise<CloudPending | null>;
}) {
  requireBackupDevelopment(admission);
  async function request(account: CloudAdmission, method: 'GET' | 'POST' | 'PUT', url: string, maximumBytes = 256 * 1024, body?: string, contentType?: string, uploadLength?: number): Promise<DriveResponse> {
    requireBackupDevelopment(admission); if (account.provider !== 'google-drive') invalid();
    try {
      return await input.credentials.withAccessToken(account, async (token, permissionId, assertCurrent) => {
        // Bind every operation to the verified Drive principal as well as the signed Google subject/session.
        const proof = await input.http.request({ method: 'GET', url: base + 'about?fields=user(permissionId)', token, maximumBytes: 16 * 1024 }); assertCurrent(); status(proof);
        if ((json(proof).user as { permissionId?: unknown })?.permissionId !== permissionId) invalid();
        assertCurrent(); // No new POST/PUT/read after an awaited principal probe loses admission.
        const result = await input.http.request({ method, url, token, maximumBytes, body, contentType, uploadLength }); status(result, method === 'GET'); return result;
      });
    } catch (error) {
      if (error instanceof DriveProviderError) { if (error.category === 'authorization') input.credentials.invalidate(); throw error; }
      throw new DriveProviderError('uncertain');
    }
  }
  async function checkedArtifact(artifact: VerifiedLocalArtifact) {
    if (!artifact || !hexId(artifact.id) || !fitsUtf8(artifact.content, MAX_V2_CONTAINER_BYTES) || backupDigest(artifact.content) !== artifact.digest) invalid();
    if (inspectV2StructureForReview(artifact.content).header.backupId !== artifact.id) invalid();
    await artifact.verifyRemote(artifact.content);
  }
  async function exact(account: CloudAdmission, remoteId: string) {
    if (!validId(remoteId)) invalid();
    const response = await request(account, 'GET', base + 'files/' + encodeURIComponent(remoteId) + '?fields=' + fields);
    if (response.status === 404) return null; const value = metadata(json(response)); if (value.id !== remoteId) invalid(); return value;
  }
  function match(account: CloudAdmission, operationId: string, artifact: VerifiedLocalArtifact, value: NonNullable<Awaited<ReturnType<typeof exact>>>) {
    const props = value.appProperties;
    if (value.name !== artifact.id + '.tkmoneybackup' || value.bytes !== artifact.content.length || !props || props.format !== 'tkmoneybackup' ||
      props.version !== '2' || props.operationId !== operationId || props.artifactId !== artifact.id || props.digest !== artifact.digest ||
      props.accountTag !== backupDigest(account.accountId) || props.connectionId !== account.connectionId) invalid();
  }
  return Object.freeze({
    async reserveRemote(account: CloudAdmission, operationId: string, artifact: VerifiedLocalArtifact) {
      if (!hexId(operationId)) invalid(); await checkedArtifact(artifact);
      const response = await request(account, 'GET', base + 'files/generateIds?count=1&space=appDataFolder&type=files&fields=ids,space');
      const value = json(response); if (value.space !== 'appDataFolder' || !Array.isArray(value.ids) || value.ids.length !== 1 || !validId(value.ids[0])) invalid(); return value.ids[0];
    },
    async uploadOnce(account: CloudAdmission, operationId: string, artifact: VerifiedLocalArtifact, remoteId?: string) {
      if (!hexId(operationId) || !validId(remoteId)) invalid(); await checkedArtifact(artifact);
      const pending = await input.pending();
      if (!pending || pending.phase !== 'uploading' || pending.provider !== account.provider || pending.accountId !== account.accountId ||
        pending.connectionId !== account.connectionId || pending.operationId !== operationId || pending.artifactId !== artifact.id ||
        pending.digest !== artifact.digest || pending.remoteId !== remoteId || pending.createdAt !== artifact.createdAt) invalid();
      const properties = { format: 'tkmoneybackup', version: '2', operationId, artifactId: artifact.id, digest: artifact.digest,
        accountTag: backupDigest(account.accountId), connectionId: account.connectionId };
      const info = { id: remoteId, name: artifact.id + '.tkmoneybackup', mimeType: 'application/octet-stream', parents: ['appDataFolder'], appProperties: properties };
      let response: DriveResponse;
      if (artifact.content.length <= 5 * 1024 * 1024 - 8192) {
        // Existing canonical encrypted envelope cannot contain this MIME delimiter.
        const boundary = 'tkmoney_v2_' + operationId;
        const body = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(info) +
          '\r\n--' + boundary + '\r\nContent-Type: application/octet-stream\r\n\r\n' + artifact.content + '\r\n--' + boundary + '--\r\n';
        response = await request(account, 'POST', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=' + fields,
          256 * 1024, body, 'multipart/related; boundary=' + boundary);
      } else {
        // One session initiation and one complete media PUT. Session URI remains transient; never journal/log it.
        // A lost response/308/410 is uncertain. Restart only performs exact-file-ID read-only reconciliation.
        const session = await request(account, 'POST', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=' + fields,
          16 * 1024, JSON.stringify(info), 'application/json; charset=UTF-8', artifact.content.length);
        if (typeof session.location !== 'string' || session.location.length > 4096) invalid();
        let location: URL; try { location = new URL(session.location); } catch { invalid(); }
        if (location.origin !== 'https://www.googleapis.com' || location.pathname !== '/upload/drive/v3/files' ||
          location.username || location.password || !location.searchParams.get('upload_id')) invalid();
        response = await request(account, 'PUT', location.href, 256 * 1024, artifact.content, 'application/octet-stream');
      }
      const created = metadata(json(response)); if (created.id !== remoteId) invalid(); match(account, operationId, artifact, created);
      const independent = await exact(account, remoteId); if (!independent) invalid(); match(account, operationId, artifact, independent);
      return remoteId;
    },
    async findRemote(account: CloudAdmission, operationId: string, remoteId?: string) {
      if (!remoteId) return null;
      const pending = await input.pending();
      if (!pending || !['uploading', 'observed', 'uncertain'].includes(pending.phase) || pending.provider !== account.provider ||
        pending.accountId !== account.accountId || pending.operationId !== operationId || pending.remoteId !== remoteId) invalid();
      const found = await exact(account, remoteId); if (!found) return null;
      const props = found.appProperties;
      if (!props || props.operationId !== operationId || props.connectionId !== pending.connectionId || props.artifactId !== pending.artifactId ||
        props.digest !== pending.digest || props.accountTag !== backupDigest(account.accountId)) invalid();
      return remoteId; // Never filename/operation search after an ambiguous create.
    },
    async readRemote(account: CloudAdmission, remoteId: string) {
      const info = await exact(account, remoteId); if (!info) throw new DriveProviderError('missing');
      const result = await request(account, 'GET', base + 'files/' + encodeURIComponent(remoteId) + '?alt=media', MAX_V2_CONTAINER_BYTES);
      if (result.status === 404 || !fitsUtf8(result.body, MAX_V2_CONTAINER_BYTES) || result.body.length !== info.bytes) invalid();
      inspectBackupVersionForReview(result.body); return result.body;
    },
    async listInventory(account: CloudAdmission): Promise<readonly DriveInventoryItem[]> {
      const result: DriveInventoryItem[] = [], pages = new Set<string>(), ids = new Set<string>(); let pageToken = '';
      for (let page = 0; page < 100; page++) {
        const query = new URLSearchParams({ spaces: 'appDataFolder', pageSize: '100', q: 'trashed=false', fields: 'nextPageToken,files(' + fields + ')' });
        if (pageToken) query.set('pageToken', pageToken);
        const response = await request(account, 'GET', base + 'files?' + query), value = json(response);
        if (!Array.isArray(value.files) || value.files.length > 100) invalid();
        for (const row of value.files) {
          const file = metadata(row); if (ids.has(file.id) || result.length >= 1024) invalid(); ids.add(file.id);
          result.push(Object.freeze({ remoteId: file.id, name: file.name, bytes: file.bytes,
            versionHint: file.appProperties?.version === '2' ? 'v2' : file.appProperties?.version === '1' ? 'v1' : 'unknown' }));
        }
        if (value.nextPageToken === undefined || value.nextPageToken === '') return Object.freeze(result);
        if (typeof value.nextPageToken !== 'string' || value.nextPageToken.length > 2048 || pages.has(value.nextPageToken)) invalid();
        pageToken = value.nextPageToken; pages.add(pageToken);
      }
      invalid();
    },
    async prepareRecovery(account: CloudAdmission, remoteId: string, credential: V2Credential): Promise<BackupPayload> {
      const raw = await this.readRemote(account, remoteId), version = inspectBackupVersionForReview(raw);
      if (version === 1) { if (credential.kind !== 'password') invalid(); return openBackup(raw, credential.password); }
      return openV2Backup(raw, credential); // Read-only authenticated payload; no destructive Restore binding.
    },
  });
}
