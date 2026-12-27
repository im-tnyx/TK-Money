import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import {
  compatibleRuntime, gitOutput, previewAction, requireGitLfs, requireSyncSnapshot, runtimeFingerprint, switchPreviewCheckout,
} from '../../scripts/codespaces/start-codespace-expo.mjs';

test('compatible consecutive UI revisions preserve the managed process and tunnel decision', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tk-money-metro-runtime-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const write = (file, value) => writeFileSync(join(root, file), value);
  const commit = (message) => {
    git('add', '.');
    git('-c', 'user.name=Preview Test', '-c', 'user.email=preview@example.invalid', 'commit', '-qm', message);
    return git('rev-parse', 'HEAD');
  };
  git('init', '-q');
  mkdirSync(join(root, 'src'));
  write('package.json', '{}');
  write('package-lock.json', '{}');
  write('app.json', '{}');
  write('metro.config.mjs', 'export default {};');
  write('src/view.ts', 'export const view = 0;');
  const baseline = commit('Initial preview');
  const process = { pid: 321, startTicks: '1099', runtimeFingerprint: runtimeFingerprint(baseline, root) };
  const tunnel = { url: 'exps://fixture.on.expo.app' };

  for (const value of [1, 2]) {
    write('src/view.ts', `export const view = ${value};`);
    const head = commit('UI change');
    assert.notEqual(head, baseline);
    const compatible = compatibleRuntime(process, runtimeFingerprint(head, root));
    assert.equal(previewAction(process, compatible, true), 'reuse');
    assert.equal(process.pid, 321);
    assert.equal(tunnel.url, 'exps://fixture.on.expo.app');
    assert.throws(() => requireSyncSnapshot(baseline, head, ''), /checkout changed/);
    assert.throws(() => requireSyncSnapshot(head, head, ' M src/view.ts'), /dirty/);
    assert.doesNotThrow(() => requireSyncSnapshot(head, head, ''));
    assert.equal(compatibleRuntime(process, runtimeFingerprint(head, root), false), false);
  }

  write('package-lock.json', '{"lockfileVersion":3}');
  assert.equal(compatibleRuntime(process, runtimeFingerprint(commit('Dependency update'), root)), false);
  write('package-lock.json', '{}');
  mkdirSync(join(root, 'config'));
  write('config/expo-project.json', '{}');
  const configured = runtimeFingerprint(commit('Add Expo project config'), root);
  assert.equal(compatibleRuntime(process, configured), false);
  write('config/expo-project.json', '{"slug":"updated"}');
  const updated = commit('Change Expo project identity');
  assert.notEqual(runtimeFingerprint(updated, root), configured);
  rmSync(join(root, 'config/expo-project.json'));
  write('metro.config.mjs', 'export default { resetCache: true };');
  assert.equal(compatibleRuntime(process, runtimeFingerprint(commit('Metro config update'), root)), false);
  assert.equal(compatibleRuntime({ pid: 321 }, process.runtimeFingerprint), false);
});


test('detached preview switches between consecutive revisions and a divergent source branch', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tk-preview-switch-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const write = (value) => writeFileSync(join(root, 'sample.txt'), value);
  const commit = (message) => {
    git('add', 'sample.txt');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', message);
    return git('rev-parse', 'HEAD');
  };
  git('init', '-q');
  git('config', 'core.hooksPath', join(root, '.git', 'hooks'));
  write('base');
  const base = commit('Base');
  write('first revision');
  const first = commit('First revision');
  write('second revision');
  const second = commit('Second revision');
  git('switch', '--detach', base);
  write('other source branch');
  const other = commit('Divergent revision');
  for (const [target, expected] of [[first, 'first revision'], [second, 'second revision'], [other, 'other source branch'], [first, 'first revision']]) {
    switchPreviewCheckout(root, target, true);
    assert.equal(git('rev-parse', 'HEAD'), target);
    assert.equal(git('branch', '--show-current'), '');
    assert.equal(git('status', '--porcelain=v1', '--untracked-files=normal'), '');
    assert.equal(git('show', 'HEAD:sample.txt'), expected);
    assert.equal(readFileSync(join(root, 'sample.txt'), 'utf8'), expected);
  }
});

test('Git checkout diagnoses partial success after a failing hook and refuses to proceed', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tk-preview-git-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const commit = (message) => {
    git('add', 'sample.txt');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', message);
    return git('rev-parse', 'HEAD');
  };
  git('init', '-q');
  git('config', 'core.hooksPath', join(root, '.git', 'hooks'));
  writeFileSync(join(root, 'sample.txt'), 'one');
  const first = commit('first');
  writeFileSync(join(root, 'sample.txt'), 'two');
  const second = commit('second');
  switchPreviewCheckout(root, first, true);
  assert.equal(git('rev-parse', 'HEAD'), first);
  writeFileSync(join(root, '.git', 'hooks', 'post-checkout'), '#!/bin/sh\necho synthetic-private-output >&2\nexit 7\n', { mode: 0o700 });
  assert.throws(() => switchPreviewCheckout(root, second, true), {
    message: /^GIT_DETACH_FAILED: EXIT_[1-9][0-9]*; TARGET_CLEAN$/,
  });
});

test('Git diagnostics fail closed and do not expose arbitrary command output', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tk-preview-git-invalid-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  assert.throws(() => gitOutput(root, 'HEAD', 'rev-parse', 'HEAD'), /GIT_HEAD_FAILED: EXIT_/);
  assert.throws(() => gitOutput(root, 'synthetic-private-output', 'status'), /GIT_OPERATION_UNKNOWN/);
});

test('Git LFS prerequisite denies missing, failed, timed-out and unexpected executables without leaking output', () => {
  const root = '/synthetic/preview';
  const success = (command, args, options) => {
    assert.equal(command, 'git');
    assert.deepEqual(args, ['lfs', 'version']);
    assert.equal(options.cwd, root);
    assert.equal(options.timeout, 10000);
    assert.equal(options.maxBuffer, 65536);
    assert.deepEqual(options.stdio, ['ignore', 'pipe', 'pipe']);
    return { status: 0, stdout: 'git-lfs/3.3.0 (fixture)\n' };
  };
  assert.doesNotThrow(() => requireGitLfs(root, success));
  for (const result of [
    { status: 1, stderr: 'synthetic-private-output' },
    { status: null, error: { code: 'ENOENT' } },
    { status: null, error: { code: 'ETIMEDOUT' } },
    { status: 0, stdout: 'synthetic-private-output' },
  ]) {
    assert.throws(() => requireGitLfs(root, () => result), error =>
      /^GIT_LFS_REQUIRED:/.test(error.message) && !error.message.includes('synthetic-private-output'));
  }
});
