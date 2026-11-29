import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildRequestSummary } from '../../.github/scripts/eas/build-preview-summary.mjs';

const head = 'a'.repeat(40);
const build = platform => ({
  id: platform === 'ANDROID' ? '11111111-1111-1111-1111-111111111111' : '22222222-2222-2222-2222-222222222222',
  platform, status: 'IN_QUEUE', gitCommitHash: head, buildProfile: 'preview', distribution: 'INTERNAL',
  app: { id: '2c9820da-ab05-4bd0-9cf5-f6c646667cc5', slug: 'tanik', ownerAccount: { name: 'tnyx-23' } },
  artifacts: { buildUrl: 'https://private.example/signed-download' }, logFileUrls: ['private-log'],
});

test('build summary distinguishes accepted requests from completed installed apps and emits only safe links', () => {
  for (const [platform, builds] of [['android', [build('ANDROID')]], ['ios', [build('IOS')]],
    ['all', [build('ANDROID'), build('IOS')]]]) {
    const summary = buildRequestSummary(builds, head, platform);
    assert.match(summary, /completion and installation pending/);
    assert.match(summary, /--no-wait/);
    assert.ok(summary.includes(head) && builds.every(b => summary.includes(b.id)));
    assert.match(summary, /https:\/\/expo.dev\/accounts\/tnyx-23\/projects\/tanik\/builds\//);
    assert.doesNotMatch(summary, /private\.example|private-log/);
  }
});

test('build summary rejects partial, failed, foreign-project and wrong-commit submission results', () => {
  assert.throws(() => buildRequestSummary([build('ANDROID')], head, 'all'), /could not be verified/);
  for (const mutate of [b => b.status = 'ERRORED', b => b.gitCommitHash = 'b'.repeat(40),
    b => b.app.id = 'other-project', b => b.id = 'unsafe', b => b.buildProfile = 'production']) {
    const b = build('ANDROID'); mutate(b);
    assert.throws(() => buildRequestSummary([b], head, 'android'), /could not be verified/);
  }
});
