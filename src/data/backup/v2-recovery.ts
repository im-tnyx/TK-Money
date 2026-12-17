import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

/** Candidate external code only. Encoding and enrollment UI need independent review and owner approval. */
const prefix = 'TKR1';
const label = utf8ToBytes('tkmoneybackup-v2/recovery-code-checksum');
const identityLabel = utf8ToBytes('tkmoneybackup-v2/recovery-key-id');
function digest(labelBytes: Uint8Array, root: Uint8Array) {
  const input = new Uint8Array(labelBytes.length + root.length);
  input.set(labelBytes); input.set(root, labelBytes.length);
  try { return sha256(input); } finally { input.fill(0); }
}
function validRoot(root: Uint8Array) {
  if (!(root instanceof Uint8Array) || root.length !== 32) throw new Error('Invalid recovery root');
}
export function recoveryKeyId(root: Uint8Array): string {
  validRoot(root);
  return bytesToHex(digest(identityLabel, root).subarray(0, 16));
}
export function encodeRecoveryCode(root: Uint8Array): string {
  validRoot(root);
  const data = bytesToHex(root).toUpperCase();
  const checksum = bytesToHex(digest(label, root).subarray(0, 4)).toUpperCase();
  return `${prefix}-${data.match(/.{8}/g)!.join('-')}-${checksum}`;
}
export function decodeRecoveryCode(code: string): Uint8Array {
  if (typeof code !== 'string' || !/^TKR1(?:-[0-9A-F]{8}){9}$/.test(code)) throw new Error('Invalid recovery code');
  const groups = code.split('-');
  const root = hexToBytes(groups.slice(1, 9).join('').toLowerCase());
  const expected = bytesToHex(digest(label, root).subarray(0, 4)).toUpperCase();
  let difference = 0;
  for (let index = 0; index < 8; index++) difference |= expected.charCodeAt(index) ^ groups[9].charCodeAt(index);
  if (difference) { root.fill(0); throw new Error('Recovery code checksum mismatch'); }
  return root;
}
/** Randomness ownership transfers to this function. Returned mutable roots transfer to the caller.
 * JavaScript strings cannot be zeroized; the getter releases our reference on every terminal action. */
export async function prepareRecoveryEnrollment(random: (size: number) => Promise<Uint8Array>,
  options: { now?: () => number; lifetimeMs?: number } = {}) {
  const now = options.now ?? Date.now, lifetimeMs = options.lifetimeMs ?? 5 * 60_000;
  if (!Number.isSafeInteger(lifetimeMs) || lifetimeMs < 1 || lifetimeMs > 5 * 60_000) throw new Error('Invalid enrollment lifetime');
  const started = now(), expires = started + lifetimeMs;
  if (!Number.isSafeInteger(started) || !Number.isSafeInteger(expires)) throw new Error('Invalid enrollment clock');
  const generated = await random(32);
  let root: Uint8Array;
  try { validRoot(generated); root = generated.slice(); } finally { generated.fill(0); }
  let code = encodeRecoveryCode(root), state: 'pending' | 'confirmed' | 'cancelled' | 'expired' = 'pending';
  const keyId = recoveryKeyId(root);
  function clear(next: typeof state) { root.fill(0); code = ''; state = next; }
  function live() {
    if ((state === 'pending' || state === 'confirmed') && (now() >= expires || now() < started)) clear('expired');
    return state === 'pending' || state === 'confirmed';
  }
  // A timer also clears an abandoned enrollment without requiring another getter/callback.
  const timer = setTimeout(() => clear('expired'), Math.max(0, expires - now()));
  (timer as ReturnType<typeof setTimeout> & { unref?: () => void }).unref?.();
  return Object.freeze({ get code() { live(); return code; }, keyId, get status() { live(); return state; },
    confirm(candidate: string) {
      if (!live() || state !== 'pending') return false;
      let decoded: Uint8Array;
      try { decoded = decodeRecoveryCode(candidate); } catch { return false; }
      let difference = 0;
      for (let index = 0; index < 32; index++) difference |= decoded[index] ^ root[index];
      decoded.fill(0);
      if (difference || !live()) return false;
      state = 'confirmed'; code = ''; return true;
    },
    takeConfirmedRoot() {
      if (!live() || state !== 'confirmed') throw new Error('Recovery enrollment unconfirmed');
      const result = root.slice(); clearTimeout(timer); clear('cancelled'); return result;
    },
    cancel() { clearTimeout(timer); clear('cancelled'); },
  });
}
/** Review-only retirement admission: every retained artifact needs an independently retained external path. */
export function canRetireRecoveryKey(artifacts: readonly Readonly<{ recoveryKeyId: string; passwordKeyId: string | null }>[] | null,
  retainedRecoveryIds: ReadonlySet<string>, retainedPasswordIds: ReadonlySet<string>): boolean {
  return artifacts !== null && artifacts.every(artifact => retainedRecoveryIds.has(artifact.recoveryKeyId) ||
    (artifact.passwordKeyId !== null && retainedPasswordIds.has(artifact.passwordKeyId)));
}
