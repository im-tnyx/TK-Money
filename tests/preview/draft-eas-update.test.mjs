import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import {
  assertUnmapped, draftBranch, draftSummary, requireDraftBundle, requireDraftSnapshot,
  requireIsolation, requireRuntimeFingerprints, resolveRuntimeFingerprints,
} from '../../.github/scripts/eas/draft-eas-update.mjs';

const head = 'a'.repeat(40);
const base = 'b'.repeat(40);
const repo = 'im-tnyx/TK-Money';
const updateId = '11111111-1111-1111-1111-111111111111';
const groupId = '22222222-2222-2222-2222-222222222222';
const pr = {
  number: 23, state: 'open', draft: true, user: { login: 'im-tnyx' },
  base: { ref: 'main', sha: base, repo: { full_name: repo } },
  head: { ref: 'feat/ui', sha: head, repo: { full_name: repo } },
};

test('final selection rejects invalid numbers, closed or ready PRs, forks, wrong owners and stale commits', () => {
  const verify = (snapshot, number = '23') => requireDraftSnapshot(snapshot, number, repo, head, base);
  assert.doesNotThrow(() => verify(pr));
  for (const snapshot of [
    { ...pr, state: 'closed' }, { ...pr, draft: false }, { ...pr, number: 24 },
    { ...pr, user: { login: 'someone-else' } },
    { ...pr, head: { ...pr.head, ref: 'main' } },
    { ...pr, head: { ...pr.head, repo: { full_name: 'fork/Tio-Money' } } },
    { ...pr, head: { ...pr.head, sha: base } },
    { ...pr, base: { ...pr.base, sha: head } },
    { ...pr, base: { ...pr.base, ref: 'other' } },
  ]) assert.throws(() => verify(snapshot), /eligibility or immutable/);
  for (const number of ['0', '02', '23/anything', '23\n']) {
    assert.throws(() => verify(pr, number), /positive integer/);
  }
});

test('draft branch is PR-scoped and must be unmapped from every EAS channel', () => {
  assert.equal(draftBranch('23'), 'pr-draft-23');
  assert.notEqual(draftBranch('24'), draftBranch('23'));
  const channel = (name, ids) => ({
    name, branchMapping: JSON.stringify({ version: 0, data: ids.map((branchId) => ({ branchId })) }),
  });
  assert.doesNotThrow(() => assertUnmapped([channel('production', [updateId])], 'pr-draft-23', groupId));
  assert.throws(() => assertUnmapped([channel('pr-preview', [updateId, groupId])], 'pr-draft-23', groupId), /associated/);
  assert.throws(() => assertUnmapped([channel('pr-draft-23', [])], 'pr-draft-23'), /associated/);
  assert.throws(() => assertUnmapped([{ branchMapping: '{"version":1}' }], 'pr-draft-23'), /unsupported/);
});

test('post-publication isolation requires the branch and detects mapping changes or inventory failure', () => {
  const branch = 'pr-draft-23';
  const row = { name: branch, id: groupId };
  const mapping = { name: 'production', branchMapping: JSON.stringify({ version: 0, data: [{ branchId: groupId }] }) };
  const inventory = (branches, channels) => (_eas, command) => command === 'branch:list' ? branches : channels;
  assert.doesNotThrow(() => requireIsolation('eas', branch, 'before', inventory([], [])));
  assert.doesNotThrow(() => requireIsolation('eas', branch, 'after', inventory([row], [])));
  for (const list of [inventory([], []), inventory([row, row], []), inventory([row], [mapping]),
    () => { throw new Error('Cannot inspect Expo branches and channel mappings.'); }]) {
    assert.throws(() => requireIsolation('eas', branch, 'after', list),
      /DRAFT_POST_PUBLISH_ISOLATION_FAILED.*may already exist on pr-draft-23.*before retrying/);
  }
});

test('secretless runtime resolution uses the EAS CLI 27.4.1 managed resolver for each native platform', () => {
  const calls = [];
  const execute = (cli, args) => {
    calls.push([cli, ...args]);
    return { status: 0, stdout: JSON.stringify({ runtimeVersion: args[2] === 'android' ? base : head }) };
  };
  assert.deepEqual(resolveRuntimeFingerprints('all', execute), { android: base, ios: head });
  assert.deepEqual(calls, ['android', 'ios'].map((target) => [
    'node_modules/.bin/expo-updates', 'runtimeversion:resolve', '--platform', target, '--workflow', 'managed',
  ]));
  assert.deepEqual(resolveRuntimeFingerprints('ios', execute), { ios: head });
  assert.throws(() => resolveRuntimeFingerprints('android', () => ({ status: 1 })), /DRAFT_RUNTIME_RESOLUTION_FAILED/);
  assert.throws(() => requireRuntimeFingerprints({ android: base }, 'all'), /DRAFT_RUNTIME_EXPECTATION_INVALID/);
  assert.throws(() => requireRuntimeFingerprints({ android: base, ios: head }, 'android'), /DRAFT_RUNTIME_EXPECTATION_INVALID/);
});

test('prebuilt artifact enforces platform and rejects traversal and symlink assets', () => {
  const root = mkdtempSync(join(tmpdir(), 'tk-ota-bundle-'));
  try {
    const write = (path, contents = '') => {
      mkdirSync(join(root, path, '..'), { recursive: true });
      writeFileSync(join(root, path), contents);
    };
    const metadata = { bundler: 'metro', fileMetadata: {
      android: { bundle: '_expo/static/js/android/entry-1.hbc', assets: [{ path: 'assets/abc', ext: 'png' }] },
      ios: { bundle: '_expo/static/js/ios/entry-2.hbc', assets: [] },
    } };
    const save = () => write('metadata.json', JSON.stringify(metadata));
    write(metadata.fileMetadata.android.bundle);
    write(metadata.fileMetadata.ios.bundle);
    write('assets/abc');
    save();
    requireDraftBundle(root, 'all');
    assert.throws(() => requireDraftBundle(root, 'android'), /native platforms/);
    delete metadata.fileMetadata.android;
    save();
    requireDraftBundle(root, 'ios');
    metadata.fileMetadata.ios.assets = [{ path: 'assets/../metadata.json', ext: 'png' }];
    save();
    assert.throws(() => requireDraftBundle(root, 'ios'), /unsafe path/);
    metadata.fileMetadata.ios.assets[0].path = 'assets/link';
    symlinkSync('../metadata.json', join(root, 'assets/link'));
    save();
    assert.throws(() => requireDraftBundle(root, 'ios'), /regular referenced/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('summary records only verified platform, SHA, runtime and update/group metadata', () => {
  const update = { id: updateId, group: groupId, gitCommitHash: head, branch: 'pr-draft-23',
    platform: 'android', runtimeVersion: base, manifestPermalink: 'https://ignored.example/signed' };
  const ios = { ...update, platform: 'ios', runtimeVersion: head };
  for (const [platform, updates, expected] of [['android', [update], { android: base }], ['ios', [ios], { ios: head }],
    ['all', [update, ios], { android: base, ios: head }]]) {
    const summary = draftSummary(updates, '23', head, platform, expected);
    assert.match(summary, /PR #23.*pr-draft-23/);
    assert.ok(summary.includes(head) && summary.includes(updateId) && Object.values(expected).every((hash) => summary.includes(hash)));
    assert.ok(summary.includes(`https://expo.dev/accounts/tnyx-23/projects/tanik/updates/${groupId}`));
    assert.doesNotMatch(summary, /ignored\.example/);
  }
  for (const candidate of [{ ...update, branch: 'production' }, { ...update, gitCommitHash: base },
    { ...update, runtimeVersion: '0.0.1' }, { ...update, group: 'unsafe' }]) {
    assert.throws(() => draftSummary([candidate], '23', head, 'android', { android: base }), /could not be safely verified/);
  }
  assert.throws(() => draftSummary([update], '23', head, 'all', { android: base, ios: head }), /could not be safely verified/);
  assert.throws(() => draftSummary([update, ios], '23', head, 'all', { android: head, ios: base }), /DRAFT_RUNTIME_MISMATCH.*android/);
  assert.throws(() => draftSummary([update, ios], '23', head, 'all', { android: base, ios: base }), /DRAFT_RUNTIME_MISMATCH.*ios/);
});

test('EAS preview scope rejects symlinks and a head carrying config older than the verified base', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-ota-scope-'));
  const scope = fileURLToPath(new URL('../../.github/scripts/eas/verify-eas-preview-scope.mjs', import.meta.url));
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const commit = (message) => {
    git('add', '.');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', message);
    return git('rev-parse', 'HEAD');
  };
  const check = (b, h, mode) => spawnSync(process.execPath, [scope, b, h, mode], { cwd: dir, encoding: 'utf8' });
  try {
    git('init', '-q', '-b', 'main');
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'app.json'), '{}');
    writeFileSync(join(dir, 'src/index.ts'), 'initial');
    const initial = commit('base');
    git('checkout', '-qb', 'draft');
    writeFileSync(join(dir, 'src/index.ts'), 'draft');
    const source = commit('draft change');
    assert.equal(check(initial, source, 'publish_draft_update').status, 0);
    symlinkSync('../app.json', join(dir, 'src/escape'));
    const linked = commit('symlink');
    assert.match(check(initial, linked, 'publish_draft_update').stderr, /without symlinks/);
    git('checkout', '-q', 'main');
    writeFileSync(join(dir, 'app.json'), '{"runtime":2}');
    const updated = commit('base configuration change');
    for (const mode of ['publish_update', 'build_preview', 'publish_draft_update']) {
      const stale = check(updated, source, mode);
      assert.equal(stale.status, 1);
      assert.match(stale.stderr, /permits app source/);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('EAS exports from a fresh selected checkout after tests and publishes its exact artifact', () => {
  const { load } = createRequire(import.meta.url)('js-yaml');
  const { jobs } = load(readFileSync(new URL('../../.github/workflows/eas-preview.yml', import.meta.url), 'utf8'));
  const commands = job => job.steps.map(step => step.run || '').join('\n');
  assert.deepEqual(jobs.prepare.needs, ['select', 'test']);
  assert.equal(jobs.test['runs-on'], 'ubuntu-latest');
  assert.equal(jobs.prepare['runs-on'], 'ubuntu-latest');
  assert.match(commands(jobs.test), /npm run preview:test/);
  assert.doesNotMatch(commands(jobs.test), /expo export/);
  assert.doesNotMatch(commands(jobs.prepare), /npm run (?:preview:test|test:theme|typecheck)/);
  for (const job of [jobs.test, jobs.prepare, jobs.publish]) {
    const guarded = job.steps.find(step => step.run?.includes('worktree add'));
    assert.equal(guarded.env.EXPECTED_HEAD, '${{ needs.select.outputs.head }}');
    assert.match(guarded.run, /worktree add --detach "\$RUNNER_TEMP\/source" "\$EXPECTED_HEAD"/);
    assert.ok(guarded.run.includes('verify-eas-preview-scope.mjs" "$EXPECTED_BASE" "$EXPECTED_HEAD"'));
    assert.doesNotMatch(guarded.run, /if .*OPERATION/);
  }
  const exporter = jobs.prepare.steps.find(step => step.run?.includes('expo export'));
  assert.equal(exporter['working-directory'], '${{ runner.temp }}/source');
  const upload = jobs.prepare.steps.find(step => step.uses?.startsWith('actions/upload-artifact@'));
  assert.equal(jobs.prepare.outputs.ota_artifact_id, '${{ steps.' + upload.id + '.outputs.artifact-id }}');
  const download = jobs.publish.steps.find(step => step.uses?.startsWith('actions/download-artifact@'));
  assert.equal(download.with['merge-multiple'], true);
  assert.equal(download.with['artifact-ids'], '${{ needs.prepare.outputs.ota_artifact_id }}');
});
