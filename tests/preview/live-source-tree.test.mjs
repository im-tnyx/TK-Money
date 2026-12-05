import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { checkLiveSourceTree, requireSourceDiff } from '../../.github/scripts/codespaces/verify-preview-source-tree.mjs';

function withRepo(task) {
  const root = mkdtempSync(join(tmpdir(), 'tk-live-tree-'));
  try {
    const git = (...args) => execFileSync('git', args, {
      cwd: root, encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'],
      env: { PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: '1',
        GIT_CONFIG_GLOBAL: '/dev/null', LANG: 'C', LC_ALL: 'C' },
    }).trim();
    git('init', '-b', 'main', '--template=');
    git('config', 'user.name', 'Fixture');
    git('config', 'user.email', 'fixture@example.invalid');
    git('config', 'core.hooksPath', '/dev/null');
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src/view.ts'), 'export const view = 1;\n');
    writeFileSync(join(root, 'package.json'), '{}\n');
    const commit = message => { git('add', '-A'); git('commit', '-m', message); return git('rev-parse', 'HEAD'); };
    const base = commit('base');
    task({ root, git, base, commit });
  } finally { rmSync(root, { recursive: true, force: true }); }
}

test('shared Live source gate accepts source-only Git objects and rejects stale-base protected drift', () => {
  withRepo(({ root, git, base, commit }) => {
    git('switch', '-c', 'source');
    writeFileSync(join(root, 'src/view.ts'), 'export const view = 2;\n');
    const head = commit('source only');
    assert.doesNotThrow(() => checkLiveSourceTree(root, base, head, base));
    git('switch', 'main');
    writeFileSync(join(root, 'package.json'), '{"changed":true}\n');
    const protectedBase = commit('trusted protected change');
    assert.throws(() => checkLiveSourceTree(root, protectedBase, head, base), /ACTIVE_SOURCE_SCOPE_DENIED/);
    assert.throws(() => checkLiveSourceTree(root, protectedBase, head, protectedBase), /ACTIVE_SOURCE_MERGE_BASE_DENIED/);
    git('switch', 'source');
    git('merge', '--no-edit', 'main');
    const updated = git('rev-parse', 'HEAD');
    assert.doesNotThrow(() => checkLiveSourceTree(root, protectedBase, updated, protectedBase));
    // A running session must not silently apply changed runtime inputs.
    assert.throws(() => checkLiveSourceTree(root, protectedBase, updated, protectedBase, head), /ACTIVE_SOURCE_SCOPE_DENIED/);
    assert.equal(git('rev-parse', 'HEAD'), updated);
    assert.equal(git('status', '--porcelain=v1'), '');
  });
});

test('shared Live source gate denies real symlink and gitlink objects before worktree mutation',
  { skip: process.platform === 'win32' }, () => {
    withRepo(({ root, git, base, commit }) => {
      git('switch', '-c', 'unsafe-link');
      symlinkSync('../package.json', join(root, 'src/link.ts'));
      const link = commit('source symlink');
      assert.throws(() => checkLiveSourceTree(root, base, link, base), /ACTIVE_SOURCE_SCOPE_DENIED/);
      git('switch', 'main');
      git('switch', '-c', 'unsafe-gitlink');
      git('update-index', '--add', '--cacheinfo', '160000,' + base + ',src/submodule');
      git('commit', '-m', 'source gitlink');
      const gitlink = git('rev-parse', 'HEAD');
      assert.throws(() => checkLiveSourceTree(root, base, gitlink, base), /ACTIVE_SOURCE_SCOPE_DENIED/);
      assert.equal(git('rev-parse', 'HEAD'), gitlink);
    });
  });

test('shared Live parser rejects ambiguous NUL records, duplicate paths and nonregular tree modes', () => {
  const tree = '100644 blob ' + 'a'.repeat(40) + '\tsrc/view.ts\0';
  for (const diff of ['src/view.ts\0\0', 'src/view.ts\0src/view.ts\0', 'src/\tbad\0', 'src/../bad\0']) {
    assert.throws(() => requireSourceDiff(diff, tree), /ACTIVE_SOURCE_SCOPE_DENIED/);
  }
  for (const invalid of [tree + tree, tree.replace('src/view.ts', '../view.ts'), tree + '\0', tree.replace('100644', '120000')]) {
    assert.throws(() => requireSourceDiff('', invalid), /ACTIVE_SOURCE_SCOPE_DENIED/);
  }
});

test('shared Live source validation precedes privileged steps, source execution, and remote Metro replacement', () => {
  const root = new URL('../../', import.meta.url);
  const read = path => readFileSync(new URL(path, root), 'utf8');
  const { load } = createRequire(import.meta.url)('js-yaml');
  const live = load(read('.github/workflows/expo-pr-preview.yml')).jobs.codespaces_live;
  const bundle = live.steps.find(step => step.name === 'Prepare exact immutable PR source bundle');
  const credential = live.steps.find(step => step.env?.GH_TOKEN?.includes('secrets.'));
  assert.ok(live.steps.indexOf(bundle) < live.steps.indexOf(credential));
  assert.match(bundle.run, /verify-preview-source-tree\.mjs/);
  assert.ok(bundle.run.indexOf('verify-preview-source-tree.mjs') < bundle.run.indexOf('git bundle create'));
  assert.match(bundle.run, /git bundle create "\$bundle" refs\/tk-preview\/selected refs\/tk-preview\/base/);
  const sync = read('.github/scripts/codespaces/sync-pr-codespaces-preview.sh');
  assert.ok(sync.indexOf('run_trusted_source_scope "$base_sha"') >= 0);
  assert.ok(sync.indexOf('run_trusted_source_scope "$base_sha"') < sync.indexOf('run_trusted_metro_sync "$before_sha"'));
  const local = read('scripts/codespaces/test-preview-candidate.mjs');
  assert.ok(local.indexOf('checkLiveSourceTree(ROOT, selected.base') < local.indexOf("run(starter, ['--sync-selected'"));
  const candidate = read('.github/scripts/codespaces/run-candidate-metro-ci.mjs');
  assert.ok(candidate.indexOf('checkLiveSourceTree(root, base') < candidate.indexOf('switchPreviewCheckout(root, base'));
  assert.ok(candidate.indexOf('checkLiveSourceTree(root, base') < candidate.indexOf("execFileSync('npm'"));
  const worker = read('.github/scripts/codespaces/active-preview-session.mjs');
  assert.match(worker, /checkLiveSourceTree\(ROOT, selected.base, selected.head, selected.mergeBase, session.head\)/);
  assert.match(worker, /checkLiveSourceTree\(ROOT, base, head, mergeBase\)/);
});
