import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { MAX_BACKUP_BYTES } from './snapshot';

/** Inactive v2 authentication contract. No artifact writer, parser, or native key custody is exported. */
export const V2_SUITE = 'AES-256-GCM+HKDF-SHA-256+PBKDF2-HMAC-SHA-256';
export const V2_PASSWORD_ITERATIONS = 600_000;
export const MAX_V2_CONTAINER_BYTES = 2 * MAX_BACKUP_BYTES + 8192;
export type V2Mode = 'off' | 'on';
export type V2Header = Readonly<{ format: 'tkmoneybackup'; version: 2; suite: typeof V2_SUITE; mode: V2Mode;
  backupId: string; payloadNonce: string; recoveryKeyId: string }>;
export type V2RecipientDescriptor = Readonly<{ kind: 'device' | 'recovery'; keyId: string; wrapNonce: string }> |
  Readonly<{ kind: 'password'; keyId: string; wrapNonce: string; salt: string; iterations: typeof V2_PASSWORD_ITERATIONS }>;
export type V2Recipient = V2RecipientDescriptor & Readonly<{ wrappedKey: string }>;
const hex = (value: unknown, bytes: number) => typeof value === 'string' &&
  new RegExp('^[a-f0-9]{' + bytes * 2 + '}$').test(value);
const exact = (value: unknown, keys: readonly string[]) => !!value && typeof value === 'object' && !Array.isArray(value) &&
  JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...keys].sort());
function reject(): never { throw new Error('Unsupported v2 backup contract'); }

/** Strict header fields and fixed suite are checked before any KDF. */
export function canonicalV2Header(value: V2Header): string {
  if (!exact(value, ['format', 'version', 'suite', 'mode', 'backupId', 'payloadNonce', 'recoveryKeyId']) ||
    value.format !== 'tkmoneybackup' || value.version !== 2 || value.suite !== V2_SUITE ||
    (value.mode !== 'off' && value.mode !== 'on') || !hex(value.backupId, 16) ||
    !hex(value.payloadNonce, 12) || !hex(value.recoveryKeyId, 16)) reject();
  return JSON.stringify({ format: value.format, version: value.version, suite: value.suite, mode: value.mode,
    backupId: value.backupId, payloadNonce: value.payloadNonce, recoveryKeyId: value.recoveryKeyId });
}

export function canonicalV2Descriptor(value: V2RecipientDescriptor): string {
  if (!value || !['device', 'recovery', 'password'].includes(value.kind)) reject();
  const password = value.kind === 'password';
  if (!exact(value, password ? ['kind', 'keyId', 'wrapNonce', 'salt', 'iterations'] : ['kind', 'keyId', 'wrapNonce']) ||
    !hex(value.keyId, 16) || !hex(value.wrapNonce, 12)) reject();
  if (password && (!hex(value.salt, 16) || value.iterations !== V2_PASSWORD_ITERATIONS)) reject();
  return password
    ? JSON.stringify({ kind: value.kind, keyId: value.keyId, wrapNonce: value.wrapNonce,
      salt: value.salt, iterations: value.iterations })
    : JSON.stringify({ kind: value.kind, keyId: value.keyId, wrapNonce: value.wrapNonce });
}

function recipient(value: V2Recipient): Record<string, unknown> {
  if (!value || !exact(value, value.kind === 'password'
    ? ['kind', 'keyId', 'wrapNonce', 'salt', 'iterations', 'wrappedKey']
    : ['kind', 'keyId', 'wrapNonce', 'wrappedKey']) || !hex(value.wrappedKey, 48)) reject();
  const descriptor = { ...value } as Record<string, unknown>;
  delete descriptor.wrappedKey;
  return { ...JSON.parse(canonicalV2Descriptor(descriptor as V2RecipientDescriptor)), wrappedKey: value.wrappedKey };
}

/** The complete ordered recipient set, including encrypted DEKs, is authenticated by the payload tag. */
export function canonicalV2Manifest(header: V2Header, values: readonly V2Recipient[]): string {
  canonicalV2Header(header);
  if (!Array.isArray(values) || values.length !== (header.mode === 'on' ? 3 : 2)) reject();
  const expected = header.mode === 'on' ? ['device', 'recovery', 'password'] : ['device', 'recovery'];
  const normalized = values.map(recipient);
  if (normalized.some((row, index) => row.kind !== expected[index]) ||
    normalized[1].keyId !== header.recoveryKeyId ||
    new Set(normalized.map(row => row.keyId)).size !== normalized.length ||
    new Set(normalized.map(row => row.wrapNonce)).size !== normalized.length) reject();
  return JSON.stringify(normalized);
}

/** Wraps depend only on the header and their own descriptor; no circular manifest dependency. */
export function v2WrapAAD(header: V2Header, descriptor: V2RecipientDescriptor): Uint8Array {
  return utf8ToBytes(JSON.stringify({ context: 'tkmoneybackup-v2/dek-wrap',
    header: JSON.parse(canonicalV2Header(header)), descriptor: JSON.parse(canonicalV2Descriptor(descriptor)) }));
}
/** This AAD includes mode, artifact identity, and every recipient's authenticated ciphertext. */
export function v2PayloadAAD(header: V2Header, values: readonly V2Recipient[]): Uint8Array {
  return utf8ToBytes(JSON.stringify({ context: 'tkmoneybackup-v2/payload',
    header: JSON.parse(canonicalV2Header(header)), recipients: JSON.parse(canonicalV2Manifest(header, values)) }));
}
export function deriveV2WrapKey(root: Uint8Array, header: V2Header, descriptor: V2RecipientDescriptor): Uint8Array {
  if (!(root instanceof Uint8Array) || root.length !== 32) reject();
  return hkdf(sha256, root, hexToBytes(header.backupId), v2WrapAAD(header, descriptor), 32);
}

/** Structural fixture inspector only: this does not authenticate or enable v2 Restore. */
export function inspectV2StructureForReview(raw: string): Readonly<{ header: V2Header; recipients: readonly V2Recipient[]; ciphertext: string }> {
  if (typeof raw !== 'string' || raw.length > MAX_V2_CONTAINER_BYTES) reject();
  let value: unknown;
  try { value = JSON.parse(raw); } catch { reject(); }
  if (!exact(value, ['metadata', 'recipients', 'ciphertext'])) reject();
  const envelope = value as Record<string, unknown>;
  const header = envelope.metadata as V2Header, recipients = envelope.recipients as readonly V2Recipient[];
  const normalizedHeader = JSON.parse(canonicalV2Header(header)) as V2Header;
  const normalizedRecipients = JSON.parse(canonicalV2Manifest(header, recipients)) as V2Recipient[];
  const ciphertext = envelope.ciphertext;
  if (typeof ciphertext !== 'string' || ciphertext.length < 32 || ciphertext.length > 2 * MAX_BACKUP_BYTES + 32 ||
    ciphertext.length % 2 !== 0 || !/^[a-f0-9]+$/.test(ciphertext)) reject();
  if (raw !== JSON.stringify({ metadata: normalizedHeader, recipients: normalizedRecipients, ciphertext })) reject();
  return Object.freeze({ header: normalizedHeader, recipients: normalizedRecipients, ciphertext });
}
