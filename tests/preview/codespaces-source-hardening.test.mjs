import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { authorizePreview, selectOwnerPreview } from '../../.github/scripts/codespaces/authorize-codespaces-preview.mjs';
import { isAllowedPreviewPath, checkLiveSourceTree, requireSourceDiff } from '../../.github/scripts/codespaces/verify-preview-source-tree.mjs';

const allowed = [
  'src/view.ts', 'src/app/(tabs)/more/currency.tsx', 'src/config/theme.ts',
  'assets/icons/normal.png', 'tests/preview/source.test.mjs',
  'docs/architecture/FOUNDATION.md', '.ai/tasks/task.md', 'README.md',
];
const denied = [
  'src/.babelrc', 'src/.babelrc.cjs', 'src/deep/.babelrc.js',
  'src/deep/BABEL.CONFIG.CJS', 'src/deep/metro.config.js',
  'src/deep/app.config.ts', 'src/nested/package.json',
  'src/deep/PACKAGE.JSON', 'assets/hidden/.env.local',
  'tests/fixtures/.npmrc', '.ai/tasks/.gitignore', 'docs/.hidden/readme.md',
  'src/node_modules/dep/index.js', 'src/deep/NODE_MODULES/dep.js',
  'src/deep/.pnp.cjs', 'src/loader.mjs', 'src/deep/custom.loader.cjs',
  'src/deep/register.js', 'src/deep/preload.js', 'src/deep/addon.node',
  'src/deep/tsconfig.dev.json', 'src/deep/package-lock.json',
  'src/deep/.gitattributes', 'src/deep/foo.config.ts', 'src\\view.ts',
  'src/../view.ts', 'src//view.ts', 'src/view.ts\n', '.github/workflows/live.yml',
];
const treeRecord = path => '100644 blob ' + 'a'.repeat(40) + '\t' + path + '\0';
const normalTree = treeRecord('src/view.ts') + treeRecord('package.json') +
  treeRecord('babel.config.js') + treeRecord('.github/workflows/live.yml');

test('source-only policy allows ordinary app and task paths but denies nested tool inputs at every depth', () => {
  for (const path of allowed) {
    assert.equal(isAllowedPreviewPath(path), true, path);
    assert.doesNotThrow(() => requireSourceDiff(path + '\0', normalTree));
  }
  for (const path of denied) {
    assert.equal(isAllowedPreviewPath(path), false, path);
    assert.throws(() => requireSourceDiff(path + '\0', normalTree), /ACTIVE_SOURCE_SCOPE_DENIED/);
  }
});

test('immutable tree policy rejects inherited reserved entries in source trees, not unchanged trusted root tooling', () => {
  assert.doesNotThrow(() => requireSourceDiff('src/view.ts\0', normalTree));
  for (const path of denied.filter(path => /^(?:src|assets|tests|docs|\.ai)\//u.test(path))) {
    assert.throws(() => requireSourceDiff('src/view.ts\0', normalTree + treeRecord(path)),
      /ACTIVE_SOURCE_SCOPE_DENIED/);
  }
});

const owner = { id: 271889561, login: 'im-tnyx' };
const repo = { id: 1475367706, full_name: 'im-tnyx/TK-Money', owner };
const head = 'a'.repeat(40), base = 'b'.repeat(40), mergeBase = 'c'.repeat(40);
const tuple = { number: 22, head, base, mergeBase };
const event = { repository: repo, sender: owner,
  inputs: { operation: 'codespaces_live', pr_number: '22', platform: 'all' } };
const context = { event: 'workflow_dispatch', attempt: '1', ref: 'refs/heads/main',
  actor: owner.login, triggeringActor: owner.login };
const ordinary = { filename: 'src/view.ts', status: 'modified' };

function apiFixture(files) {
  const pr = { number: 22, state: 'open', changed_files: files.length, user: owner,
    head: { sha: head, ref: 'feat/source', repo }, base: { sha: base, ref: 'main', repo } };
  const compare = { base_commit: { sha: base }, merge_base_commit: { sha: mergeBase },
    total_commits: 1, commits: [{ sha: head }], files };
  return path => {
    if (path === 'pulls/22') return structuredClone(pr);
    assert.equal(path, 'compare/' + base + '...' + head + '?per_page=100');
    return structuredClone(compare);
  };
}

test('manual eligibility and running observer shared selector reject nested configuration with a normal changed module', () => {
  assert.equal(authorizePreview(event, context, apiFixture([ordinary])).approved, true);
  assert.equal(selectOwnerPreview(22, apiFixture([ordinary]), tuple).approved, true);
  for (const filename of ['src/.babelrc.cjs', 'src/deep/metro.config.js',
    'src/deep/package.json', 'src/deep/node_modules/dep.js', 'src/.env']) {
    const files = [ordinary, { filename, status: 'added' }];
    assert.throws(() => authorizePreview(event, context, apiFixture(files)), /Disallowed preview path/);
    assert.throws(() => selectOwnerPreview(22, apiFixture(files), tuple), /Disallowed preview path/);
  }
});

test('shared API selection denies both sides of reserved-path renames and copies', () => {
  for (const file of [
    { filename: 'src/view.ts', previous_filename: 'src/.babelrc.cjs', status: 'renamed' },
    { filename: 'src/deep/package.json', previous_filename: 'src/data.ts', status: 'renamed' },
    { filename: 'src/new.ts', previous_filename: 'src/deep/metro.config.js', status: 'copied' },
  ]) {
    assert.throws(() => selectOwnerPreview(22, apiFixture([file]), tuple), /Disallowed preview path/);
    assert.throws(() => authorizePreview(event, context, apiFixture([file])), /Disallowed preview path/);
  }
});

function withRepo(task) {
  const root = mkdtempSync(join(tmpdir(), 'tk-source-hardening-'));
  try {
    const git = (...args) => execFileSync('git', args, {
      cwd: root, encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'],
      env: { PATH: process.env.PATH, HOME: root, LANG: 'C', LC_ALL: 'C',
        GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
    }).trim();
    git('init', '-b', 'main', '--template=');
    git('config', 'user.name', 'Fixture');
    git('config', 'user.email', 'fixture@example.invalid');
    git('config', 'core.hooksPath', '/dev/null');
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src/view.ts'), 'export const view = 1;\n');
    writeFileSync(join(root, 'package.json'), '{}\n');
    const commit = message => { git('add', '-A'); git('commit', '-m', message); return git('rev-parse', 'HEAD'); };
    const original = commit('base');
    task({ root, git, commit, original });
  } finally { rmSync(root, { recursive: true, force: true }); }
}

test('real immutable Git object gate rejects nested Babel config before manual or refresh checkout', () => {
  withRepo(({ root, git, commit, original }) => {
    git('switch', '-c', 'source');
    writeFileSync(join(root, 'src/view.ts'), 'export const view = 2;\n');
    const safe = commit('ordinary app update');
    assert.doesNotThrow(() => checkLiveSourceTree(root, original, safe, original));
    mkdirSync(join(root, 'src', 'deep'));
    writeFileSync(join(root, 'src', 'deep', '.babelrc.cjs'), 'module.exports = {};\n');
    writeFileSync(join(root, 'src/view.ts'), 'export const view = 3;\n');
    const unsafe = commit('harmless synthetic nested config');
    git('switch', '--detach', safe);
    for (const previous of [undefined, safe]) {
      assert.throws(() => checkLiveSourceTree(root, original, unsafe, original, previous),
        /ACTIVE_SOURCE_SCOPE_DENIED/);
      assert.equal(git('rev-parse', 'HEAD'), safe);
      assert.equal(git('status', '--porcelain=v1'), '');
      assert.equal(existsSync(join(root, 'src', 'deep', '.babelrc.cjs')), false);
    }
  });
});

test('real immutable Git object gate denies unchanged nested config inherited from the selected base', () => {
  withRepo(({ root, git, commit, original }) => {
    writeFileSync(join(root, 'src', 'package.json'), '{}\n');
    const nestedBase = commit('synthetic nested package');
    git('switch', '-c', 'source');
    writeFileSync(join(root, 'src/view.ts'), 'export const view = 2;\n');
    const selected = commit('ordinary module update');
    git('switch', '--detach', original);
    assert.throws(() => checkLiveSourceTree(root, nestedBase, selected, nestedBase),
      /ACTIVE_SOURCE_SCOPE_DENIED/);
    assert.equal(git('rev-parse', 'HEAD'), original);
    assert.equal(git('status', '--porcelain=v1'), '');
    assert.equal(existsSync(join(root, 'src', 'package.json')), false);
  });
});
