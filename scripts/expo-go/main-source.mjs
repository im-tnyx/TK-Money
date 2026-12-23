import expoProject from '../../config/expo-project.cjs';
const { resolveExpoProject } = expoProject;
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyOtaBundle } from '../../.github/scripts/eas/verify-eas-preview.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const sha = /^[0-9a-f]{40}$/;

export function verifyMainSource(expectedHead, execute = execFileSync, context = process.env) {
  const env = { ...context, GIT_TERMINAL_PROMPT: '0' };
  delete env.EXPO_TOKEN;
  delete env.GH_TOKEN;
  delete env.GITHUB_TOKEN;
  const git = (...args) => execute('git', args,
    { cwd: root, env, encoding: 'utf8', timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const head = git('rev-parse', 'HEAD');
  if (!sha.test(head) || (expectedHead !== undefined && expectedHead !== head)) {
    throw Error('Main card checkout does not match the selected commit.');
  }
  if (context.GITHUB_ACTIONS === 'true' && (context.GITHUB_REPOSITORY !== 'im-tnyx/TK-Money' ||
      context.GITHUB_EVENT_NAME !== 'push' || context.GITHUB_REF !== 'refs/heads/main' ||
      context.GITHUB_SHA !== head)) {
    throw Error('Automatic card publication requires an exact TK-Money main push.');
  }
  if (git('status', '--porcelain=v1', '--untracked-files=normal')) {
    throw Error('Save local changes before publishing the main Projects card.');
  }
  const origin = git('remote', 'get-url', 'origin').replace(/\.git$/, '');
  if (!['https://github.com/im-tnyx/TK-Money', 'git@github.com:im-tnyx/TK-Money',
    'ssh://git@github.com/im-tnyx/TK-Money'].includes(origin)) throw Error('Unexpected card source repository.');
  const remote = git('ls-remote', '--refs', 'origin', 'refs/heads/main').split(/\s+/);
  if (remote.length !== 2 || !sha.test(remote[0]) || remote[1] !== 'refs/heads/main') {
    throw Error('Unable to verify the latest main commit.');
  }
  if (remote[0] !== head) {
    const error = Error('Main moved or this is a PR checkout. Publish the latest clean main commit; test PRs through live preview.');
    error.code = 'STALE_MAIN';
    throw error;
  }
  return head;
}

export function recordPreparedCard(dir, head, sdkVersion, execute = execFileSync) {
  const { owner, slug, projectId } = resolveExpoProject();
  const actual = execute('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', timeout: 30_000 }).trim();
  const dirty = execute('git', ['status', '--porcelain=v1', '--untracked-files=normal'],
    { cwd: root, encoding: 'utf8', timeout: 30_000 }).trim();
  if (!sha.test(head) || actual !== head || dirty || !/^\d+\.\d+\.\d+$/.test(sdkVersion)) {
    throw Error('Prepared card source/SDK does not match this checkout.');
  }
  verifyOtaBundle(dir, 'all');
  writeFileSync(join(dir, 'source.json'), JSON.stringify({ head, sdkVersion,
    runtimeVersion: `exposdk:${sdkVersion}`, owner, slug, projectId }) + '\n');
}

export function requirePreparedCard(dir, head, sdkVersion) {
  const { owner, slug, projectId } = resolveExpoProject();
  verifyOtaBundle(dir, 'all');
  const source = JSON.parse(readFileSync(join(dir, 'source.json'), 'utf8'));
  if (source.owner !== owner || source.slug !== slug || source.head !== head || source.sdkVersion !== sdkVersion || source.projectId !== projectId ||
      source.runtimeVersion !== `exposdk:${sdkVersion}`) {
    throw Error('Prepared card artifact differs from the selected main source or SDK.');
  }
}
