import assert from 'node:assert/strict';
import { createCipheriv, pbkdf2Sync } from 'node:crypto';
import test from 'node:test';
import { gcm } from '@noble/ciphers/aes.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { hexToBytes, bytesToHex } from '@noble/hashes/utils.js';
import { V2_SUITE, V2_PASSWORD_ITERATIONS, MAX_V2_CONTAINER_BYTES, canonicalV2Manifest, deriveV2WrapKey,
  inspectV2StructureForReview, v2PayloadAAD, v2WrapAAD, type V2Header, type V2Recipient, type V2RecipientDescriptor } from '../../src/data/backup/v2-contract';

const id = (digit: string) => digit.repeat(32);
const nonce = (digit: string) => digit.repeat(24);
const root = (value: number) => new Uint8Array(32).fill(value);
const image = new TextEncoder().encode('synthetic six-group image; no user financial data');
const dataKey = root(41);
const enrollmentPassword = 'synthetic password for recovery';
const passwordSalt = id('6');
const passwordRoot = new Uint8Array(pbkdf2Sync(enrollmentPassword, hexToBytes(passwordSalt),
  V2_PASSWORD_ITERATIONS, 32, 'sha256'));
function nodeSeal(key: Uint8Array, iv: string, plaintext: Uint8Array, aad: Uint8Array): string {
  const cipher = createCipheriv('aes-256-gcm', key, hexToBytes(iv));
  cipher.setAAD(aad);
  return Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]).toString('hex');
}
function descriptor(value: V2Recipient): V2RecipientDescriptor {
  const { wrappedKey: _ciphertext, ...remaining } = value;
  return remaining;
}
function synthetic(mode: 'off' | 'on', backupId = id('1')) {
  const header: V2Header = { format: 'tkmoneybackup', version: 2, suite: V2_SUITE, mode,
    backupId, payloadNonce: nonce('2'), recoveryKeyId: id('4') };
  const entries: Array<{ descriptor: V2RecipientDescriptor; root: Uint8Array }> = [
    { descriptor: { kind: 'device', keyId: id('3'), wrapNonce: nonce('4') }, root: root(11) },
    { descriptor: { kind: 'recovery', keyId: id('4'), wrapNonce: nonce('5') }, root: root(12) },
  ];
  if (mode === 'on') entries.push({ descriptor: { kind: 'password', keyId: id('5'), wrapNonce: nonce('6'),
    salt: passwordSalt, iterations: V2_PASSWORD_ITERATIONS }, root: passwordRoot });
  const recipients = entries.map(({ descriptor: part, root: key }) => ({ ...part,
    wrappedKey: nodeSeal(deriveV2WrapKey(key, header, part), part.wrapNonce, dataKey, v2WrapAAD(header, part)) })) as V2Recipient[];
  const ciphertext = nodeSeal(dataKey, header.payloadNonce, image, v2PayloadAAD(header, recipients));
  const raw = JSON.stringify({ metadata: header, recipients, ciphertext });
  return { header, entries, recipients, ciphertext, raw };
}
function open(fixture: ReturnType<typeof synthetic>, index: number, key = fixture.entries[index].root,
  header = fixture.header, recipients = fixture.recipients): Uint8Array {
  const part = descriptor(recipients[index]);
  const wrapKey = deriveV2WrapKey(key, header, part);
  const unwrapped = gcm(wrapKey, hexToBytes(part.wrapNonce), v2WrapAAD(header, part)).decrypt(hexToBytes(recipients[index].wrappedKey));
  return gcm(unwrapped, hexToBytes(header.payloadNonce), v2PayloadAAD(header, recipients)).decrypt(hexToBytes(fixture.ciphertext));
}

test('independent Node AES-GCM seal opens with Noble from device, external recovery and enrolled-password roots', () => {
  assert.deepEqual(pbkdf2(sha256, enrollmentPassword, hexToBytes(passwordSalt),
    { c: V2_PASSWORD_ITERATIONS, dkLen: 32 }), passwordRoot);
  for (const mode of ['off', 'on'] as const) {
    const fixture = synthetic(mode);
    assert.deepEqual(inspectV2StructureForReview(fixture.raw).recipients, fixture.recipients);
    for (let i = 0; i < fixture.recipients.length; i++) assert.deepEqual(open(fixture, i), image);
    assert.throws(() => open(fixture, 1, root(99))); // New device without the external recovery code.
    if (mode === 'on') assert.throws(() => open(fixture, 2, root(99))); // Wrong password-derived KEK.
  }
});

test('mode downgrade, recipient removal, insertion and replacement cannot retain an authenticated payload', () => {
  const fixture = synthetic('on');
  const removed = fixture.recipients.slice(0, 2);
  assert.throws(() => v2PayloadAAD(fixture.header, removed));
  const downgraded: V2Header = { ...fixture.header, mode: 'off' };
  assert.throws(() => open(fixture, 1, fixture.entries[1].root, downgraded, removed));
  assert.throws(() => v2PayloadAAD(fixture.header, [...fixture.recipients, fixture.recipients[0]]));
  const replaced = [...fixture.recipients];
  replaced[2] = { ...replaced[2], wrappedKey: 'a'.repeat(96) };
  assert.throws(() => open(fixture, 0, fixture.entries[0].root, fixture.header, replaced));
  const other = synthetic('on', id('9'));
  const transplanted = [...fixture.recipients]; transplanted[2] = other.recipients[2];
  assert.throws(() => open(fixture, 0, fixture.entries[0].root, fixture.header, transplanted));
  assert.throws(() => open(fixture, 2, fixture.entries[2].root, fixture.header, transplanted));
});

test('artifact and metadata tampering, unsupported mode/version/suite and KDF work fail before derivation', () => {
  const fixture = synthetic('on');
  const altered = { ...fixture.header, backupId: id('8') };
  assert.throws(() => open(fixture, 0, fixture.entries[0].root, altered));
  for (const header of [{ ...fixture.header, mode: 'unknown' }, { ...fixture.header, version: 3 },
    { ...fixture.header, suite: 'AES-ECB' }, { ...fixture.header, payloadNonce: nonce('a').toUpperCase() }]) {
    assert.throws(() => v2PayloadAAD(header as V2Header, fixture.recipients));
  }
  const excessive = { ...fixture.recipients[2], iterations: 2_000_000 } as unknown as V2Recipient;
  assert.throws(() => canonicalV2Manifest(fixture.header, [...fixture.recipients.slice(0, 2), excessive]));
  assert.throws(() => canonicalV2Manifest(fixture.header,
    [fixture.recipients[0], { ...fixture.recipients[1], wrapNonce: fixture.recipients[0].wrapNonce }, fixture.recipients[2]]));
  assert.throws(() => inspectV2StructureForReview(fixture.raw.replace('"iterations":600000', '"iterations":2000000')));
});

test('review inspector rejects noncanonical, malformed and oversized v2 envelopes before crypto', () => {
  const fixture = synthetic('off');
  assert.ok(fixture.raw.length < MAX_V2_CONTAINER_BYTES);
  assert.throws(() => inspectV2StructureForReview(' ' + fixture.raw));
  assert.throws(() => inspectV2StructureForReview(fixture.raw.replace('"version":2', '"version":2,"extra":1')));
  assert.throws(() => inspectV2StructureForReview(fixture.raw.replace('"ciphertext":"', '"ciphertext":"ZZ')));
  assert.throws(() => inspectV2StructureForReview('x'.repeat(MAX_V2_CONTAINER_BYTES + 1)));
  assert.equal(bytesToHex(open(fixture, 1)), bytesToHex(image));
});
