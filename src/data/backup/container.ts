import packageInfo from '../../../package.json';
import { gcm } from '@noble/ciphers/aes.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import columns from './columns.json';
import { paymentReminderBackupSchema } from '../sqlite/account-upgrade';
import { BACKUP_PREFERENCE_KEYS, type PreferenceSnapshot } from './preference-keys';
import { MAX_BACKUP_BYTES, MAX_BACKUP_ROWS, type DatabaseSnapshot } from './snapshot';

export const BACKUP_ITERATIONS = 600_000;
export const MAX_CONTAINER_BYTES = MAX_BACKUP_BYTES * 2 + 4096;
export type BackupPayload = Readonly<{ format: 'tk-money-local-v1'; application: 'tk-money'; appVersion: string; schemaDigest: string; createdAt: string; database: DatabaseSnapshot; preferences: PreferenceSnapshot }>;
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function fail(): never { throw new Error('Backup verification failed'); }
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function fields(v: unknown, keys: string[]): v is Record<string, unknown> {
  return record(v) && equal(Object.keys(v).sort(), keys.sort());
}
export function requireBackupPassword(password: string): void {
  if (typeof password !== 'string' || password.length < 12 || password.length > 256 || /[\uD800-\uDFFF]/u.test(password)) {
    throw new Error('Use a password of 12–256 characters. Prefer several unrelated words.');
  }
}
/** Complete structural payload validation; captured finance is independently verified by its owner. */
export function validateBackupPayload(value: unknown): asserts value is BackupPayload {
  if (!fields(value, ['format', 'application', 'appVersion', 'schemaDigest', 'createdAt', 'database', 'preferences']) || value.format !== 'tk-money-local-v1' || value.application !== 'tk-money' ||
      typeof value.appVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(value.appVersion) ||
      typeof value.createdAt !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value.createdAt) ||
      !Number.isFinite(Date.parse(value.createdAt)) || new Date(value.createdAt).toISOString() !== value.createdAt) fail();
  const db = value.database;
  if (!fields(db, ['schemaVersion', 'schema', 'tables', 'accountCount', 'databaseBytes']) || db.schemaVersion !== 11 ||
      !equal(db.schema, paymentReminderBackupSchema()) || value.schemaDigest !== backupDigest(JSON.stringify(db.schema)) || !Array.isArray(db.tables) || db.tables.length !== Object.keys(columns).length ||
      !Number.isSafeInteger(db.databaseBytes) || (db.databaseBytes as number) < 0) fail();
  let rows = 0;
  for (const [i, [name, expected]] of Object.entries(columns).entries()) {
    const table = db.tables[i];
    if (!fields(table, ['name', 'columns', 'rows']) || table.name !== name || !equal(table.columns, expected) || !Array.isArray(table.rows)) fail();
    rows += table.rows.length;
    for (const row of table.rows) {
      if (!Array.isArray(row) || row.length !== expected.length) fail();
      for (const cell of row) {
        if (!fields(cell, ['type', 'value'])) fail();
        if (cell.type === 'null') { if (cell.value !== null) fail(); }
        else if (cell.type === 'text') { if (typeof cell.value !== 'string') fail(); }
        else if (cell.type === 'integer') {
          if (typeof cell.value !== 'string' || !/^(0|-?[1-9]\d*)$/.test(cell.value) || cell.value.length > 20) fail();
          const n = BigInt(cell.value); if (n < -9223372036854775808n || n > 9223372036854775807n) fail();
        } else fail();
      }
    }
  }
  if (rows > MAX_BACKUP_ROWS || db.accountCount !== db.tables.find((t: { name: string }) => t.name === 'accounts')?.rows.length ||
      db.tables.some((t: { name: string; rows: unknown[] }) => t.name.startsWith('pending_') && t.rows.length !== 0)) fail();
  if (!Array.isArray(value.preferences) || value.preferences.length !== BACKUP_PREFERENCE_KEYS.length) fail();
  value.preferences.forEach((entry, i) => {
    if (!Array.isArray(entry) || entry.length !== 2 || entry[0] !== BACKUP_PREFERENCE_KEYS[i] ||
        (entry[1] !== null && typeof entry[1] !== 'string')) fail();
  });
}
function encodePayload(payload: BackupPayload): Uint8Array {
  validateBackupPayload(payload);
  const bytes = utf8ToBytes(JSON.stringify(payload));
  if (bytes.length > MAX_BACKUP_BYTES) throw new Error('Backup exceeds 16 MiB limit');
  return bytes;
}
const header = (salt: string, nonce: string) => ({ format: 'tkmoneybackup', version: 1,
  cipher: 'AES-256-GCM', kdf: 'PBKDF2-HMAC-SHA-256', iterations: BACKUP_ITERATIONS, salt, nonce });
export async function sealBackup(payload: BackupPayload, password: string, random: (size: number) => Promise<Uint8Array>): Promise<string> {
  requireBackupPassword(password);
  const plaintext = encodePayload(payload);
  let key: Uint8Array | undefined;
  try {
    const salt = await random(16), nonce = await random(12);
    if (!(salt instanceof Uint8Array) || salt.length !== 16 || !(nonce instanceof Uint8Array) || nonce.length !== 12) fail();
    const metadata = header(bytesToHex(salt), bytesToHex(nonce));
    key = await pbkdf2Async(sha256, password, salt, { c: BACKUP_ITERATIONS, dkLen: 32, asyncTick: 10 });
    const ciphertext = gcm(key, nonce, utf8ToBytes(JSON.stringify(metadata))).encrypt(plaintext);
    return JSON.stringify({ metadata, ciphertext: bytesToHex(ciphertext) });
  } finally { key?.fill(0); plaintext.fill(0); }
}
function parseEncryptedEnvelope(container: string) {
  if (typeof container !== 'string' || container.length > MAX_CONTAINER_BYTES) fail();
  let envelope: unknown;
  try { envelope = JSON.parse(container); } catch { fail(); }
  if (!fields(envelope, ['metadata', 'ciphertext']) || !record(envelope.metadata)) fail();
  const meta = envelope.metadata;
  if (typeof meta.salt !== 'string' || !/^[a-f0-9]{32}$/.test(meta.salt) || typeof meta.nonce !== 'string' || !/^[a-f0-9]{24}$/.test(meta.nonce) ||
      !equal(meta, header(meta.salt, meta.nonce)) || typeof envelope.ciphertext !== 'string' ||
      envelope.ciphertext.length < 32 || envelope.ciphertext.length % 2 || !/^[a-f0-9]+$/.test(envelope.ciphertext)) fail();
  return { metadata: meta, salt: meta.salt, nonce: meta.nonce, ciphertext: envelope.ciphertext };
}
/** Detect only the exact supported envelope. This is structural inspection, not authentication. */
export function inspectBackupEncryption(container: string): 'on' {
  parseEncryptedEnvelope(container);
  return 'on';
}
export async function openBackup(container: string, password: string): Promise<BackupPayload> {
  requireBackupPassword(password);
  const envelope = parseEncryptedEnvelope(container);
  const key = await pbkdf2Async(sha256, password, hexToBytes(envelope.salt), { c: BACKUP_ITERATIONS, dkLen: 32, asyncTick: 10 });
  let plaintext: Uint8Array | undefined;
  try {
    plaintext = gcm(key, hexToBytes(envelope.nonce), utf8ToBytes(JSON.stringify(envelope.metadata))).decrypt(hexToBytes(envelope.ciphertext));
    if (plaintext.length > MAX_BACKUP_BYTES) fail();
    const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plaintext));
    validateBackupPayload(value);
    // Enforce canonical encoding, including no unknown fields or lossy values.
    const encoded = encodePayload(value);
    try { if (encoded.length !== plaintext.length || encoded.some((v, i) => v !== plaintext![i])) fail(); } finally { encoded.fill(0); }
    return value;
  } finally { key.fill(0); plaintext?.fill(0); }
}
export const backupDigest = (content: string) => bytesToHex(sha256(utf8ToBytes(content)));

export function makeBackupPayload(database: DatabaseSnapshot, preferences: PreferenceSnapshot, createdAt: string): BackupPayload {
  return { format: 'tk-money-local-v1', application: 'tk-money', appVersion: packageInfo.version,
    schemaDigest: backupDigest(JSON.stringify(database.schema)), createdAt, database, preferences };
}

/** Non-financial native capability probe. No password, file or financial payload. */
export async function verifyBackupCryptoCapabilities(random: (size: number) => Promise<Uint8Array>): Promise<void> {
  if (typeof TextEncoder !== 'function' || typeof TextDecoder !== 'function') throw new Error('Backup encoding unsupported');
  const key = await random(32);
  try {
    const nonce = await random(12);
    if (!(key instanceof Uint8Array) || key.length !== 32 || !(nonce instanceof Uint8Array) || nonce.length !== 12) fail();
    const test = utf8ToBytes('TK Money backup capability v1');
    const encrypted = gcm(key, nonce).encrypt(test);
    const decoded = gcm(key, nonce).decrypt(encrypted);
    if (decoded.length !== test.length || decoded.some((v, i) => v !== test[i])) fail();
  } finally { key.fill(0); }
}
