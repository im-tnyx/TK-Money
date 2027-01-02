import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import expoProject from '../../config/expo-project.cjs';

import {
  assertUnmapped, draftBranch, draftSummary, requireDraftBundle, requireDraftSnapshot,
  requireIsolation, requireRuntimeFingerprints, resolveRuntimeFingerprints,
} from '../../.github/scripts/eas/draft-eas-update.mjs';

const { resolveExpoProject } = expoProject;

const head = 'a'.repeat(40);
const base = 'b'.repeat(40);
const repo = 'im-tnyx/TK-Money';
const updateId = '11111111-1111-1111-1111-111111111111';
const groupId = '22222222-2222-2222-2222-222222222222';
const pr = {
  number: 23, state: 'open', draft: true, user: { login: 'im-tnyx', id: 271889561 },
  base: { ref: 'main', sha: base, repo: { full_name: repo, id: 1475367706, owner: { id: 271889561 } } },
  head: { ref: 'feat/ui', sha: head, repo: { full_name: repo, id: 1475367706, owner: { id: 271889561 } } },
};

test('final selection rejects invalid numbers, closed or ready PRs, forks, wrong owners and stale commits', () => {
  const verify = (snapshot, number = '23') => requireDraftSnapshot(snapshot, number, repo, head, base);
  assert.doesNotThrow(() => verify(pr));
  for (const snapshot of [
    { ...pr, state: 'closed' }, { ...pr, draft: false }, { ...pr, number: 24 },
    { ...pr, user: { login: 'someone-else' } },
    { ...pr, head: { ...pr.head, ref: 'main' } },
    { ...pr, head: { ...pr.head, repo: { full_name: 'fork/unrelated-repo' } } },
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
  const { owner, slug } = resolveExpoProject();
  const update = { id: updateId, group: groupId, gitCommitHash: head, branch: 'pr-draft-23',
    platform: 'android', runtimeVersion: base, manifestPermalink: 'https://ignored.example/signed' };
  const ios = { ...update, platform: 'ios', runtimeVersion: head };
  for (const [platform, updates, expected] of [['android', [update], { android: base }], ['ios', [ios], { ios: head }],
    ['all', [update, ios], { android: base, ios: head }]]) {
    const summary = draftSummary(updates, '23', head, platform, expected);
    assert.match(summary, /PR #23.*pr-draft-23/);
    assert.ok(summary.includes(head) && summary.includes(updateId) && Object.values(expected).every((hash) => summary.includes(hash)));
    assert.ok(summary.includes(`https://expo.dev/accounts/${owner}/projects/${slug}/updates/${groupId}`));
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

test('ready OTA independently verifies exact branch, commit, platforms and runtime fingerprints', async () => {
  const { readySummary } = await import('../../.github/scripts/eas/draft-eas-update.mjs');
  const update = { id: updateId, group: groupId, gitCommitHash: head, branch: 'tk-preview',
    platform: 'android', runtimeVersion: base, manifestPermalink: 'https://ignored.example/signed' };
  const summary = readySummary([update], '23', head, 'android', { android: base });
  assert.match(summary, /Ready PR OTA published/);
  assert.match(summary, /tk-preview/);
  assert.doesNotMatch(summary, /ignored\.example/);
  assert.throws(() => readySummary([{ ...update, branch: 'production' }], '23', head, 'android', { android: base }), /could not be safely verified/);
  assert.throws(() => readySummary([{ ...update, gitCommitHash: base }], '23', head, 'android', { android: base }), /could not be safely verified/);
  assert.throws(() => readySummary([update], '23', head, 'android', { android: head }), /READY_RUNTIME_MISMATCH/);
  assert.throws(() => readySummary([update], '23', head, 'all', { android: base, ios: head }), /could not be safely verified/);
});

test('EAS CLI lock requires exact version and registry sha512 integrity for every package', async () => {
  const { requireLockedEasCli } = await import('../../.github/scripts/eas/verify-eas-cli-lock.mjs');
  const manifest = JSON.parse(readFileSync(new URL('../../.github/preview-eas-cli/package.json', import.meta.url)));
  const lock = JSON.parse(readFileSync(new URL('../../.github/preview-eas-cli/package-lock.json', import.meta.url)));
  assert.doesNotThrow(() => requireLockedEasCli(manifest, lock));
  const tampered = () => structuredClone(lock);
  for (const entry of [
    { resolved: 'https://untrusted.example/eas.tgz' },
    { resolved: 'https://registry.npmjs.org@untrusted.example/eas.tgz' },
    { integrity: 'sha1-invalid' }, { link: true },
  ]) {
    const copy = tampered();
    Object.assign(copy.packages['node_modules/eas-cli'], entry);
    assert.throws(() => requireLockedEasCli(manifest, copy), /EAS_CLI_LOCK_REGISTRY_OR_INTEGRITY_DENIED/);
  }
  const copy = tampered();
  copy.packages['node_modules/eas-cli'].version = '0.0.0';
  assert.throws(() => requireLockedEasCli(manifest, copy), /EAS_CLI_LOCK_VERSION_DENIED/);
});

test('publisher transitive security updates use declared parent ranges without minimatch overrides', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../.github/preview-eas-cli/package.json', import.meta.url)));
  const { packages } = JSON.parse(readFileSync(new URL('../../.github/preview-eas-cli/package-lock.json', import.meta.url)));
  const semver = createRequire(import.meta.url)('semver');
  for (const name of ['glob', '@oclif/core']) {
    const parent = packages['node_modules/'+name];
    const child = packages['node_modules/'+name+'/node_modules/minimatch'];
    assert.equal(manifest.overrides[name+'@'+parent.version]?.minimatch, undefined);
    assert.ok(semver.satisfies(child.version,parent.dependencies.minimatch),name);
    if(name==='glob') assert.ok(semver.gte(child.version,'11.0.25'));
  }
  for (const [name,minimum] of [['cross-spawn','7.1.1'],['js-yaml','3.15.3'],['@isaacs/nonrecursive-glob-match','1.1.11']]) {
    const version=packages['node_modules/'+name].version;
    assert.ok(semver.gte(version,minimum),name);
    const parents=Object.values(packages).filter(parent=>parent.dependencies?.[name]);
    assert.ok(parents.length>0 && parents.every(parent=>semver.satisfies(version,parent.dependencies[name])),name);
  }
});

test('reusable publisher explicitly resolves only the named protected Environment secret', () => {
  const { load } = createRequire(import.meta.url)('js-yaml');
  const caller = load(readFileSync(new URL('../../.github/workflows/expo-pr-preview.yml', import.meta.url), 'utf8'));
  const worker = load(readFileSync(new URL('../../.github/workflows/eas-preview.yml', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(caller.on), ['workflow_dispatch']);
  assert.deepEqual(caller.jobs.eas_preview.secrets, { EXPO_TOKEN: '${{ secrets.EXPO_TOKEN }}' });
  assert.equal(caller.jobs.eas_preview.environment, undefined);
  assert.equal(caller.jobs.eas_preview.env, undefined);
  // The caller-wide structure must contain no other reference to this secret.
  // Check all current/future non-publisher jobs, not only their step env keys.
  const { jobs: callerJobs, ...callerConfig } = caller;
  assert.doesNotMatch(JSON.stringify(callerConfig), /EXPO_TOKEN/);
  for (const [id, job] of Object.entries(callerJobs)) {
    if (id === 'eas_preview') {
      const { secrets, ...config } = job;
      assert.deepEqual(secrets, { EXPO_TOKEN: '${{ secrets.EXPO_TOKEN }}' });
      assert.doesNotMatch(JSON.stringify(config), /EXPO_TOKEN/);
    } else {
      assert.doesNotMatch(JSON.stringify(job), /EXPO_TOKEN/);
      assert.equal(job.secrets, undefined);
    }
  }
  assert.deepEqual(Object.keys(worker.on), ['workflow_call']);
  assert.deepEqual(Object.keys(worker.on.workflow_call.secrets), ['EXPO_TOKEN']);
  assert.equal(worker.on.workflow_call.secrets.EXPO_TOKEN.required, true);
  assert.equal(worker.jobs.publish.environment, 'tk-money-eas-preview-trusted');
  assert.equal(worker.env.EXPO_TOKEN, undefined);
  const publication = worker.jobs.publish.steps.find(step => step.env?.EXPO_TOKEN);
  assert.equal(publication.env.EXPO_TOKEN, '${{ secrets.EXPO_TOKEN }}');
  for (const [id, job] of Object.entries(worker.jobs)) {
    assert.equal(job.env?.EXPO_TOKEN, undefined);
    if (id !== 'publish') assert.equal(job.environment, undefined);
    for (const step of job.steps) {
      if (step !== publication) assert.doesNotMatch(JSON.stringify(step), /EXPO_TOKEN/);
    }
  }
});

test('manual preview gates require complete conjunctions and reject unauthorized dispatch contexts', () => {
  const { load } = createRequire(import.meta.url)('js-yaml');
  const caller = load(readFileSync(new URL('../../.github/workflows/expo-pr-preview.yml', import.meta.url), 'utf8'));
  const worker = load(readFileSync(new URL('../../.github/workflows/eas-preview.yml', import.meta.url), 'utf8'));
  const owner = "github.actor == 'im-tnyx'";
  const trigger = "github.triggering_actor == 'im-tnyx'";
  const main = "github.ref == 'refs/heads/main'";
  const first = "github.run_attempt == '1'";
  const dispatch = "github.event_name == 'workflow_dispatch'";
  const repo = "(github.repository == 'im-tnyx/TK-Money' || github.repository == 'im-tnyx/tnik')";
  const repositoryId = "github.repository_id == '1475367706'";
  const ownerId = "github.repository_owner_id == '271889561'";
  const identity = [repo, repositoryId, ownerId];
  const live = "inputs.operation == 'codespaces_live'";
  const stop = "inputs.operation == 'codespaces_stop'";
  const eligible = "needs.codespaces_eligibility.result == 'success'";
  const approved = "needs.codespaces_eligibility.outputs.approved == 'true'";
  const eas = `contains(fromJSON('["publish_update","publish_draft_update","build_preview"]'), inputs.operation)`;
  const expected = {
    eas_preview: [...identity, dispatch, main, owner, trigger, first, eas],
    codespaces_eligibility: [...identity, main, first, dispatch, live, owner, trigger],
    codespaces_live: [...identity, main, first, dispatch, live, owner, trigger, eligible, approved],
    codespaces_stop: [...identity, main, dispatch, stop, owner, trigger, first],
  };
  assert.deepEqual(Object.keys(caller.jobs).sort(), Object.keys(expected).sort());
  // Pin the complete conjunction, including operators. A presence-only regex
  // would allow an accidental OR, a negation, or an extra permissive condition.
  const clauses = expression => expression.trim().split(/\s*&&\s*/);
  for (const [id, terms] of Object.entries(expected)) {
    assert.deepEqual(clauses(caller.jobs[id].if), terms, id);
  }
  assert.deepEqual(clauses(worker.jobs.select.if), [...identity, main, owner, trigger, first]);
  // Interpret only the pinned predicates against synthetic contexts; this is
  // a contract fixture, not an implementation of GitHub's expression engine.
  const fixture = { actor: 'im-tnyx', triggeringActor: 'im-tnyx',
    ref: 'refs/heads/main', attempt: '1', event: 'workflow_dispatch',
    repository: 'im-tnyx/TK-Money', repositoryId: '1475367706', ownerId: '271889561', operation: 'publish_update',
    eligibility: 'success', approved: 'true' };
  const predicates = new Map([
    [owner, c => c.actor === 'im-tnyx'],
    [trigger, c => c.triggeringActor === 'im-tnyx'],
    [main, c => c.ref === 'refs/heads/main'],
    [first, c => c.attempt === '1'],
    [dispatch, c => c.event === 'workflow_dispatch'],
    // Actions compares names case-insensitively. The trusted JS step still requires exact spelling.
    [repo, c => typeof c.repository === 'string' && ['im-tnyx/tk-money', 'im-tnyx/tnik'].includes(c.repository.toLowerCase())],
    [repositoryId, c => c.repositoryId === '1475367706'],
    [ownerId, c => c.ownerId === '271889561'],
    [live, c => c.operation === 'codespaces_live'],
    [stop, c => c.operation === 'codespaces_stop'],
    [eligible, c => c.eligibility === 'success'],
    [approved, c => c.approved === 'true'],
    [eas, c => ['publish_update', 'publish_draft_update', 'build_preview'].includes(c.operation)],
  ]);
  const allows = (expression, context) => clauses(expression).every(term => {
    assert.ok(predicates.has(term), 'Unexpected authorization predicate');
    return predicates.get(term)(context);
  });
  const denyContexts = [
    { repositoryId: '9' }, { ownerId: undefined }, { repository: 'foreign/fixture' },
    { actor: 'unauthorized-fixture' }, { triggeringActor: 'unauthorized-fixture' },
    { ref: 'refs/heads/feature' }, { attempt: '2' },
  ];
  for (const [id, operations] of Object.entries({
    eas_preview: ['publish_update', 'publish_draft_update', 'build_preview'],
    codespaces_eligibility: ['codespaces_live'],
    codespaces_live: ['codespaces_live'],
    codespaces_stop: ['codespaces_stop'],
  })) {
    for (const operation of operations) {
      const context = { ...fixture, operation };
      const expression = caller.jobs[id].if;
      assert.equal(allows(expression, context), true, id);
      assert.equal(allows(expression, { ...context, repository: 'im-tnyx/tnik' }), true, id);
      assert.equal(allows(expression, { ...context, repository: 'im-tnyx/TNIK' }), true, id);
      for (const override of [...denyContexts, { event: 'pull_request' }, { operation: 'invalid' }]) {
        assert.equal(allows(expression, { ...context, ...override }), false, id);
      }
    }
  }
  const liveContext = { ...fixture, operation: 'codespaces_live' };
  assert.equal(allows(caller.jobs.codespaces_live.if, { ...liveContext, eligibility: 'failure' }), false);
  assert.equal(allows(caller.jobs.codespaces_live.if, { ...liveContext, approved: 'false' }), false);
  assert.equal(allows(caller.jobs.codespaces_stop.if, { ...fixture, operation: 'codespaces_stop', repository: 'foreign/fixture' }), false);
  assert.equal(allows(worker.jobs.select.if, fixture), true);
  for (const override of [...denyContexts, { repository: 'foreign/fixture' }]) {
    assert.equal(allows(worker.jobs.select.if, { ...fixture, ...override }), false);
  }
});

test('missing publisher secret fails before any EAS command with a fixed diagnostic', () => {
  const { load } = createRequire(import.meta.url)('js-yaml');
  const { jobs } = load(readFileSync(new URL('../../.github/workflows/eas-preview.yml', import.meta.url), 'utf8'));
  const publication = jobs.publish.steps.find(step => step.env?.EXPO_TOKEN);
  const guardEnd = publication.run.indexOf('\neas=');
  assert.ok(guardEnd > 0);
  const guard = publication.run.slice(0, guardEnd);
  const env = { PATH: process.env.PATH };
  for (const tokenEnv of [env, { ...env, EXPO_TOKEN: '' }]) {
    const result = spawnSync('bash', ['-c', guard], { env: tokenEnv, encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stdout, /^::error title=EAS_EXPO_TOKEN_MISSING::/);
    assert.match(result.stdout, /no EAS command was invoked/);
    assert.equal(result.stderr, '');
  }
  // Synthetic nonempty input exercises only the entry guard, never EAS.
  const result = spawnSync('bash', ['-c', guard], {
    env: { ...env, EXPO_TOKEN: 'fixture-not-a-credential' }, encoding: 'utf8',
  });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, '');
});

test('publisher uses isolated signature-verified CLI and both OTA modes revalidate runtimes', () => {
  const { load } = createRequire(import.meta.url)('js-yaml');
  const { jobs } = load(readFileSync(new URL('../../.github/workflows/eas-preview.yml', import.meta.url), 'utf8'));
  const install = jobs.publish.steps.find(step => step.id === 'verified_cli');
  const publication = jobs.publish.steps.find(step => step.env?.EXPO_TOKEN);
  assert.ok(install && publication && jobs.publish.steps.indexOf(install) < jobs.publish.steps.indexOf(publication));
  assert.equal(install.env, undefined);
  assert.equal(install.run, 'bash .github/scripts/eas/install-verified-eas-cli.sh');
  assert.equal(publication.env.EAS_CLI_ROOT, '${{ steps.verified_cli.outputs.cli_root }}');
  assert.equal(publication.env.NPM_CONFIG_CACHE, '${{ steps.verified_cli.outputs.app_cache }}');
  assert.match(publication.run, /ready-summary/);
  assert.match(publication.run, /--freeze-credentials --no-wait --json/);
  assert.match(publication.run, /post-publication verification failed/);
  const exporter = jobs.prepare.steps.find(step => step.id === 'source');
  assert.match(exporter.run, /resolve-runtime/);
  assert.doesNotMatch(exporter.run, /if.*publish_draft_update.*\n\s*fingerprints/);
  const script = readFileSync(new URL('../../.github/scripts/eas/install-verified-eas-cli.sh', import.meta.url), 'utf8');
  assert.match(script, /npm audit signatures --cache "\$cli_cache" --registry=https:\/\/registry\.npmjs\.org/);
  assert.match(script, /npm ci --prefix "\$cli_root" --ignore-scripts/);
  assert.match(script, /tk-eas-app-cache/);
  assert.match(script, /tk-eas-cli-cache/);
});

test('both native OTA modes apply identical bounded and strict metadata gates before upload and credential use', () => {
  const { load } = createRequire(import.meta.url)('js-yaml');
  const { jobs } = load(readFileSync(new URL('../../.github/workflows/eas-preview.yml', import.meta.url), 'utf8'));
  const exporter = jobs.prepare.steps.find(step => step.id === 'source');
  const validator = jobs.publish.steps.find(step => step.name === 'Revalidate immediately before publication');
  const publish = jobs.publish.steps.find(step => step.env?.EXPO_TOKEN);
  assert.equal(exporter.if, "inputs.operation != 'build_preview'");
  assert.ok(jobs.publish.steps.indexOf(validator) < jobs.publish.steps.indexOf(publish));
  for (const step of [exporter, validator]) {
    assert.equal(step.env?.EXPO_TOKEN, undefined);
    assert.match(step.run, /verify-eas-preview\.mjs"? bundle "\$RUNNER_TEMP\/ota" "\$PLATFORM"/);
    assert.match(step.run, /draft-eas-update\.mjs"? bundle "\$RUNNER_TEMP\/ota" "\$PLATFORM"/);
    assert.doesNotMatch(step.run, /publish_draft_update/);
  }
  const root = mkdtempSync(join(tmpdir(), 'tk-native-artifact-'));
  try {
    const bundle = '_expo/static/js/android/main.hbc';
    mkdirSync(join(root, '_expo/static/js/android'), { recursive: true });
    mkdirSync(join(root, 'assets'));
    writeFileSync(join(root, bundle), 'fixture');
    writeFileSync(join(root, 'assets/abc'), 'fixture');
    const metadata = { bundler: 'metro', fileMetadata: {
      android: { bundle, assets: [{ path: 'assets/abc', ext: 'png' }] },
    } };
    const save = () => writeFileSync(join(root, 'metadata.json'), JSON.stringify(metadata));
    save();
    assert.doesNotThrow(() => requireDraftBundle(root, 'android'));
    metadata.fileMetadata.web = {};
    save();
    assert.throws(() => requireDraftBundle(root, 'android'), /native platforms/);
    delete metadata.fileMetadata.web;
    metadata.fileMetadata.android.assets[0].ext = '../json';
    save();
    assert.throws(() => requireDraftBundle(root, 'android'), /unsafe path or extension/);
    metadata.fileMetadata.android.assets[0].ext = 'png';
    save();
    for (const optional of ['assetmap.json', 'eas-update-metadata.json']) {
      writeFileSync(join(root, optional), '{}');
      assert.throws(() => requireDraftBundle(root, 'android'), /Unexpected optional metadata/);
      rmSync(join(root, optional));
    }
    assert.doesNotThrow(() => requireDraftBundle(root, 'android'));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
