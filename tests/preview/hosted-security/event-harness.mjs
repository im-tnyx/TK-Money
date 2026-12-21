// Executes as the disposable node UID inside a networkless hosted container.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { runSettledPreviewCommand } from '../../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs';
import { signalEventMetroGroup, withStartupLock } from '../../../scripts/codespaces/start-codespace-expo.mjs';

const launcher = '/usr/local/libexec/tk-money-preview/restricted-preview';
const checkout = '/var/lib/tk-money-preview/checkout';
const args = port => ['metro', 'fixture-owner', 'fixture-app',
  '00000000-0000-4000-8000-000000000001', String(port)];
const checkpoint = async () => {};

async function main() {
  if (process.getuid() === 0 || process.env.EXPO_TOKEN || process.env.GITHUB_TOKEN) {
    throw Error('FIXTURE_CONTROLLER_IDENTITY_DENIED');
  }
  if (process.argv[2] === 'signal') {
    const pid = Number(process.argv[3]);
    const ticks = process.argv[4];
    assert.ok(Number.isSafeInteger(pid) && pid > 1 && /^[1-9][0-9]*$/.test(ticks));
    await signalEventMetroGroup(pid, new Map([[pid, ticks]]), 'SIGTERM', checkpoint, true);
    return;
  }
  const state = mkdtempSync('/home/node/tk-hosted-custody-');
  try {
    if (process.argv[2] === 'timeout') {
      await assert.rejects(withStartupLock(state, () => runSettledPreviewCommand(
        launcher, args(8081), { cwd: checkout, checkpoint, timeout: 500, capture: false })),
      /ACTIVE_COMMAND_TIMEOUT/);
      assert.equal(existsSync(join(state, 'startup.lock')), false);
      await withStartupLock(state, async () => {});
      return;
    }
    if (process.argv[2] === 'descendant') {
      let heldAtOneSecond = false;
      const timer = setTimeout(() => {
        heldAtOneSecond = existsSync(join(state, 'startup.lock'));
      }, 1000);
      try {
        await assert.rejects(withStartupLock(state, () => runSettledPreviewCommand(
          launcher, args(8082), { cwd: checkout, checkpoint, timeout: 500, capture: false })),
        /ACTIVE_COMMAND_UNSETTLED/);
      } finally { clearTimeout(timer); }
      assert.equal(heldAtOneSecond, true, 'lock released before adopted descendant ECHILD');
      assert.equal(existsSync(join(state, 'startup.lock')), false);
      await withStartupLock(state, async () => {});
      return;
    }
    throw Error('FIXTURE_MODE_DENIED');
  } finally {
    rmSync(state, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
