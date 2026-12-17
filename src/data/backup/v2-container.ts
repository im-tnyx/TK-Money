import { gcm } from '@noble/ciphers/aes.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { inspectBackupEncryption, requireBackupPassword, validateBackupPayload, type BackupPayload } from './container';
import { MAX_BACKUP_BYTES } from './snapshot';
import { V2_PASSWORD_ITERATIONS, V2_SUITE, canonicalV2Header, canonicalV2Manifest, deriveV2WrapKey,
  inspectV2StructureForReview, v2PayloadAAD, v2WrapAAD, type V2Header, type V2Mode,
  type V2Recipient, type V2RecipientDescriptor } from './v2-contract';
import { decodeRecoveryCode, recoveryKeyId } from './v2-recovery';

/** Inactive candidate: no native, UI, Restore, file, provider or scheduler binding. */
export type V2Roots = Readonly<{
  device: Readonly<{ keyId: string; root: Uint8Array }>;
  recovery: Readonly<{ root: Uint8Array }>;
  password?: Readonly<{ keyId: string; root: Uint8Array; salt: Uint8Array }>;
}>;
export type V2Credential = Readonly<{ kind: 'device'; keyId: string; root: Uint8Array }> |
  Readonly<{ kind: 'recovery-code'; code: string }> |
  Readonly<{ kind: 'password'; password: string }> |
  Readonly<{ kind: 'password-root'; keyId: string; root: Uint8Array }>;
const fixedHex = (value: string, count: number) => typeof value === 'string' &&
  new RegExp(`^[a-f0-9]{${count * 2}}$`).test(value);
function fail(): never { throw new Error('V2 backup authentication failed'); }
async function randomBytes(random: (size: number) => Promise<Uint8Array>, size: number) {
  const value = await random(size);
  if (!(value instanceof Uint8Array) || value.length !== size) fail();
  try { return value.slice(); } finally { value.fill(0); }
}
function validateRoots(mode: V2Mode, roots: V2Roots) {
  if (!roots || !(roots.device?.root instanceof Uint8Array) || roots.device.root.length !== 32 ||
    !(roots.recovery?.root instanceof Uint8Array) || roots.recovery.root.length !== 32 ||
    !fixedHex(roots.device.keyId, 16) ||
    (mode === 'on') !== !!roots.password ||
    (roots.password && (!(roots.password.root instanceof Uint8Array) || roots.password.root.length !== 32 ||
      !(roots.password.salt instanceof Uint8Array) || roots.password.salt.length !== 16 ||
      !fixedHex(roots.password.keyId, 16)))) fail();
}
export async function deriveV2PasswordRoot(password: string, salt: Uint8Array): Promise<Uint8Array> {
  requireBackupPassword(password);
  if (!(salt instanceof Uint8Array) || salt.length !== 16) fail();
  const encoded = utf8ToBytes(password);
  try { return await pbkdf2Async(sha256, encoded, salt, { c: V2_PASSWORD_ITERATIONS, dkLen: 32, asyncTick: 10 }); }
  finally { encoded.fill(0); }
}
function requireBoundedPayload(value: unknown) {
  let bytes = 0;
  function count(v: unknown, depth: number) {
    if (depth > 20 || bytes > MAX_BACKUP_BYTES) fail();
    if (typeof v === 'string') {
      bytes += 2;
      for (let i = 0; i < v.length; i++) {
        const c = v.charCodeAt(i);
        if (c < 32 || c >= 0xd800 && c <= 0xdfff) {
          if (c >= 0xd800 && c <= 0xdbff && i + 1 < v.length && v.charCodeAt(i + 1) >= 0xdc00 && v.charCodeAt(i + 1) <= 0xdfff) { bytes += 4; i++; }
          else bytes += c === 8 || c === 9 || c === 10 || c === 12 || c === 13 ? 2 : 6;
        } else bytes += c === 34 || c === 92 ? 2 : c < 128 ? 1 : c < 2048 ? 2 : 3;
        if (bytes > MAX_BACKUP_BYTES) fail();
      }
    } else if (v === null) bytes += 4;
    else if (typeof v === 'number' || typeof v === 'boolean') bytes += String(v).length;
    else if (Array.isArray(v)) { bytes += 2 + Math.max(0, v.length - 1); for (const entry of v) count(entry, depth + 1); }
    else if (v && typeof v === 'object') {
      const entries = Object.entries(v); bytes += 2 + Math.max(0, entries.length - 1);
      for (const [key, entry] of entries) { count(key, depth + 1); bytes++; count(entry, depth + 1); }
    } else fail();
    if (bytes > MAX_BACKUP_BYTES) fail();
  }
  count(value, 0);
}
export async function sealV2Backup(payload: BackupPayload, mode: V2Mode, roots: V2Roots,
  random: (size: number) => Promise<Uint8Array>): Promise<string> {
  if (mode !== 'off' && mode !== 'on') fail();
  validateRoots(mode, roots);
  validateBackupPayload(payload);
  requireBoundedPayload(payload); // Count UTF-8 JSON bytes without allocating the serialized payload.
  const plaintext = utf8ToBytes(JSON.stringify(payload));
  if (plaintext.length > MAX_BACKUP_BYTES) { plaintext.fill(0); fail(); }
  let dek: Uint8Array | undefined, backupId: Uint8Array | undefined, payloadNonce: Uint8Array | undefined;
  try {
    dek = await randomBytes(random, 32);
    backupId = await randomBytes(random, 16);
    payloadNonce = await randomBytes(random, 12);
    const header: V2Header = { format: 'tkmoneybackup', version: 2, suite: V2_SUITE, mode,
      backupId: bytesToHex(backupId), payloadNonce: bytesToHex(payloadNonce), recoveryKeyId: recoveryKeyId(roots.recovery.root) };
    canonicalV2Header(header);
    const entries: Array<{ kind: 'device' | 'recovery' | 'password'; keyId: string; root: Uint8Array;
      salt?: Uint8Array }> = [
      { kind: 'device', keyId: roots.device.keyId, root: roots.device.root },
      { kind: 'recovery', keyId: header.recoveryKeyId, root: roots.recovery.root },
    ];
    if (roots.password) entries.push({ kind: 'password', keyId: roots.password.keyId,
      root: roots.password.root, salt: roots.password.salt });
    const recipients: V2Recipient[] = [];
    const usedNonces = new Set<string>([header.payloadNonce]);
    for (const entry of entries) {
      const nonce = await randomBytes(random, 12);
      try {
        const wrapNonce = bytesToHex(nonce);
        if (usedNonces.has(wrapNonce)) fail();
        usedNonces.add(wrapNonce);
        const descriptor: V2RecipientDescriptor = entry.kind === 'password'
          ? { kind: 'password', keyId: entry.keyId, wrapNonce, salt: bytesToHex(entry.salt!),
            iterations: V2_PASSWORD_ITERATIONS }
          : { kind: entry.kind, keyId: entry.keyId, wrapNonce };
        const key = deriveV2WrapKey(entry.root, header, descriptor);
        try { recipients.push({ ...descriptor,
          wrappedKey: bytesToHex(gcm(key, nonce, v2WrapAAD(header, descriptor)).encrypt(dek)) }); }
        finally { key.fill(0); }
      } finally { nonce.fill(0); }
    }
    canonicalV2Manifest(header, recipients);
    const ciphertext = bytesToHex(gcm(dek, payloadNonce, v2PayloadAAD(header, recipients)).encrypt(plaintext));
    const raw = JSON.stringify({ metadata: header, recipients, ciphertext });
    inspectV2StructureForReview(raw);
    return raw;
  } finally { plaintext.fill(0); dek?.fill(0); backupId?.fill(0); payloadNonce?.fill(0); }
}
function descriptor(value: V2Recipient): V2RecipientDescriptor {
  const { wrappedKey: _wrappedKey, ...fields } = value;
  return fields;
}
export async function openV2Backup(raw: string, credential: V2Credential): Promise<BackupPayload> {
  const envelope = inspectV2StructureForReview(raw); // Bounds, version, KDF work and canonical fields before any KDF.
  const { header, recipients } = envelope;
  let index = -1, root: Uint8Array | undefined;
  try {
    if (credential.kind === 'device') {
      index = 0;
      if (credential.keyId !== recipients[index].keyId || !(credential.root instanceof Uint8Array) || credential.root.length !== 32) fail();
      root = credential.root.slice();
    } else if (credential.kind === 'recovery-code') {
      index = 1;
      root = decodeRecoveryCode(credential.code);
      if (recoveryKeyId(root) !== header.recoveryKeyId) fail();
    } else if (credential.kind === 'password' || credential.kind === 'password-root') {
      if (header.mode !== 'on') fail();
      index = 2;
      const part = recipients[index];
      if (part.kind !== 'password') fail();
      if (credential.kind === 'password') root = await deriveV2PasswordRoot(credential.password, hexToBytes(part.salt));
      else {
        if (credential.keyId !== part.keyId || !(credential.root instanceof Uint8Array) || credential.root.length !== 32) fail();
        root = credential.root.slice();
      }
    } else fail();
    const part = recipients[index], partDescriptor = descriptor(part);
    const wrapKey = deriveV2WrapKey(root, header, partDescriptor);
    let dek: Uint8Array | undefined, plaintext: Uint8Array | undefined;
    try {
      dek = gcm(wrapKey, hexToBytes(part.wrapNonce), v2WrapAAD(header, partDescriptor)).decrypt(hexToBytes(part.wrappedKey));
      if (dek.length !== 32) fail();
      plaintext = gcm(dek, hexToBytes(header.payloadNonce), v2PayloadAAD(header, recipients))
        .decrypt(hexToBytes(envelope.ciphertext));
      if (plaintext.length > MAX_BACKUP_BYTES) fail();
      const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plaintext));
      validateBackupPayload(value);
      const encoded = utf8ToBytes(JSON.stringify(value));
      try {
        if (encoded.length !== plaintext.length || encoded.some((byte, position) => byte !== plaintext![position])) fail();
      } finally { encoded.fill(0); }
      return value;
    } finally { wrapKey.fill(0); dek?.fill(0); plaintext?.fill(0); }
  } finally { root?.fill(0); }
}
/** Strict version routing; malformed v2 is never passed to the v1 decoder. */
export function inspectBackupVersionForReview(raw: string): 1 | 2 {
  if (typeof raw !== 'string' || raw.length > 2 * MAX_BACKUP_BYTES + 8192) fail();
  let value: unknown;
  try { value = JSON.parse(raw); } catch { fail(); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail();
  const metadata = (value as { metadata?: unknown }).metadata;
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) fail();
  const version = (metadata as { version?: unknown }).version;
  if (version === 1) { inspectBackupEncryption(raw); return 1; }
  if (version === 2) { inspectV2StructureForReview(raw); return 2; }
  fail();
}
