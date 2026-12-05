// Isolated GitHub-hosted runner validation. Uses the candidate's checkout
// and map-verification code on the exact selected source. Never wakes, SSHs
// to, or publishes through the owner's dedicated Codespace or Expo account.
import { spawn, execFileSync } from 'node:child_process';
import { lstatSync, mkdtempSync, realpathSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { switchPreviewCheckout, requireSyncSnapshot, gitOutput, startupFailureCategory } from '../../../scripts/codespaces/start-codespace-expo.mjs';
import {
  readGitSourceEvidence, readBounded, metroMapUrl, sourceMapShape, verifyPreviewSourceMap,
} from './verify-codespace-served-source.mjs';

const PORT = 8081;
const SHA = /^[0-9a-f]{40}$/;
const REF = 'refs/heads/fix/codespaces-preview-reliability';
const env = process.env;

// Expo's host-selection flags are mutually exclusive. EXPO_OFFLINE disables
// supported network requests without changing the explicit localhost host mode.
export function candidateMetroLaunch(parentEnv, home) {
  return {
    args: ['start', '--go', '--localhost', '--port', String(PORT), '--max-workers', '2'],
    env: {
      PATH: parentEnv.PATH, HOME: home, TMPDIR: parentEnv.RUNNER_TEMP || tmpdir(),
      LANG: 'C.UTF-8', CI: 'true', EXPO_NO_TELEMETRY: '1', EXPO_NO_DOTENV: '1',
      EXPO_OFFLINE: '1',
    },
  };
}

export function candidateStartupCategory(log) {
  if (/Specify at most one of:|BAD_ARGS|Unknown (?:option|argument)/i.test(log)) return 'CLI_ARGUMENTS';
  if (/EXPO_OFFLINE|Invalid environment variable|Invalid boolean/i.test(log)) return 'CLI_ENVIRONMENT';
  return startupFailureCategory(log);
}

// Use the hosted runner's managed temporary root rather than shared /tmp.
export function createCandidateHome(runnerTemp) {
  if (typeof runnerTemp !== 'string' || !isAbsolute(runnerTemp)) throw Error('CANDIDATE_TEMP_DENIED');
  const parent = realpathSync(runnerTemp);
  const stat = lstatSync(parent);
  if (parent === '/' || !stat.isDirectory() || stat.uid !== process.getuid()) {
    throw Error('CANDIDATE_TEMP_DENIED');
  }
  return { parent, path: mkdtempSync(join(parent, 'tk-ci-home-')) };
}

export function cleanupCandidateHome(home) {
  const { parent, path } = home;
  if (parent === '/' || dirname(path) !== parent || realpathSync(parent) !== parent ||
      !/^tk-ci-home-[a-zA-Z0-9]{6}$/.test(basename(path))) throw Error('CANDIDATE_CLEANUP_DENIED');
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return;
  if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== process.getuid() ||
      realpathSync(path) !== path) throw Error('CANDIDATE_CLEANUP_DENIED');
  // Native rm is scoped to the verified directory; no shell expansion, sudo,
  // permission widening or traversal of nested symlinks/mounts.
  execFileSync('/usr/bin/rm', ['-rf', '--one-file-system', '--', path], {
    timeout: 30000, stdio: ['ignore', 'ignore', 'ignore'],
  });
  if (lstatSync(path, { throwIfNoEntry: false })) throw Error('CANDIDATE_CLEANUP_INCOMPLETE');
}

async function stopCandidateMetro(child) {
  if (!child?.pid) return;
  const exited = () => child.exitCode !== null || child.signalCode !== null;
  for (const signal of ['SIGTERM', 'SIGKILL']) {
    if (exited()) return;
    child.kill(signal);
    const deadline = Date.now() + 5000;
    while (!exited() && Date.now() < deadline) await delay(100);
  }
  if (!exited()) throw Error('CANDIDATE_METRO_STOP_TIMEOUT');
}

async function assertPortFree() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(PORT, '127.0.0.1', resolve);
  });
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

async function main() {
  let stage = 'CONTEXT';
  let child, launchError, privateHome, startupLog = '', verifiedHead;
  try {
    const head = env.APPROVED_HEAD, base = env.APPROVED_BASE, mergeBase = env.APPROVED_MERGE_BASE;
    const platform = env.PREVIEW_PLATFORM;
    if (env.GITHUB_ACTIONS !== 'true' || env.RUNNER_ENVIRONMENT !== 'github-hosted' ||
        env.GITHUB_REF !== REF || env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
        ![head, base, mergeBase].every(value => SHA.test(value ?? '')) ||
        !['all', 'android', 'ios'].includes(platform)) throw Error('CANDIDATE_CONTEXT_DENIED');
    const root = realpathSync(join(env.GITHUB_WORKSPACE, 'source'));
    const tools = realpathSync(join(env.GITHUB_WORKSPACE, 'tooling'));
    if (root === tools || realpathSync(process.cwd()) !== realpathSync(env.GITHUB_WORKSPACE)) {
      throw Error('CANDIDATE_CONTEXT_DENIED');
    }
    const git = (...args) => execFileSync('git', args, {
      cwd: root, encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    const snapshot = expected => requireSyncSnapshot(expected,
      gitOutput(root, 'HEAD', 'rev-parse', 'HEAD').trim(),
      gitOutput(root, 'WORKTREE', 'status', '--porcelain=v1', '--untracked-files=normal'));
    stage = 'GIT_SWITCH';
    snapshot(head);
    if (git('merge-base', base, head) !== mergeBase) throw Error('CANDIDATE_MERGE_BASE_DENIED');
    switchPreviewCheckout(root, base, true);
    snapshot(base);
    switchPreviewCheckout(root, head, true);
    snapshot(head);
    console.log('Candidate Git switching PASS: exact base to selected PR, detached and clean.');

    // Child processes get an allowlisted environment and a fresh HOME, not
    // Actions credentials, Expo login or the caller's credential helpers.
    privateHome = createCandidateHome(env.RUNNER_TEMP);
    const { args, env: childEnv } = candidateMetroLaunch(env, privateHome.path);
    stage = 'DEPENDENCIES';
    execFileSync('npm', ['ci', '--no-audit', '--no-fund'], {
      cwd: root, env: childEnv, timeout: 10 * 60000, stdio: 'inherit',
    });
    const { tracked, affected } = readGitSourceEvidence(root, head, mergeBase);
    stage = 'METRO_PORT';
    await assertPortFree();
    stage = 'METRO_SPAWN';
    child = spawn(join(root, 'node_modules/.bin/expo'), args, {
      cwd: root, env: childEnv, stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.on('error', error => { launchError = error; });
    // Capture only a bounded tail for fixed-category diagnostics. Never print
    // raw child output, manifests, source contents or signed URLs.
    const capture = chunk => { startupLog = (startupLog + chunk.toString('utf8')).slice(-65536); };
    child.stdout.on('data', capture);
    child.stderr.on('data', capture);
    stage = 'METRO_READY';
    const requireChild = () => {
      if (launchError) throw Error('CANDIDATE_METRO_SPAWN_FAILED');
      if (child.exitCode !== null || child.signalCode !== null || !child.pid) {
        throw Error('CANDIDATE_METRO_EXITED');
      }
    };
    const deadline = Date.now() + 180000;
    let healthy = false;
    while (Date.now() < deadline) {
      requireChild();
      try {
        const response = await fetch('http://127.0.0.1:' + PORT + '/status', {
          redirect: 'error', signal: AbortSignal.timeout(2000),
        });
        healthy = response.ok && (await response.text()).trim() === 'packager-status:running';
      } catch { /* Retry only startup readiness. */ }
      if (healthy) break;
      await delay(1000);
    }
    if (!healthy) throw Error('CANDIDATE_METRO_START_TIMEOUT');
    requireChild();
    console.log('Candidate isolated offline Metro is healthy.');
    for (const p of platform === 'all' ? ['android', 'ios'] : [platform]) {
      stage = 'MANIFEST_' + p.toUpperCase();
      requireChild();
      const manifest = await readBounded('http://127.0.0.1:' + PORT + '/', 65536, { 'expo-platform': p }, PORT);
      stage = 'SOURCE_MAP_' + p.toUpperCase();
      const map = await readBounded(metroMapUrl(manifest, p, PORT), undefined, {}, PORT);
      stage = 'SOURCE_CONTENT_' + p.toUpperCase();
      const shape = sourceMapShape(map);
      const result = verifyPreviewSourceMap(map, tracked, affected, p, root);
      requireChild();
      console.log('Candidate Metro ' + p + ': PASS (' + result.count + ' app modules verified; ' +
        result.affectedCount + ' affected; map=' + shape + ').');
    }
    stage = 'FINAL_SNAPSHOT';
    snapshot(head);
    verifiedHead = head;
  } catch (error) {
    const code = typeof error?.code === 'string' && /^(?:MAP_[A-Z_]+|HTTP_[A-Z_]+|BUNDLE_URL_[A-Z_]+)$/.test(error.code)
      ? '; reason=' + error.code : '';
    const startup = stage.startsWith('METRO_') ? '; category=' +
      (error?.code === 'EADDRINUSE' ? 'PORT_CONFLICT' : candidateStartupCategory(startupLog)) +
      '; child_exit=' + (Number.isInteger(child?.exitCode) ? child.exitCode : 'none') +
      '; startup_reason=' + (['CANDIDATE_METRO_SPAWN_FAILED', 'CANDIDATE_METRO_EXITED',
        'CANDIDATE_METRO_START_TIMEOUT'].includes(error?.message) ? error.message : 'UNKNOWN') : '';
    console.error('CANDIDATE_CI_FAILED: stage=' + stage + code + startup);
    process.exitCode = 1;
  } finally {
    try {
      await stopCandidateMetro(child);
      if (privateHome) cleanupCandidateHome(privateHome);
      console.log('Candidate isolated Metro and private HOME cleanup PASS.');
    } catch (error) {
      const reason = ['CANDIDATE_METRO_STOP_TIMEOUT', 'CANDIDATE_CLEANUP_DENIED',
        'CANDIDATE_CLEANUP_INCOMPLETE'].includes(error?.message) ? error.message : 'CANDIDATE_CLEANUP_FAILED';
      console.error('CANDIDATE_CI_FAILED: stage=CLEANUP; reason=' + reason);
      process.exitCode = 1;
    }
  }
  if (verifiedHead && !process.exitCode) {
    console.log('CANDIDATE_CI_METRO_PASS: isolated runner, exact selected source ' + verifiedHead + '.');
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
