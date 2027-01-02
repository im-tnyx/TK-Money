import expoProject from '../../config/expo-project.cjs';
const { resolveExpoProject } = expoProject;
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PULL_TIMEOUTS, pullLatestPR, validatePR } from '../../scripts/codespaces/pull-latest-pr.mjs';
import { INSTALL_TIMEOUT_MS } from '../../scripts/codespaces/start-codespace-expo.mjs';
import { requireProject, selectEasPreview } from '../../.github/scripts/eas/select-eas-preview.mjs';
import { requireDedicatedPreviewCodespace } from '../../.github/scripts/codespaces/verify-pr-preview-codespace.mjs';
import { affectedForPlatform, sourceMapShape, verifyPreviewSourceMap, verifySourceMap } from '../../.github/scripts/codespaces/verify-codespace-served-source.mjs';
import { verifyOtaBundle, verifyPreviewChannels } from '../../.github/scripts/eas/verify-eas-preview.mjs';
import { requireImmutablePRChangedPaths } from '../../.github/scripts/codespaces/verify-pr-preview-pr-snapshot.mjs';

const head = 'a'.repeat(40), base = 'b'.repeat(40);
const repo = { full_name: 'im-tnyx/TK-Money', id: 1475367706, owner: { id: 271889561, login: 'im-tnyx' } };
const fixture = () => ({ number: 12, state: 'open', draft: false, user: { login: 'im-tnyx', id: 271889561 }, changed_files: 1,
  labels: [], head: { sha: head, ref: 'feat/ui', repo }, base: { sha: base, ref: 'main', repo } });

test('manual PR selection rejects closed, foreign, non-owner and malformed requests', () => {
  assert.equal(validatePR(fixture(), '12'), head);
  for (const edit of [p => p.state = 'closed', p => p.user.login = 'someone',
    p => p.head.repo = { full_name: 'someone/fork' }, p => p.head.sha = 'bad', p => p.base.ref = 'other']) {
    const pr = fixture(); edit(pr); assert.throws(() => validatePR(pr, '12'));
  }
  for (const n of ['0', '-1', '12;echo hi', '1e2', '9007199254740993']) assert.throws(() => validatePR(fixture(), n));
});

test('manual pull refuses dirty work before fetch or runner execution', () => {
  const calls = [];
  assert.throws(() => pullLatestPR('12', (bin, args) => { calls.push([bin, args]); return ' M src/unsaved.ts'; }), /Local changes/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'git');
});

test('manual pull refuses another editing branch and stale fetched PR heads', () => {
  for (const mismatch of ['branch', 'sha']) {
    const calls = [];
    assert.throws(() => pullLatestPR('12', (bin, args) => {
      calls.push([bin, ...args]);
      if (bin === 'gh') return JSON.stringify(fixture());
      const key = args.join(' ');
      if (key.startsWith('status')) return '';
      if (key === 'remote get-url origin') return 'https://github.com/im-tnyx/TK-Money.git';
      if (key === 'branch --show-current') return mismatch === 'branch' ? 'feat/other' : 'feat/ui';
      if (key === 'rev-parse HEAD') return base;
      if (key === 'rev-parse FETCH_HEAD^{commit}') return base;
      return '';
    }), mismatch === 'branch' ? /Current branch differs/ : /PR moved/);
    assert.ok(!calls.some(c => c[0] === 'node'));
  }
});

test('manual pull gives metadata, network fetch and managed sync separate bounded budgets', () => {
  const calls = [];
  pullLatestPR('12', (bin, args, options) => {
    calls.push({ bin, args, options });
    if (bin === 'gh') return JSON.stringify(fixture());
    const key = args.join(' ');
    if (key === 'remote get-url origin') return 'https://github.com/im-tnyx/TK-Money.git';
    if (key === 'branch --show-current') return 'feat/ui';
    if (key === 'rev-parse HEAD') return base;
    if (key === 'rev-parse FETCH_HEAD^{commit}') return head;
    if (key === `show ${head}:package.json`) return JSON.stringify({ scripts: { mobile: 'expo start --tunnel --go' } });
    if (key.endsWith(':config/expo-project.json')) return JSON.stringify({ androidPackage: 'com.tanik', iosBundleIdentifier: 'com.tanik' });
    return '';
  });
  const sync = calls.find(c => c.args.includes('--sync-selected'));
  assert.equal(sync.options.timeout, PULL_TIMEOUTS.sync);
  assert.equal(sync.options.stdio, 'inherit', 'stream install progress without a captured-output buffer');
  assert.ok(sync.options.timeout >= INSTALL_TIMEOUT_MS + 180_000 + 60_000,
    'allow the bounded install, Metro startup and cleanup/locking budgets');
  assert.equal(calls.find(c => c.args.join(' ').startsWith('-c http.followRedirects=false fetch ')).options.timeout, PULL_TIMEOUTS.fetch);
  assert.equal(calls.find(c => c.args.includes('--preflight')).options.timeout, PULL_TIMEOUTS.preflight);
  assert.ok(calls.filter(c => c.bin === 'gh' || c.args[0] === 'show')
    .every(c => c.options.timeout === PULL_TIMEOUTS.metadata));
});

test('EAS locks project identity and fails builds without platform identifiers', () => {
  const p = { ...JSON.parse(readFileSync(new URL('../../config/expo-project.json', import.meta.url), 'utf8')), ...resolveExpoProject() };
  requireProject(p, 'publish_update', 'all');
  for (const platform of ['all', 'android', 'ios']) requireProject(p, 'publish_expo_go', platform);
  assert.throws(() => requireProject(p, 'unknown_operation', 'all'), /Invalid operation/);
  assert.throws(() => requireProject(p, 'publish_expo_go', 'web'), /Invalid operation/);
  assert.throws(() => requireProject({ ...p, projectId: '2c9820da-ab05-4bd8-9cf5-f6c646667cc5' }, 'publish_update', 'all'), /identity/);
  assert.throws(() => requireProject({ ...p, projectId: head }, 'publish_update', 'all'), /identity/);
  assert.throws(() => requireProject({ ...p, androidPackage: null }, 'build_preview', 'android'), /Android package/);
  assert.throws(() => requireProject({ ...p, iosBundleIdentifier: null }, 'build_preview', 'ios'), /iOS bundle/);
  for (const platform of ['all', 'android', 'ios']) requireProject(p, 'build_preview', platform);
});

test('EAS selection accepts exact source changes and rejects tooling, rename escapes and moved PRs', () => {
  for (const scenario of ['ok', 'tooling', 'rename', 'moved']) {
    let reads = 0;
    const api = path => {
      if (path.startsWith('pulls/')) { const pr = fixture(); if (++reads > 1 && scenario === 'moved') pr.head.sha = 'c'.repeat(40); return pr; }
      return { base_commit: { sha: base }, total_commits: 1, commits: [{ sha: head }],
        files: [{ filename: scenario === 'tooling' ? 'app.config.js' : 'src/ui.ts', status: scenario === 'rename' ? 'renamed' : 'modified',
          ...(scenario === 'rename' ? { previous_filename: 'package.json' } : {}) }] };
    };
    if (scenario === 'ok') assert.deepEqual(selectEasPreview('12', api, head, base), { head, base });
    else assert.throws(() => selectEasPreview('12', api, head, base));
  }
});

test('EAS selection is label-free and enforces Draft state before and after source verification', () => {
  for (const [operation, draft, allowed] of [
    ['publish_update', false, true], ['publish_update', true, false],
    ['build_preview', false, true], ['build_preview', true, false],
    ['publish_draft_update', true, true], ['publish_draft_update', false, false],
  ]) {
    const api = path => path.startsWith('pulls/') ? { ...fixture(), draft, labels: [] } : {
      base_commit: { sha: base }, total_commits: 1, commits: [{ sha: head }],
      files: [{ filename: 'src/ui.ts', status: 'modified' }],
    };
    const select = () => selectEasPreview('12', api, head, base, operation);
    if (allowed) assert.deepEqual(select(), { head, base });
    else assert.throws(select, /Draft PRs/);
  }
  let reads = 0;
  const changedDraft = path => path.startsWith('pulls/') ? { ...fixture(), draft: ++reads === 1 } : {
    base_commit: { sha: base }, total_commits: 1, commits: [{ sha: head }],
    files: [{ filename: 'src/ui.ts', status: 'modified' }],
  };
  assert.throws(() => selectEasPreview('12', changedDraft, head, base, 'publish_draft_update'), /Draft PRs/);
});

test('both live and EAS immutable selection accept label-free owner snapshots', () => {
  const pr = fixture();
  const compare = { base_commit: { sha: base }, total_commits: 1, commits: [{ sha: head }],
    files: [{ filename: 'src/ui.ts', status: 'modified' }] };
  assert.deepEqual(requireImmutablePRChangedPaths(pr, compare, pr, head, base), ['src/ui.ts']);
  assert.throws(() => requireImmutablePRChangedPaths(pr, compare,
    { ...pr, head: { ...pr.head, sha: base } }, head, base), /not eligible/);
});

test('automated preview requires dedicated name, immutable ID, display label, repository and owner', () => {
  const good = { name: 'dedicated-preview-abc', id: 123, display_name: 'TK Money PR Preview Only', repository: repo, owner: { login: 'im-tnyx', id: 271889561 } };
  assert.equal(requireDedicatedPreviewCodespace(good, good.name, '123'), good.name);
  for (const edit of [p => p.id++, p => p.display_name = 'Editing', p => p.owner.login = 'other', p => p.repository = { full_name: 'im-tnyx/unrelated-repo' }]) {
    const p = structuredClone(good); edit(p); assert.throws(() => requireDedicatedPreviewCodespace(p, good.name, '123'));
  }
});

test('served source verification rejects stale content and requires affected-module evidence', () => {
  const tracked = new Map([['src/ui.ts', 'current']]);
  assert.equal(verifySourceMap({ version: 3, sources: ['src/ui.ts'], sourcesContent: ['current'] }, tracked, new Set(['src/ui.ts'])), 1);
  assert.equal(verifySourceMap({ version: 3, sources: ['src/ui.ts'], sourcesContent: ['current'] }, tracked, new Set(['src/lazy.ts'])), 0);
  assert.throws(() => verifySourceMap({ version: 3, sources: ['src/ui.ts'], sourcesContent: ['stale'] }, tracked, new Set()));
});

test('docs, assets and deletion-only previews verify current app source without inventing affected evidence', () => {
  const tracked = new Map([['src/ui.ts', 'current']]);
  const map = { version: 3, sources: ['src/ui.ts'], sourcesContent: ['current'] };
  for (const affected of [[], ['assets/icon.png'], ['docs/preview.md'], ['tests/ui.test.ts'], ['src/deleted.ts']]) {
    assert.deepEqual(verifyPreviewSourceMap(map, tracked, new Set(affected)), { count: 1, affectedCount: 0 });
  }
  assert.deepEqual(verifyPreviewSourceMap(map, tracked, new Set(['src/ui.ts'])), { count: 1, affectedCount: 1 });
  assert.throws(() => verifyPreviewSourceMap({ version: 3, sources: [], sourcesContent: [] }, tracked, new Set()), /no verifiable/);
  assert.throws(() => verifyPreviewSourceMap({ version: 3, sources: ['src/ui.ts'], sourcesContent: ['stale'] }, tracked, new Set()), /does not match/);
  assert.throws(() => verifyPreviewSourceMap({ version: 3, sources: ['src/deleted.ts'], sourcesContent: ['old'] }, tracked,
    new Set(['src/deleted.ts'])), /outside selected/);
  const withChanged = new Map([...tracked, ['src/changed.ts', 'new']]);
  assert.throws(() => verifyPreviewSourceMap(map, withChanged, new Set(['src/changed.ts'])), /no affected/);
});

test('Android-only and iOS-only changes require affected evidence only on their own platform', () => {
  for (const platform of ['android', 'ios']) {
    const other = platform === 'android' ? 'ios' : 'android';
    const path = `src/Foo.${platform}.tsx`;
    const tracked = new Map([['src/root.ts', 'root'], [path, 'current']]);
    const sharedMap = { version: 3, sources: ['src/root.ts'], sourcesContent: ['root'] };
    const affected = new Set([path]);
    assert.deepEqual(verifyPreviewSourceMap(sharedMap, tracked, affected, other), { count: 1, affectedCount: 0 });
    assert.throws(() => verifyPreviewSourceMap(sharedMap, tracked, affected, platform), /no affected/);
    assert.deepEqual(verifyPreviewSourceMap({ version: 3, sources: ['src/root.ts', path], sourcesContent: ['root', 'current'] },
      tracked, affected, platform), { count: 2, affectedCount: 1 });
    assert.throws(() => verifyPreviewSourceMap({ version: 3, sources: [path], sourcesContent: ['stale'] },
      tracked, affected, platform), /does not match/);
    assert.throws(() => verifyPreviewSourceMap({ version: 3, sources: ['src/root.ts'], sourcesContent: ['stale'] },
      tracked, affected, other), /does not match/);
  }
});

test('native and shared fallback evidence respects platform-specific overrides', () => {
  const paths = ['src/Foo.tsx', 'src/Foo.native.tsx', 'src/Foo.android.tsx', 'src/Other.ts', 'src/Web.web.tsx'];
  const tracked = new Map(paths.map(path => [path, 'current']));
  const affected = new Set(paths);
  assert.deepEqual([...affectedForPlatform(tracked, affected, 'android')], ['src/Foo.android.tsx', 'src/Other.ts']);
  assert.deepEqual([...affectedForPlatform(tracked, affected, 'ios')], ['src/Foo.native.tsx', 'src/Other.ts']);
  tracked.delete('src/Foo.native.tsx');
  assert.deepEqual([...affectedForPlatform(tracked, affected, 'ios')], ['src/Foo.tsx', 'src/Other.ts']);
  assert.throws(() => affectedForPlatform(tracked, affected, 'web'), /native source-map platform/);
});

test('OTA routing refuses production-channel sharing, paused channels and split routes', () => {
  const good = { name: 'tk-preview', isPaused: false, updateBranches: [{ name: 'tk-preview', id: 'test-preview-id' }],
    branchMapping: JSON.stringify({ version: 0, data: [{ branchId: 'test-preview-id', branchMappingLogic: 'true' }] }) };
  verifyPreviewChannels([good]);
  assert.throws(() => verifyPreviewChannels([{ ...good, isPaused: true }]));
  assert.throws(() => verifyPreviewChannels([good, { ...good, name: 'production' }]));
  assert.throws(() => verifyPreviewChannels([{ ...good, branchMapping: JSON.stringify({ version: 0, data: [] }) }]));
  assert.throws(() => verifyPreviewChannels([]));
});

test('OTA metadata rejects a platform bundle outside the prepared export', async () => {
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'tk-ota-'));
  try {
    writeFileSync(join(dir, 'bundle.js'), 'synthetic');
    const metadata = { fileMetadata: { android: { bundle: 'bundle.js', assets: [] } } };
    writeFileSync(join(dir, 'metadata.json'), JSON.stringify(metadata));
    verifyOtaBundle(dir, 'android');
    metadata.fileMetadata.android.bundle = '../outside.js';
    writeFileSync(join(dir, 'metadata.json'), JSON.stringify(metadata));
    assert.throws(() => verifyOtaBundle(dir, 'android'), /Unsafe/);
    assert.throws(() => verifyOtaBundle(dir, 'all'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('indexed Metro maps verify every section, with globally unique current app modules', () => {
  const root = '/tmp/synthetic-preview-root';
  const tracked = new Map([['src/ui.ts', 'current'], ['src/other.ts', 'other']]);
  const affected = new Set(['src/ui.ts']);
  const flat = (path, content) => ({ version: 3, sources: [path], sourcesContent: [content] });
  const indexed = (...maps) => ({ version: 3, sections: maps.map((map, line) => ({ offset: { line, column: 0 }, map })) });
  const good = indexed(flat(`${root}/src/ui.ts`, 'current'),
    indexed(flat(`file://${root}/src/other.ts`, 'other')));
  assert.equal(sourceMapShape(good), 'INDEXED');
  assert.deepEqual(verifyPreviewSourceMap(good, tracked, affected, 'android', root), { count: 2, affectedCount: 1 });
  assert.throws(() => verifyPreviewSourceMap(indexed(flat('src/ui.ts', 'stale')), tracked, affected), { code: 'MAP_SOURCE_MISMATCH' });
  assert.throws(() => verifyPreviewSourceMap(indexed(flat('src/ui.ts', 'current'), flat('src/ui.ts', 'current')), tracked, affected), { code: 'MAP_SOURCE_DUPLICATE' });
  assert.throws(() => verifyPreviewSourceMap(indexed(flat('src/deleted.ts', 'old')), tracked, affected), { code: 'MAP_SOURCE_UNTRACKED' });
  assert.throws(() => verifyPreviewSourceMap(indexed(flat('src/other.ts', 'other')), tracked, affected), { code: 'MAP_NO_AFFECTED_MODULES' });
  assert.throws(() => verifyPreviewSourceMap(indexed(flat('node_modules/pkg/src/main.ts', 'dependency')), tracked, affected), { code: 'MAP_NO_APP_MODULES' });
});

test('indexed map structure rejects ambiguous, external, malformed and overdeep sections', () => {
  const tracked = new Map([['src/ui.ts', 'current']]);
  const good = { version: 3, sources: ['src/ui.ts'], sourcesContent: ['current'] };
  const section = (map, line = 0) => ({ offset: { line, column: 0 }, map });
  const indexed = (...sections) => ({ version: 3, sections });
  let nested = good;
  for (let i = 0; i < 10; i++) nested = indexed(section(nested));
  for (const bad of [
    { ...good, sections: [section(good)] },
    { version: 3, sections: [] },
    indexed({ offset: { line: 0, column: 0 }, url: 'https://example.invalid/private' }),
    indexed(section(good), section(good)),
    indexed(section(good, -1)),
    indexed(section({ ...good, version: 2 })),
    { ...good, sourceRoot: 'https://example.invalid/' },
    { ...good, sourcesContent: [] },
    { error: 'synthetic-private-response' },
    nested,
  ]) {
    assert.throws(() => verifyPreviewSourceMap(bad, tracked, new Set()), { code: 'MAP_INVALID' });
  }
  assert.equal(sourceMapShape({ error: 'synthetic' }), 'UNKNOWN');
  assert.equal(sourceMapShape({ ...good, sections: [] }), 'AMBIGUOUS');
});


test('source verifier accepts only the explicitly supplied isolated checkout root', () => {
  const tracked = new Map([['src/ui.ts', 'current']]);
  const root = '/home/runner/work/TK-Money/TK-Money/source';
  const flat = path => ({ version: 3, sources: [path], sourcesContent: ['current'] });
  for (const path of [root + '/src/ui.ts', 'file://' + root + '/src/ui.ts']) {
    assert.deepEqual(verifyPreviewSourceMap(flat(path), tracked, new Set(['src/ui.ts']), 'android', root),
      { count: 1, affectedCount: 1 });
  }
  assert.throws(() => verifyPreviewSourceMap(flat('/workspaces/TK-Money/src/ui.ts'), tracked, new Set(), 'ios', root),
    { code: 'MAP_NO_APP_MODULES' });
  assert.throws(() => verifyPreviewSourceMap(flat(root + '/src/../ui.ts'), tracked, new Set(), 'ios', root),
    { code: 'MAP_PATH_INVALID' });
});
