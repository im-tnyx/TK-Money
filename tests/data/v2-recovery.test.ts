import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { canRetireRecoveryKey, decodeRecoveryCode, encodeRecoveryCode, prepareRecoveryEnrollment,
  recoveryKeyId } from '../../src/data/backup/v2-recovery';

const random = async (size: number) => new Uint8Array(randomBytes(size));
test('candidate recovery code round trips exact root, identity and checksum with strict canonical encoding', () => {
  const root = new Uint8Array(32).fill(17), code = encodeRecoveryCode(root);
  assert.equal(code.split('-').length, 10);
  assert.deepEqual(decodeRecoveryCode(code), root);
  assert.match(recoveryKeyId(root), /^[a-f0-9]{32}$/);
  assert.notEqual(recoveryKeyId(new Uint8Array(32).fill(18)), recoveryKeyId(root));
  assert.throws(() => decodeRecoveryCode(code.replace(/.$/, code.endsWith('A') ? 'B' : 'A')));
  assert.throws(() => decodeRecoveryCode(code.toLowerCase()));
  assert.throws(() => decodeRecoveryCode(code + ' '));
  assert.throws(() => decodeRecoveryCode('TKR2' + code.slice(4)));
  root.fill(0);
});

test('interrupted enrollment never exposes a confirmed root; wrong confirmation fails closed', async () => {
  const draft = await prepareRecoveryEnrollment(random);
  assert.equal(draft.status, 'pending');
  assert.throws(() => draft.takeConfirmedRoot());
  assert.equal(draft.confirm(encodeRecoveryCode(new Uint8Array(32).fill(7))), false);
  draft.cancel(); assert.equal(draft.status, 'cancelled');
  assert.equal(draft.confirm(draft.code), false);
  assert.throws(() => draft.takeConfirmedRoot());
  const confirmed = await prepareRecoveryEnrollment(random);
  assert.equal(confirmed.confirm(confirmed.code), true);
  const root = confirmed.takeConfirmedRoot();
  assert.equal(recoveryKeyId(root), confirmed.keyId);
  assert.equal(confirmed.status, 'cancelled');
  assert.throws(() => confirmed.takeConfirmedRoot());
  root.fill(0);
});

test('key retirement cannot remove the last external recovery path of any retained artifact', () => {
  const old = '1'.repeat(32), next = '2'.repeat(32), password = '3'.repeat(32);
  const artifacts = [{ recoveryKeyId: old, passwordKeyId: null },
    { recoveryKeyId: next, passwordKeyId: password }];
  assert.equal(canRetireRecoveryKey(artifacts, new Set([next]), new Set([password])), false);
  assert.equal(canRetireRecoveryKey(artifacts, new Set([old, next]), new Set()), true);
  assert.equal(canRetireRecoveryKey(artifacts, new Set([old]), new Set([password])), true);
  assert.equal(canRetireRecoveryKey(artifacts, new Set([old]), new Set()), false);
});
