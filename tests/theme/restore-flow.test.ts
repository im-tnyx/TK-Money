import assert from 'node:assert/strict';
import test from 'node:test';
import { initialRestoreFlow, reduceRestoreFlow, requiresRestorePassword, type RestoreFlow } from '../../src/features/settings/restore-flow';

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
