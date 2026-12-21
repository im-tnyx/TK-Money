import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectBackupEncryption, BACKUP_ITERATIONS, MAX_CONTAINER_BYTES } from '../../src/data/backup/container';

const metadata = { format: 'tkmoneybackup', version: 1, cipher: 'AES-256-GCM', kdf: 'PBKDF2-HMAC-SHA-256', iterations: BACKUP_ITERATIONS, salt: 'a'.repeat(32), nonce: 'b'.repeat(24) };
const envelope = { metadata, ciphertext: 'c'.repeat(32) };
test('detects supported encrypted envelope structurally without password', () => {
  assert.equal(inspectBackupEncryption(JSON.stringify(envelope)), 'on');
});
test('missing, corrupt, unknown, downgrade and excessive envelopes fail closed', () => {
  for (const value of ['', '{', JSON.stringify({metadata: {...metadata, cipher: 'none'}, ciphertext: envelope.ciphertext}), JSON.stringify({metadata: {...metadata, version: 2}, ciphertext: envelope.ciphertext}), JSON.stringify({metadata: {...metadata, encryption: 'off'}, ciphertext: envelope.ciphertext}), JSON.stringify({...envelope, ciphertext: 'abc'}), JSON.stringify({format: 'tkmoneybackup', encryption: 'off'}), JSON.stringify({...envelope, extra: true}), 'x'.repeat(MAX_CONTAINER_BYTES + 1)]) {
    assert.throws(() => inspectBackupEncryption(value));
  }
});
