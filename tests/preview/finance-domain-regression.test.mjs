import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

// The existing mobile workflow discovers preview tests but does not yet run
// the domain suite directly. Keep this explicit bridge until dedicated CI owns
// the domain gate. Run the installed, locked tsx loader; never install packages.
const root = fileURLToPath(new URL('../../', import.meta.url));
const domainDir = join(root, 'tests', 'domain');

test('Finance Domain: execute the full TypeScript domain suite', { timeout: 150_000 }, () => {
  const files = readdirSync(domainDir, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.test.ts'))
    .map(entry => join(domainDir, entry.name)).sort();
  assert.ok(files.length >= 29, 'Expected at least the 29 Finance Domain Core test files');

  // The child owns its own Node test context and reports actual TAP totals.
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', '--test-reporter=tap', ...files], {
    cwd: root, env, encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  assert.equal(result.signal, null, `Domain test runner terminated: ${result.signal}`);
  assert.equal(result.status, 0, `Domain suite failed:\n${result.stdout}\n${result.stderr}`);

  const totals = Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'].map(key => {
    const matches = [...result.stdout.matchAll(new RegExp(`^# ${key} (\\d+)\\r?$`, 'gm'))];
    assert.equal(matches.length, 1, `Missing or ambiguous domain TAP total: ${key}`);
    return [key, Number(matches[0][1])];
  }));
  assert.ok(totals.tests >= 263, 'Expected at least the 263 Finance Domain Core tests');
  assert.equal(totals.pass, totals.tests, 'Every discovered domain test must pass');
  for (const key of ['fail', 'cancelled', 'skipped', 'todo']) assert.equal(totals[key], 0, `Unexpected domain ${key}`);
  console.log(`Finance Domain suite: files=${files.length} tests=${totals.tests} pass=${totals.pass} fail=${totals.fail} cancelled=${totals.cancelled} skipped=${totals.skipped} todo=${totals.todo}`);
});
