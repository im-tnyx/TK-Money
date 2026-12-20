import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import expoProject from '../../config/expo-project.cjs';
import { buildRequestSummary } from '../../.github/scripts/eas/build-preview-summary.mjs';

const { resolveExpoProject } = expoProject;
const head = 'a'.repeat(40);
const build = (platform, project = resolveExpoProject()) => ({
  id: platform === 'ANDROID' ? '11111111-1111-1111-1111-111111111111' : '22222222-2222-2222-2222-222222222222',
  platform, status: 'IN_QUEUE', gitCommitHash: head, buildProfile: 'preview', distribution: 'INTERNAL',
  app: { id: project.projectId, slug: project.slug, ownerAccount: { name: project.owner } },
  artifacts: { buildUrl: 'https://private.example/signed-download' }, logFileUrls: ['private-log'],
});

test('build summary distinguishes accepted requests from completed installed apps and emits only safe links', () => {
  const { owner, slug } = resolveExpoProject();
  for (const [platform, builds] of [['android', [build('ANDROID')]], ['ios', [build('IOS')]],
    ['all', [build('ANDROID'), build('IOS')]]]) {
    const summary = buildRequestSummary(builds, head, platform);
    assert.match(summary, /completion and installation pending/);
    assert.match(summary, /--no-wait/);
    assert.ok(summary.includes(head) && builds.every(b => summary.includes(b.id)));
    assert.ok(summary.includes(`https://expo.dev/accounts/${owner}/projects/${slug}/builds/`));
    assert.doesNotMatch(summary, /private\.example|private-log/);
  }
});

test('a different valid deployment identity produces its own verified build summary', () => {
  const project = { owner: 'other-owner', slug: 'other-slug',
    projectId: '11111111-1111-4111-8111-111111111111' };
  const script = `import { buildRequestSummary } from './.github/scripts/eas/build-preview-summary.mjs';
    console.log(buildRequestSummary(JSON.parse(process.argv[1]), process.argv[2], 'android'));`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script,
    JSON.stringify([build('ANDROID', project)]), head], {
    cwd: new URL('../../', import.meta.url), encoding: 'utf8', timeout: 15000,
    env: { ...process.env, EXPO_OWNER: project.owner, EXPO_SLUG: project.slug,
      EAS_PROJECT_ID: project.projectId },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes(`https://expo.dev/accounts/${project.owner}/projects/${project.slug}/builds/`));
});

test('build summary rejects partial, failed, foreign-project and wrong-commit submission results', () => {
  assert.throws(() => buildRequestSummary([build('ANDROID')], head, 'all'), /could not be verified/);
  for (const mutate of [b => b.status = 'ERRORED', b => b.gitCommitHash = 'b'.repeat(40),
    b => b.app.id = 'other-project', b => b.id = 'unsafe', b => b.buildProfile = 'production']) {
    const b = build('ANDROID'); mutate(b);
    assert.throws(() => buildRequestSummary([b], head, 'android'), /could not be verified/);
  }
});
