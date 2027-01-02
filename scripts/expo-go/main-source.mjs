import { actionsRepository, isActionsRepository, repositoryFromRemote } from '../native/repository-identity.mjs';
import expoProject from '../../config/expo-project.cjs';
const { resolveExpoProject } = expoProject;
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyOtaBundle } from '../../.github/scripts/eas/verify-eas-preview.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const sha = /^[0-9a-f]{40}$/;

// Keep the publication API synchronous. No Expo/GitHub credentials or ambient
// Node options are inherited by the public metadata reader.
function publicName() {
  const identity = new URL('../native/repository-identity.mjs', import.meta.url);
  const code = 'import { publicRepository } from ' + JSON.stringify(identity.href) +
    '; process.stdout.write((await publicRepository()).full_name);';
  return execFileSync(process.execPath, ['--input-type=module', '-e', code], {
    encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'],
    env: { SystemRoot: process.env.SystemRoot },
  });
}

export function verifyMainSource(expectedHead, execute = execFileSync, context = process.env, readPublicName = publicName) {
  const env = { ...context, GIT_TERMINAL_PROMPT: '0' };
  delete env.EXPO_TOKEN;
  delete env.GH_TOKEN;
  delete env.GITHUB_TOKEN;
  const git = (...args) => execute('git', args,
    { cwd: root, env, encoding: 'utf8', timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'] }).replace(/\r?\n$/, '');
  const head = git('rev-parse', 'HEAD');
  if (!sha.test(head) || (expectedHead !== undefined && expectedHead !== head)) {
    throw Error('Main card checkout does not match the selected commit.');
  }
  if (context.GITHUB_ACTIONS === 'true' && (!isActionsRepository(context) ||
      context.GITHUB_EVENT_NAME !== 'push' || context.GITHUB_REF !== 'refs/heads/main' ||
      context.GITHUB_SHA !== head)) {
    throw Error('Automatic card publication requires an exact TK-Money main push.');
  }
  if (git('status', '--porcelain=v1', '--untracked-files=normal')) {
    throw Error('Save local changes before publishing the main Projects card.');
  }
  const origin = repositoryFromRemote(git('remote', 'get-url', 'origin'));
  // Manual repairs have no platform event. Resolve the stable ID without credentials.
  const name = context.GITHUB_ACTIONS === 'true' ? actionsRepository(context) : readPublicName();
  if (origin !== name) throw Error('Unexpected card source repository.');
  const remote = git('-c', 'http.followRedirects=false', 'ls-remote', '--refs', 'origin', 'refs/heads/main').split(/\s+/);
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

function cardOrigin(head, env) {
  if (env.GITHUB_ACTIONS !== 'true' || env.GITHUB_EVENT_NAME !== 'push' ||
      env.GITHUB_REF !== 'refs/heads/main' || env.GITHUB_SHA !== head ||
      ![env.GITHUB_RUN_ID, env.GITHUB_RUN_ATTEMPT].every(n => typeof n === 'string' && /^[1-9][0-9]*$/.test(n))) {
    throw Error('Prepared card source differs from the selected main push.');
  }
  return { repository: actionsRepository(env), repositoryId: env.GITHUB_REPOSITORY_ID,
    ownerId: env.GITHUB_REPOSITORY_OWNER_ID, run: env.GITHUB_RUN_ID, attempt: env.GITHUB_RUN_ATTEMPT };
}

export function recordPreparedCard(dir, head, sdkVersion, execute = execFileSync, env = process.env) {
  const { owner, slug, projectId } = resolveExpoProject();
  const actual = execute('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', timeout: 30_000 }).trim();
  const dirty = execute('git', ['status', '--porcelain=v1', '--untracked-files=normal'],
    { cwd: root, encoding: 'utf8', timeout: 30_000 }).trim();
  if (!sha.test(head) || actual !== head || dirty || !/^\d+\.\d+\.\d+$/.test(sdkVersion)) {
    throw Error('Prepared card source/SDK does not match this checkout.');
  }
  verifyOtaBundle(dir, 'all');
  writeFileSync(join(dir, 'source.json'), JSON.stringify({ ...cardOrigin(head, env), head, sdkVersion,
    runtimeVersion: `exposdk:${sdkVersion}`, owner, slug, projectId }) + '\n');
}

export function requirePreparedCard(dir, head, sdkVersion, env = process.env) {
  const { owner, slug, projectId } = resolveExpoProject();
  verifyOtaBundle(dir, 'all');
  const source = JSON.parse(readFileSync(join(dir, 'source.json'), 'utf8'));
  if (Object.entries(cardOrigin(head, env)).some(([key, value]) => source[key] !== value) ||
      source.owner !== owner || source.slug !== slug || source.head !== head || source.sdkVersion !== sdkVersion || source.projectId !== projectId ||
      source.runtimeVersion !== `exposdk:${sdkVersion}`) {
    throw Error('Prepared card artifact differs from the selected main source or SDK.');
  }
}
