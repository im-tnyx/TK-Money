// Isolated GitHub-hosted runner validation. Uses the candidate's checkout
// and map-verification code on the exact selected source. Never wakes, SSHs
// to, or publishes through the owner's dedicated Codespace or Expo account.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { switchPreviewCheckout, requireSyncSnapshot, gitOutput } from '../../../scripts/codespaces/start-codespace-expo.mjs';
import {
  readGitSourceEvidence, readBounded, metroMapUrl, sourceMapShape, verifyPreviewSourceMap,
} from './verify-codespace-served-source.mjs';

const PORT = 8081;
const SHA = /^[0-9a-f]{40}$/;
const REF = 'refs/heads/fix/codespaces-preview-reliability';
const env = process.env;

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
  let child, launchError, privateHome;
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
    privateHome = mkdtempSync(join(tmpdir(), 'tk-ci-home-'));
    const childEnv = {
      PATH: env.PATH, HOME: privateHome, TMPDIR: env.RUNNER_TEMP || tmpdir(),
      LANG: 'C.UTF-8', CI: 'true', EXPO_NO_TELEMETRY: '1', EXPO_NO_DOTENV: '1',
    };
    stage = 'DEPENDENCIES';
    execFileSync('npm', ['ci', '--no-audit', '--no-fund'], {
      cwd: root, env: childEnv, timeout: 10 * 60000, stdio: 'inherit',
    });
    const { tracked, affected } = readGitSourceEvidence(root, head, mergeBase);
    stage = 'METRO_START';
    await assertPortFree();
    child = spawn(join(root, 'node_modules/.bin/expo'), [
      'start', '--go', '--localhost', '--offline', '--port', String(PORT), '--max-workers', '2',
    ], { cwd: root, env: childEnv, stdio: ['ignore', 'pipe', 'pipe'] });
    child.on('error', error => { launchError = error; });
    // Drain logs without printing arbitrary source or environment values.
    child.stdout.resume();
    child.stderr.resume();
    const requireChild = () => {
      if (launchError || child.exitCode !== null || child.signalCode !== null || !child.pid) {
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
    console.log('CANDIDATE_CI_METRO_PASS: isolated runner, exact selected source ' + head + '.');
  } catch (error) {
    const code = typeof error?.code === 'string' && /^(?:MAP_[A-Z_]+|HTTP_[A-Z_]+|BUNDLE_URL_[A-Z_]+)$/.test(error.code)
      ? '; reason=' + error.code : '';
    console.error('CANDIDATE_CI_FAILED: stage=' + stage + code);
    process.exitCode = 1;
  } finally {
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');
      const deadline = Date.now() + 5000;
      while (child.exitCode === null && child.signalCode === null && Date.now() < deadline) await delay(100);
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }
    if (privateHome) rmSync(privateHome, { recursive: true, force: true });
  }
}
await main();
