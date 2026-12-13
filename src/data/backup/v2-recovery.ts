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
export async function prepareRecoveryEnrollment(random: (size: number) => Promise<Uint8Array>) {
  const generated = await random(32);
  validRoot(generated);
  const root = generated.slice();
  const code = encodeRecoveryCode(root), keyId = recoveryKeyId(root);
  let state: 'pending' | 'confirmed' | 'cancelled' = 'pending';
  return Object.freeze({ code, keyId, get status() { return state; },
    confirm(candidate: string) {
      if (state !== 'pending') return false;
      let decoded: Uint8Array;
      try { decoded = decodeRecoveryCode(candidate); } catch { return false; }
      let difference = 0;
      for (let index = 0; index < 32; index++) difference |= decoded[index] ^ root[index];
      decoded.fill(0);
      if (difference) return false;
      state = 'confirmed'; return true;
    },
    takeConfirmedRoot() {
      if (state !== 'confirmed') throw new Error('Recovery enrollment unconfirmed');
      const result = root.slice(); root.fill(0); state = 'cancelled'; return result;
    },
    cancel() { root.fill(0); state = 'cancelled'; },
  });
}
/** Review-only retirement admission: every retained artifact needs an independently retained external path. */
export function canRetireRecoveryKey(artifacts: readonly Readonly<{ recoveryKeyId: string; passwordKeyId: string | null }>[],
  retainedRecoveryIds: ReadonlySet<string>, retainedPasswordIds: ReadonlySet<string>): boolean {
  return artifacts.every(artifact => retainedRecoveryIds.has(artifact.recoveryKeyId) ||
    (artifact.passwordKeyId !== null && retainedPasswordIds.has(artifact.passwordKeyId)));
}
