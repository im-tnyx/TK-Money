import { fitsUtf8, MAX_BACKUP_METADATA_BYTES } from './byte-bounds';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { requireBackupDevelopment, type BackupDevelopmentAdmission } from './development-admission';
import type { CloudAdmission, CloudJournal, CloudPending, CloudReceipt } from './cloud-coordinator';
import { MAX_V2_CONTAINER_BYTES } from './v2-contract';

/** Callback runs under one cross-runtime write transaction. A thrown callback changes nothing. */
export type AtomicBackupMetadata = Readonly<{
  transact<T>(work: (raw: string | null) => { next: string; result: T }): Promise<T>;
}>;
type State = { version: 1; generation: number; pendingGeneration: number | null; pending: CloudPending | null;
  receipts: CloudReceipt[]; operations: string[]; schedule: { admission: CloudAdmission; enabled: boolean; due: boolean; maintenance: boolean } | null };
const limit = MAX_BACKUP_METADATA_BYTES;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const exact = (v: unknown, keys: string[]): v is Record<string, unknown> => !!v && typeof v === 'object' &&
  !Array.isArray(v) && same(Object.keys(v).sort(), keys.sort());
const id = (v: unknown) => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v);
const digest = (v: unknown) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const text = (v: unknown) => typeof v === 'string' && v.length > 0 && v.length <= 512 && !/[\u0000-\u001f]/.test(v);
const time = (v: unknown): boolean => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const provider = (v: unknown) => v === 'google-drive' || v === 'icloud';
function reject(): never { throw new Error('Backup journal unavailable'); }
function validAdmission(v: unknown): v is CloudAdmission {
  return exact(v, ['provider', 'accountId', 'connectionId']) && provider(v.provider) && text(v.accountId) && text(v.connectionId);
}
function validPending(v: unknown): v is CloudPending {
  if (!exact(v, ['version', 'operationId', 'provider', 'accountId', 'connectionId', 'phase', 'artifactId', 'digest', 'createdAt', 'remoteId']) ||
    v.version !== 1 || !id(v.operationId) || !provider(v.provider) || !text(v.accountId) || !text(v.connectionId)) return false;
  const empty = v.artifactId === null && v.digest === null && v.createdAt === null;
  const image = id(v.artifactId) && digest(v.digest) && time(v.createdAt);
  if (v.phase === 'claimed') return empty && v.remoteId === null;
  if (v.phase === 'prepared') return image && v.remoteId === null;
  if (v.phase === 'reserved') return image && text(v.remoteId);
  if (v.phase === 'uploading') return image && (v.remoteId === null || text(v.remoteId));
  if (v.phase === 'observed') return image && text(v.remoteId);
  if (v.phase === 'uncertain') return (empty || image) && (v.remoteId === null || image && text(v.remoteId));
  return false;
}
function validReceipt(v: unknown): v is CloudReceipt {
  return exact(v, ['provider', 'accountId', 'remoteId', 'operationId', 'artifactId', 'createdAt', 'verifiedAt', 'bytes', 'digest']) &&
    provider(v.provider) && text(v.accountId) && text(v.remoteId) && id(v.operationId) && id(v.artifactId) &&
    time(v.createdAt) && time(v.verifiedAt) && digest(v.digest) && Number.isSafeInteger(v.bytes) &&
    (v.bytes as number) > 0 && (v.bytes as number) <= MAX_V2_CONTAINER_BYTES;
}
function validate(v: unknown): asserts v is State {
  if (!exact(v, ['version', 'generation', 'pendingGeneration', 'pending', 'receipts', 'operations', 'schedule']) || v.version !== 1 ||
    !Number.isSafeInteger(v.generation) || (v.generation as number) < 0 ||
    (v.pending === null ? v.pendingGeneration !== null : !validPending(v.pending) ||
      !Number.isSafeInteger(v.pendingGeneration) || (v.pendingGeneration as number) < 1 ||
      (v.pendingGeneration as number) > (v.generation as number)) || !Array.isArray(v.receipts) || v.receipts.length > 64 ||
    (!Array.isArray(v.operations) || v.operations.length > 1024 || !v.operations.every(id) || new Set(v.operations).size !== v.operations.length) ||
    !v.receipts.every(validReceipt) || new Set(v.receipts.map(r => JSON.stringify([r.provider, r.accountId]))).size !== v.receipts.length ||
    (v.schedule !== null && (!exact(v.schedule, ['admission', 'enabled', 'due', 'maintenance']) ||
      !validAdmission(v.schedule.admission) || ['enabled', 'due', 'maintenance'].some(k => typeof (v.schedule as Record<string, unknown>)[k] !== 'boolean')))) reject();
}
function mac(key: Uint8Array, body: string) {
  if (key.length !== 32) reject();
  return bytesToHex(hmac(sha256, key, utf8ToBytes('tkmoney-backup-journal-v1\n' + body)));
}
function encode(state: State, key: Uint8Array) {
  validate(state); const body = JSON.stringify(state); if (!fitsUtf8(body, limit)) reject();
  const raw = JSON.stringify({ version: 1, body, tag: mac(key, body) }); if (!fitsUtf8(raw, limit)) reject(); return raw;
}
function decode(raw: string | null, key: Uint8Array): State {
  if (raw === null || !fitsUtf8(raw, limit)) reject();
  let envelope: unknown;
  try { envelope = JSON.parse(raw); } catch { reject(); }
  if (!exact(envelope, ['version', 'body', 'tag']) || envelope.version !== 1 || typeof envelope.body !== 'string' || !digest(envelope.tag)) reject();
  const tag = mac(key, envelope.body); let difference = 0;
  for (let i = 0; i < tag.length; i++) difference |= tag.charCodeAt(i) ^ (envelope.tag as string).charCodeAt(i);
  if (difference) reject();
  let state: unknown; try { state = JSON.parse(envelope.body); } catch { reject(); }
  validate(state); if (encode(state, key) !== raw) reject(); return state;
}
/** HMAC detects edits, not restoration of a complete older database + matching custody state. No anti-rollback claim. */
export function createDurableCloudJournal(admission: BackupDevelopmentAdmission, storage: AtomicBackupMetadata,
  withIntegrity: <T>(work: (key: Uint8Array) => Promise<T>) => Promise<T>) {
  requireBackupDevelopment(admission);
  async function transaction<T>(work: (state: State) => T, generation?: number): Promise<T> {
    requireBackupDevelopment(admission);
    return withIntegrity(key => storage.transact(raw => {
      const state = decode(raw, key);
      if (generation !== undefined && state.generation !== generation) reject();
      const result = work(state); return { next: encode(state, key), result };
    }));
  }
  return Object.freeze({
    /** Explicit genesis only; missing authenticated inventory is never treated as empty on ordinary reads. */
    async initializeVerifiedEmpty() {
      await withIntegrity(key => storage.transact(raw => {
        if (raw !== null) reject();
        return { next: encode({ version: 1, generation: 0, pendingGeneration: null, pending: null, receipts: [], operations: [], schedule: null }, key), result: undefined };
      }));
    },
    async fenceRuntime() {
      const generation = await transaction(s => { if (s.generation >= Number.MAX_SAFE_INTEGER) reject(); return ++s.generation; });
      function expected(s: State, p: CloudPending) { if (!validPending(p) || !same(s.pending, p)) reject(); }
      function owned(s: State, p: CloudPending) { expected(s, p); if (s.pendingGeneration !== generation) reject(); }
      const journal: CloudJournal = Object.freeze({
        pending: () => transaction(s => s.pending, generation),
        claim: record => transaction(s => {
          if (!validPending(record) || record.phase !== 'claimed') reject();
          if (s.pending || s.operations.includes(record.operationId)) return false;
          if (s.operations.length >= 1024) reject(); s.operations.push(record.operationId);
          s.pending = record; s.pendingGeneration = generation; return true;
        }, generation),
        advance: (before, next) => transaction(s => {
          expected(s, before); if (!validPending(next)) reject();
          const a = { ...before, phase: next.phase, remoteId: next.remoteId, artifactId: next.artifactId, digest: next.digest, createdAt: next.createdAt };
          if (!same(a, next)) reject();
          const own = s.pendingGeneration === generation;
          const allowed = own && before.phase === 'claimed' && next.phase === 'prepared' ||
            own && before.phase === 'prepared' && next.phase === 'reserved' && before.artifactId === next.artifactId &&
              before.digest === next.digest && before.createdAt === next.createdAt ||
            own && ['uploading', 'observed'].includes(before.phase) && next.phase === 'uncertain' && same({ ...before, phase: 'uncertain' }, next) ||
            ['uploading', 'uncertain', 'observed'].includes(before.phase) && !!before.artifactId && next.phase === 'observed' &&
              before.artifactId === next.artifactId && before.digest === next.digest && before.createdAt === next.createdAt &&
              (before.remoteId === null || before.remoteId === next.remoteId);
          if (!allowed) reject();
          s.pending = next; // Reconciliation may observe a fenced operation, never re-upload it.
        }, generation),
        beginUpload: (before, kind) => transaction(s => {
          owned(s, before); if (!['prepared', 'reserved'].includes(before.phase) || !['manual', 'scheduled'].includes(kind)) reject();
          if (kind === 'scheduled') {
            const schedule = s.schedule;
            if (!schedule || !schedule.enabled || !schedule.due || !schedule.maintenance ||
              !same(schedule.admission, { provider: before.provider, accountId: before.accountId, connectionId: before.connectionId })) return null;
            schedule.due = false;
          }
          s.pending = { ...before, phase: 'uploading' }; return s.pending;
        }, generation),
        abandonBeforeUpload: before => transaction(s => {
          owned(s, before); if (!['claimed', 'prepared', 'reserved'].includes(before.phase)) reject(); s.pending = null; s.pendingGeneration = null;
        }, generation),
        recoverInactiveBeforeUpload: before => transaction(s => {
          expected(s, before);
          if (s.pendingGeneration === generation || !(['claimed', 'prepared', 'reserved'].includes(before.phase) ||
            before.phase === 'uncertain' && before.artifactId === null && before.remoteId === null)) return false;
          s.pending = null; s.pendingGeneration = null; return true;
        }, generation),
        complete: (before, receipt) => transaction(s => {
          expected(s, before);
          if (before.phase !== 'observed' || !validReceipt(receipt) || receipt.operationId !== before.operationId ||
            receipt.provider !== before.provider || receipt.accountId !== before.accountId || receipt.remoteId !== before.remoteId ||
            receipt.artifactId !== before.artifactId || receipt.digest !== before.digest || receipt.createdAt !== before.createdAt) reject();
          s.receipts = s.receipts.filter(r => r.provider !== receipt.provider || r.accountId !== receipt.accountId);
          if (s.receipts.length >= 64) reject(); s.receipts.push(receipt); s.pending = null; s.pendingGeneration = null;
        }, generation),
        latest: account => transaction(s => {
          if (!validAdmission(account)) reject();
          return s.receipts.find(r => r.provider === account.provider && r.accountId === account.accountId) ?? null;
        }, generation),
      });
      return Object.freeze({ generation, journal,
        configureSchedule: (schedule: State['schedule']) => transaction(s => { s.schedule = schedule; }, generation) });
    },
  });
}
