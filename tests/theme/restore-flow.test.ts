import assert from 'node:assert/strict';
import test from 'node:test';
import { initialRestoreFlow, reduceRestoreFlow, requiresRestorePassword, restoreLocationRows, type RestoreFlow } from '../../src/features/settings/restore-flow';

const candidate = { artifactId: 'a'.repeat(32), digest: 'b'.repeat(64), encryption: 'on' as const, bytes: 1024 };
test('supported detected encrypted backup requires authentication and advances through three stages', () => {
  for (const source of ['local', 'file'] as const) {
    const details = reduceRestoreFlow(initialRestoreFlow, { type: 'details', source, candidate });
    assert.equal(requiresRestorePassword(details), true);
    assert.equal(details.candidate, candidate);
    assert.equal(reduceRestoreFlow(details, { type: 'finish' }), details);
    const result = reduceRestoreFlow(details, { type: 'verified' });
    assert.equal(result.stage, 'result');
    assert.equal(requiresRestorePassword(result), false);
    assert.equal(reduceRestoreFlow(result, { type: 'finish' }).complete, true);
    assert.equal(reduceRestoreFlow(result, { type: 'reset' }), initialRestoreFlow);
  }
});
test('off render fixture hides password; unsupported mode cannot enter real details', () => {
  const fixture: RestoreFlow = { ...initialRestoreFlow, stage: 'details', source: 'local', encryption: 'off' };
  assert.equal(requiresRestorePassword(fixture), false);
  assert.equal(reduceRestoreFlow(fixture, { type: 'verified' }), fixture);
  const unsupported = { ...candidate, encryption: 'off' } as unknown as typeof candidate;
  assert.equal(reduceRestoreFlow(initialRestoreFlow, { type: 'details', source: 'local', candidate: unsupported }), initialRestoreFlow);
});
test('unknown format/source cannot bypass inspection or completion', () => {
  assert.equal(requiresRestorePassword(initialRestoreFlow), false);
  assert.equal(reduceRestoreFlow(initialRestoreFlow, { type: 'finish' }), initialRestoreFlow);
  assert.equal(reduceRestoreFlow(initialRestoreFlow, { type: 'verified' }), initialRestoreFlow);
});

test('local and system-picked file details never show a cloud account', () => {
  assert.deepEqual(restoreLocationRows('local'), [{ label: 'Location', value: 'Local Storage' }]);
  assert.deepEqual(restoreLocationRows('file'), [{ label: 'Location', value: 'Selected file' }]);
  assert.deepEqual(restoreLocationRows(null), []);
});
test('cloud details use only the provided account display identity', () => {
  assert.deepEqual(restoreLocationRows({ provider: 'google-drive', accountLabel: 'sample@example.invalid' }), [
    { label: 'Location', value: 'Google Drive' }, { label: 'Account', value: 'sample@example.invalid' },
  ]);
  assert.deepEqual(restoreLocationRows({ provider: 'icloud', accountLabel: 'Connected Apple Account' }), [
    { label: 'Location', value: 'iCloud' }, { label: 'Account', value: 'Connected Apple Account' },
  ]);
  for (const provider of ['google-drive', 'icloud'] as const) {
    assert.equal(restoreLocationRows({ provider, accountLabel: null })[1].value, 'Unavailable');
    assert.equal(restoreLocationRows({ provider, accountLabel: '   ' })[1].value, 'Unavailable');
  }
});
test('cloud display fixtures do not expand real restore source admission', () => {
  const invalid = { provider: 'icloud', accountLabel: 'Connected Apple Account' };
  assert.equal(initialRestoreFlow.source, null);
  assert.equal(requiresRestorePassword(initialRestoreFlow), false);
  assert.equal(restoreLocationRows(invalid as { provider: 'icloud'; accountLabel: string })[0].value, 'iCloud');
});
