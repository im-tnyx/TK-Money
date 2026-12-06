import assert from 'node:assert/strict';
import test from 'node:test';
import { ACCOUNT_GROUPS } from '../../src/features/accounts/account-setup-session';
import { createAccountGroupDisplayController, parseAccountGroupDescriptions } from '../../src/shared/account-groups/account-group-display';

test('the catalogue reuses six enabled Add Account groups and Borrowed-only Loan', () => {
  assert.deepEqual(ACCOUNT_GROUPS.map(({ id }) => id), ['cash', 'bank', 'credit-card', 'wallet', 'loan', 'investment']);
  assert.ok(ACCOUNT_GROUPS.every(({ enabled }) => enabled));
  assert.equal(ACCOUNT_GROUPS.find(({ id }) => id === 'loan')?.detail, 'Borrowed loans');
});

test('description preference defaults off, accepts only the versioned encoding and fails closed on malformed data', () => {
  assert.equal(parseAccountGroupDescriptions(null), false);
  assert.equal(parseAccountGroupDescriptions('off'), false);
  assert.equal(parseAccountGroupDescriptions('on'), true);
  for (const raw of ['', 'true', 'ON', ' on', '{"showDescriptions":true}']) {
    assert.throws(() => parseAccountGroupDescriptions(raw));
  }
});

test('controller hydrates lazily, commits only after durable write, rejects stale and overlapping writes', async () => {
  let reads = 0;
  let writes = 0;
  let stored: string | null = null;
  let finish: (() => void) | undefined;
  const store = {
    read: async () => { reads++; return stored; },
    write: (value: boolean) => {
      writes++;
      return new Promise<void>((resolve) => { finish = () => { stored = value ? 'on' : 'off'; resolve(); }; });
    },
  };
  const controller = createAccountGroupDisplayController(store);
  assert.equal(reads, 0);
  assert.equal(await controller.commit(true, controller.getSnapshot()), false);
  await Promise.all([controller.hydrate(), controller.hydrate()]);
  assert.equal(reads, 1);
  const before = controller.getSnapshot();
  assert.equal(before.showDescriptions, false);
  const pending = controller.commit(true, before);
  assert.equal(controller.getSnapshot().isSaving, true);
  assert.equal(controller.getSnapshot().showDescriptions, false);
  assert.equal(await controller.commit(true, before), false);
  assert.equal(writes, 1);
  finish!();
  assert.equal(await pending, true);
  assert.equal(controller.getSnapshot().showDescriptions, true);
  assert.equal(await controller.commit(false, before), false);
  assert.equal(await controller.commit(true, controller.getSnapshot()), false);
  const remount = createAccountGroupDisplayController(store);
  await remount.hydrate();
  assert.equal(remount.getSnapshot().showDescriptions, true);
  assert.equal(writes, 1);
});

test('read and malformed-value errors block writes; retry and write failure preserve committed value', async () => {
  let raw: string | null = 'corrupt';
  let readFails = true;
  let writeFails = true;
  let writes = 0;
  const controller = createAccountGroupDisplayController({
    read: async () => { if (readFails) throw Error('read failed'); return raw; },
    write: async (value) => { writes++; if (writeFails) throw Error('write failed'); raw = value ? 'on' : 'off'; },
  });
  await controller.hydrate();
  assert.equal(controller.getSnapshot().hasReadError, true);
  assert.equal(await controller.commit(true, controller.getSnapshot()), false);
  readFails = false;
  await controller.hydrate();
  assert.equal(controller.getSnapshot().hasReadError, true);
  assert.equal(controller.getSnapshot().isReady, false);
  assert.equal(await controller.commit(true, controller.getSnapshot()), false);
  assert.equal(writes, 0);
  raw = 'on';
  await controller.hydrate();
  assert.equal(controller.getSnapshot().hasReadError, false);
  assert.equal(controller.getSnapshot().showDescriptions, true);
  assert.equal(await controller.commit(false, controller.getSnapshot()), false);
  assert.equal(controller.getSnapshot().hasSaveError, true);
  assert.equal(controller.getSnapshot().showDescriptions, true);
  assert.equal(raw, 'on');
  writeFails = false;
  assert.equal(await controller.commit(false, controller.getSnapshot()), true);
  assert.equal(controller.getSnapshot().hasSaveError, false);
  assert.equal(controller.getSnapshot().showDescriptions, false);
  assert.equal(raw, 'off');
});
