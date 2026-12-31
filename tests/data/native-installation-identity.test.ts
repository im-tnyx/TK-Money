import assert from 'node:assert/strict';
import test from 'node:test';
import { createInstallationIdentity } from '../../src/platform/accounts/native-installation-identity';

test('mock native installation identity persists, reads back and rejects re-enrollment', async () => {
  let stored: string | null = null, writes = 0;
  const port = { read: async () => stored, async write(value: string) { stored = value; writes++; },
    async random(size: number) { assert.equal(size, 16); return new Uint8Array(16).fill(0xab); } };
  const first = createInstallationIdentity(port);
  await assert.rejects(first.issueFresh(false));
  const id = await first.issueFresh(true);
  assert.equal(id, 'ab'.repeat(16)); assert.equal(writes, 1);
  assert.equal(await createInstallationIdentity(port).verify(id), id);
  await assert.rejects(first.issueFresh(true));
  await assert.rejects(first.verify('cd'.repeat(16)));
  stored = null;
  await assert.rejects(first.verify(id));
});

test('mock native installation identity rejects failed readback and short random', async () => {
  const missing = createInstallationIdentity({ read: async () => null, async write() {},
    random: async () => new Uint8Array(16) });
  await assert.rejects(missing.issueFresh(true));
  const short = createInstallationIdentity({ read: async () => null, async write() {},
    random: async () => new Uint8Array(8) });
  await assert.rejects(short.issueFresh(true));
});
