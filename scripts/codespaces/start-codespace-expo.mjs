import expoProject from '../../config/expo-project.cjs';
const { resolveExpoProject } = expoProject;
import { createHash, randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { constants, closeSync, existsSync, fstatSync, fsyncSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { TextDecoder } from 'node:util';

import {
  commandSessionHasLiveMember, currentBootId, groupListener, inspectManagedMetro, isMobileCommand, listeners, metroGroup,
  ownedMetro, processIdentity, processStat, readManagedRecordSnapshot, retryOwnership, runSettledPreviewCommand,
  METRO_CUSTODY_FILE, readMetroCustodySnapshot, requireRunningMetroCustody, requireSettledMetroCustody,
  requireSupervisedMetroIdentity, runtimeMetroUid, requireWorkerQuiescent,
} from '../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs';

export { isMobileCommand };

const packed = import.meta.url.startsWith('data:');
const streamed = process.argv[1] === '-' || packed;
const ROOT = streamed ? '/var/lib/tk-money-preview/checkout' : resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const STATE = join(homedir(), '.cache', 'tk-money-expo-preview');
const PID_FILE = join(STATE, 'metro.json');
const DEPENDENCY_MARKER = join(STATE, 'preview-dependency-manifests.sha256');
export const ACTIVE_REFRESH_PENDING_FILE = 'active-refresh-pending.json';
const LOG_FILE = join(STATE, 'metro.log');
const PORT = 8081;
const RESTRICTED_LAUNCHER = '/usr/local/libexec/tk-money-preview/restricted-preview';
const TRUSTED_SSH_SHELL = '/usr/local/libexec/tk-money-preview/trusted-ssh-shell';
const START_TIMEOUT_MS = 180_000;
const MANUAL_START_TIMEOUT_MS = 90_000;
const TERM_TIMEOUT_MS = 10_000;
const KILL_TIMEOUT_MS = 5_000;
export const INSTALL_TIMEOUT_MS = 10 * 60_000;

export function restrictedRuntimeCommand(mode, project = resolveExpoProject(), port) {
  if (!['install', 'whoami', 'metro'].includes(mode) ||
      (mode === 'metro' && (!Number.isInteger(port) || port < 8081 || port > 8085)) ||
      (mode !== 'metro' && port !== undefined)) throw Error('PREVIEW_WORKER_OPERATION_DENIED');
  return [RESTRICTED_LAUNCHER, [mode, project.owner, project.slug, project.projectId,
    ...(mode === 'metro' ? [String(port)] : [])]];
}

export function requireRuntimeBoundary() {
  if (!streamed) return;
  const launcher = lstatSync(RESTRICTED_LAUNCHER, { throwIfNoEntry: false });
  const shell = lstatSync(TRUSTED_SSH_SHELL, { throwIfNoEntry: false });
  const node = readFileSync('/etc/passwd', 'utf8').split('\n')
    .filter(line => line.startsWith('node:'));
  if (!launcher?.isFile() || launcher.uid !== 0 || (launcher.mode & 0o7777) !== 0o4755 ||
      !shell?.isFile() || shell.uid !== 0 || (shell.mode & 0o7777) !== 0o755 ||
      node.length !== 1 || node[0].split(':')[6] !== TRUSTED_SSH_SHELL) {
    throw Error('PREVIEW_BOUNDARY_NOT_INSTALLED');
  }
  runtimeMetroUid();
}

export function parseStartTicks(stat) {
  const marker = stat.lastIndexOf(')');
  if (marker < 0) return null;
  return stat.slice(marker + 1).trim().split(/\s+/)[19] || null;
}

export function validExpoGoTunnel(raw) {
  if (typeof raw !== 'string') return false;
  try {
    const url = new URL(raw);
    return ['exp:', 'exps:'].includes(url.protocol)
      && (url.hostname.endsWith('.on.expo.app') || url.hostname.endsWith('.exp.direct'))
      && !url.username && !url.password;
  } catch {
    return false;
  }
}

const PREVIEW_CREDENTIAL_KEYS = ['GITHUB_TOKEN', 'GH_TOKEN', 'GH_ENTERPRISE_TOKEN',
  'GITHUB_ENTERPRISE_TOKEN', 'PR_READ_TOKEN', 'CODESPACES_TOKEN', 'EXPO_TOKEN'];

function previewProcessEnvironment(parentEnv = process.env) {
  const env = { ...parentEnv };
  for (const key of PREVIEW_CREDENTIAL_KEYS) delete env[key];
  return env;
}

export function metroChildEnvironment(parentEnv = process.env) {
  // Expo SDK 58 accepts CI only as true/false/1/0; an empty string crashes Metro startup.
  // This local Expo Go preview is interactive, not an unattended CI build.
  return { ...previewProcessEnvironment(parentEnv), EXPO_NO_TELEMETRY: '1', CI: 'false' };
}

export function validWhoami(result, expectedOwner = resolveExpoProject().owner) {
  if (result.status !== 0 || result.error || typeof expectedOwner !== 'string') return false;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(expectedOwner)) return false;
  // Exact-account equality is required: do not connect TK Money under another Expo account.
  return String(result.stdout || '').trim() === expectedOwner;
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export function checkStartupIdentity(pid, startTicks, proc, projectRoot = ROOT, uid = runtimeMetroUid()) {
  if (!proc) return false;
  if (proc.pid !== pid || proc.startTicks !== startTicks) {
    throw Error('PID_REUSED: Metro startup PID no longer identifies the spawned process.');
  }
  if (proc.uid !== uid || proc.group !== pid || proc.session !== pid || proc.cwd !== projectRoot) {
    throw Error('START_IDENTITY_UNKNOWN: Metro startup UID, group, session or directory did not match.');
  }
  return ownedMetro({ pid, startTicks }, proc, projectRoot);
}

export function requireStartupIdentity(pid, startTicks, readIdentity = processIdentity) {
  if (!checkStartupIdentity(pid, startTicks, readIdentity(pid))) {
    throw Error('START_IDENTITY_UNKNOWN: The original Metro process could not be verified before writing its record.');
  }
}

export function recordMatches(record, proc, projectRoot = ROOT) {
  return ownedMetro(record, proc, projectRoot);
}

const RUNTIME_INPUT = /^(?:(?:package(?:-lock)?|npm-shrinkwrap|app|tsconfig(?:\.[^/]+)?|jsconfig)\.json|\.(?:npmrc|nvmrc|node-version|babelrc(?:\.[^/]+)?)|(?:app|metro|babel)\.config\.[^/]+|(?:\.devcontainer|patches|plugins)\/.+|scripts\/codespaces\/start-codespace-expo\.mjs|config\/expo-project\.(?:json|cjs))$/u;

const GIT_OPERATIONS = new Set(['HEAD', 'FETCH_HEAD', 'WORKTREE', 'BRANCH', 'RUNTIME_TREE', 'DEPENDENCY_TREE', 'FAST_FORWARD', 'DETACH']);

class PreviewGitError extends Error {}

// Report fixed operation names and numeric exit status only, never raw Git
// stderr, hook output, arguments or credentials.
export function gitOutput(root, operation, ...args) {
  if (!GIT_OPERATIONS.has(operation)) throw Error('GIT_OPERATION_UNKNOWN');
  const result = spawnSync('git', args, {
    cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
    timeout: ['FAST_FORWARD', 'DETACH'].includes(operation) ? 120_000 : 30_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.status !== 0 || result.error) {
    const category = result.error?.code === 'ETIMEDOUT' ? 'TIMEOUT'
      : result.error?.code === 'ENOBUFS' ? 'OUTPUT_LIMIT'
      : result.error ? 'SPAWN_FAILED'
      : Number.isInteger(result.status) ? 'EXIT_' + result.status : 'SIGNAL';
    throw new PreviewGitError('GIT_' + operation + '_FAILED: ' + category);
  }
  return result.stdout;
}

async function eventGitOutput(root, operation, checkpoint, ...args) {
  if (!GIT_OPERATIONS.has(operation)) throw Error('GIT_OPERATION_UNKNOWN');
  const output = await runSettledPreviewCommand('git', args, {
    cwd: root, timeout: ['FAST_FORWARD', 'DETACH'].includes(operation) ? 120_000 : 30_000,
    checkpoint,
  });
  return output.toString('utf8');
}

export async function requireEventGitLfs(root, checkpoint) {
  const output = await runSettledPreviewCommand('git', ['lfs', 'version'], {
    cwd: root, timeout: 10_000, maxBuffer: 64 * 1024, checkpoint,
  });
  if (!/^git-lfs\/\d/.test(output.toString('utf8').trim())) throw Error('GIT_LFS_REQUIRED');
}

export async function switchEventPreviewCheckout(root, target, detached, checkpoint) {
  if (!/^[0-9a-f]{40}$/.test(target)) throw Error('Invalid preview checkout revision.');
  const run = (operation, ...args) => eventGitOutput(root, operation, checkpoint, ...args);
  if (detached) await run('DETACH', '-c', 'advice.detachedHead=false', 'switch', '--detach', target);
  else await run('FAST_FORWARD', 'merge', '--ff-only', target);
  // No recovery checkout on error or abort: retain the durable marker.
  requireSyncSnapshot(target, (await run('HEAD', 'rev-parse', 'HEAD')).trim(),
    await run('WORKTREE', 'status', '--porcelain=v1', '--untracked-files=normal'));
  if (detached && (await run('BRANCH', 'branch', '--show-current')).trim()) {
    throw Error('GIT_DETACH_FAILED: HEAD_NOT_DETACHED');
  }
}

// Check the real Git LFS executable through Git before touching the running
// preview. A provider-installed LFS post-checkout hook may exist even when
// the selected source contains no LFS objects. Do not skip or alter hooks.
export function requireGitLfs(root = ROOT, run = spawnSync) {
  const result = run('git', ['lfs', 'version'], {
    cwd: root, encoding: 'utf8', timeout: 10_000, maxBuffer: 64 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.status !== 0 || result.error ||
      typeof result.stdout !== 'string' || !/^git-lfs\/\d/.test(result.stdout.trim())) {
    throw Error('GIT_LFS_REQUIRED: Install Git LFS in the dedicated Codespace or rebuild its reviewed devcontainer before preview synchronization.');
  }
}

export function switchPreviewCheckout(root, target, detached) {
  if (!/^[0-9a-f]{40}$/.test(target)) throw Error('Invalid preview checkout revision.');
  try {
    if (detached) gitOutput(root, 'DETACH', '-c', 'advice.detachedHead=false', 'switch', '--detach', target);
    else gitOutput(root, 'FAST_FORWARD', 'merge', '--ff-only', target);
  } catch (error) {
    if (!(error instanceof PreviewGitError)) throw error;
    // Git can move HEAD before a post-checkout hook fails. Diagnose the
    // resulting state, but never silently turn a failed checkout into success.
    let state = 'CHECKOUT_STATE_UNKNOWN';
    try {
      const actual = gitOutput(root, 'HEAD', 'rev-parse', 'HEAD').trim();
      const clean = gitOutput(root, 'WORKTREE', 'status', '--porcelain=v1', '--untracked-files=normal') === '';
      state = actual === target ? (clean ? 'TARGET_CLEAN' : 'TARGET_DIRTY')
        : (clean ? 'OTHER_HEAD_CLEAN' : 'OTHER_HEAD_DIRTY');
    } catch { /* Preserve the original failure without leaking Git output. */ }
    throw new PreviewGitError(error.message + '; ' + state);
  }
  requireSyncSnapshot(target, gitOutput(root, 'HEAD', 'rev-parse', 'HEAD').trim(),
    gitOutput(root, 'WORKTREE', 'status', '--porcelain=v1', '--untracked-files=normal'));
  if (detached && gitOutput(root, 'BRANCH', 'branch', '--show-current').trim()) {
    throw Error('GIT_DETACH_FAILED: HEAD_NOT_DETACHED');
  }
}

export function runtimeFingerprint(revision, root = ROOT) {
  if (!/^[0-9a-f]{40}$/.test(revision)) throw Error('Invalid preview runtime revision.');
  const tree = gitOutput(root, 'RUNTIME_TREE', 'ls-tree', '-r', '-z', '--full-tree', revision);
  return fingerprintTree(tree, root);
}

function fingerprintTree(tree, root) {
  const runtimeEntries = tree.split('\0').filter((entry) =>
    RUNTIME_INPUT.test(entry.slice(entry.indexOf('\t') + 1)));
  const hash = createHash('sha256').update(process.version).update('\0').update(JSON.stringify(runtimeEntries))
    .update(JSON.stringify(resolveExpoProject()));
  // Local Expo env files may influence Metro without appearing in Git. Never log their contents or digest.
  for (const name of ['.env', '.env.local', '.env.development', '.env.development.local']) {
    try {
      const value = readFileSync(join(root, name));
      hash.update(JSON.stringify([name, createHash('sha256').update(value).digest('hex')]));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return hash.digest('hex');
}

async function eventRuntimeFingerprint(revision, checkpoint, root = ROOT) {
  if (!/^[0-9a-f]{40}$/.test(revision)) throw Error('Invalid preview runtime revision.');
  return fingerprintTree(await eventGitOutput(root, 'RUNTIME_TREE', checkpoint,
    'ls-tree', '-r', '-z', '--full-tree', revision), root);
}

function dependencyStamp(revision) {
  const manifests = gitOutput(ROOT, 'DEPENDENCY_TREE', 'ls-tree', '-r', '-z', '--full-tree', revision, '--',
    'package.json', 'package-lock.json', 'npm-shrinkwrap.json', '.npmrc', 'patches');
  return createHash('sha256').update(process.version).update('\0').update(manifests).digest('hex');
}

async function eventDependencyStamp(revision, checkpoint) {
  const manifests = await eventGitOutput(ROOT, 'DEPENDENCY_TREE', checkpoint,
    'ls-tree', '-r', '-z', '--full-tree', revision, '--',
    'package.json', 'package-lock.json', 'npm-shrinkwrap.json', '.npmrc', 'patches');
  return createHash('sha256').update(process.version).update('\0').update(manifests).digest('hex');
}

// The running-only observer publishes a durable checkpoint before its Git
// mutation. A lifecycle entrypoint must not boot Metro on an interrupted tree.
export function requireNoInterruptedRefresh(state = STATE) {
  if (lstatSync(join(state, ACTIVE_REFRESH_PENDING_FILE), { throwIfNoEntry: false })) {
    throw Error('ACTIVE_INTERRUPTED_REFRESH');
  }
}

export function syncStateDirectory(state) {
  const fd = openSync(state, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try { fsyncSync(fd); } finally { closeSync(fd); }
}

const INCOMPLETE_DEPENDENCIES = 'INCOMPLETE';

function readDependencyStamp(marker) {
  const initial = lstatSync(marker, { throwIfNoEntry: false });
  if (!initial) return null;
  const safe = stat => stat.isFile() && stat.uid === process.getuid() &&
    !(stat.mode & 0o077) && stat.nlink === 1 && stat.size <= 128;
  if (!safe(initial)) throw Error('DEPENDENCY_STAMP_UNSAFE');
  const fd = openSync(marker, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!safe(stat) || stat.dev !== initial.dev || stat.ino !== initial.ino) throw Error('DEPENDENCY_STAMP_UNSAFE');
    const value = readFileSync(fd, 'utf8').trim();
    if (value !== INCOMPLETE_DEPENDENCIES && !/^[0-9a-f]{64}$/.test(value)) throw Error('DEPENDENCY_STAMP_INVALID');
    return value;
  } finally { closeSync(fd); }
}

function writeDependencyStamp(marker, value) {
  readDependencyStamp(marker);
  const pending = marker + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(pending, value + '\n', { flag: 'wx', mode: 0o600, flush: true });
    renameSync(pending, marker);
    syncStateDirectory(dirname(marker));
  } finally { rmSync(pending, { force: true }); }
}

export function requireCompleteDependencies(marker = DEPENDENCY_MARKER) {
  if (readDependencyStamp(marker) === INCOMPLETE_DEPENDENCIES) {
    throw Error('DEPENDENCY_INSTALL_INCOMPLETE: Run the authorized preview sync to reinstall locked dependencies.');
  }
}

// Invalidate the success stamp durably BEFORE npm can change node_modules.
// Retain an explicit incomplete state on failure or hard service interruption,
// even after an interrupted-source checkpoint has been cleared.
export function installLockedDependencies(marker, stamp, root = ROOT, run = spawnSync) {
  if (!/^[0-9a-f]{64}$/.test(stamp)) throw Error('DEPENDENCY_STAMP_INVALID');
  writeDependencyStamp(marker, INCOMPLETE_DEPENDENCIES);
  const [file, args] = streamed ? restrictedRuntimeCommand('install')
    : ['npm', ['ci', '--no-audit', '--no-fund']];
  const install = run(file, args, {
    cwd: root, stdio: streamed ? ['ignore', 'inherit', 'inherit'] : 'inherit',
    timeout: INSTALL_TIMEOUT_MS, env: previewProcessEnvironment(),
  });
  if (install.error?.code === 'ETIMEDOUT') throw Error('DEPENDENCY_TIMEOUT: Locked dependency installation exceeded 10 minutes; retry after checking the install.');
  if (install.status !== 0 || install.error) throw Error('Unable to install locked preview dependencies.');
  writeDependencyStamp(marker, stamp);
}

export async function installEventDependencies(marker, stamp, root, checkpoint,
  run = runSettledPreviewCommand, useRestricted = streamed) {
  if (!/^[0-9a-f]{64}$/.test(stamp) || typeof checkpoint !== 'function') throw Error('DEPENDENCY_STAMP_INVALID');
  await checkpoint();
  writeDependencyStamp(marker, INCOMPLETE_DEPENDENCIES);
  // Do not release the lock merely because Stop arrived during npm. The
  // command adapter awaits settlement; its final fence prevents a success
  // stamp after cancellation. Preserve lifecycle scripts and existing args.
  const [file, args] = useRestricted ? restrictedRuntimeCommand('install')
    : ['npm', ['ci', '--no-audit', '--no-fund']];
  await run(file, args, {
    cwd: root, timeout: INSTALL_TIMEOUT_MS, env: previewProcessEnvironment(), checkpoint, capture: false,
  });
  await checkpoint();
  writeDependencyStamp(marker, stamp);
}

async function eventDependenciesMatch(revision, checkpoint) {
  return existsSync(join(ROOT, 'node_modules/.package-lock.json')) &&
    readDependencyStamp(DEPENDENCY_MARKER) === await eventDependencyStamp(revision, checkpoint);
}

function dependenciesMatch(revision) {
  return existsSync(join(ROOT, 'node_modules/.package-lock.json')) &&
    readDependencyStamp(DEPENDENCY_MARKER) === dependencyStamp(revision);
}

export function requireSyncSnapshot(expected, actual, status) {
  if (!/^[0-9a-f]{40}$/.test(expected) || actual !== expected || status !== '') {
    throw Error('Codespace checkout changed or became dirty before preview sync.');
  }
}

export function compatibleRuntime(record, fingerprint, dependenciesReady = true) {
  return !!record && dependenciesReady && record.runtimeFingerprint === fingerprint;
}

export function previewAction(current, metroHealthy, tunnelHealthy) {
  if (!current) return 'start';
  return metroHealthy && tunnelHealthy ? 'reuse' : 'recover';
}

function requireUnchangedRecord(recordPath, snapshot) {
  const current = readManagedRecordSnapshot(recordPath);
  if (!current || current.stamp !== snapshot.stamp || current.raw !== snapshot.raw) {
    throw Error('RECORD_CHANGED: Managed Metro record changed during recovery. Inspect the private preview state.');
  }
}

// All journal cleanup is under the existing lifecycle flock. Remove the
// Metro record first: an interrupted cleanup leaves a blocking journal.
function clearMetroCustody(recordPath, expected) {
  if (!expected) return;
  const current = readMetroCustodySnapshot(recordPath);
  if (!current || current.stamp !== expected.stamp || current.raw !== expected.raw) {
    throw Error('ACTIVE_METRO_CUSTODY_CHANGED');
  }
  rmSync(join(dirname(recordPath), METRO_CUSTODY_FILE));
  syncStateDirectory(dirname(recordPath));
}

// Call with the startup lock held. The read-only preflight uses the same
// ownership inspection but only the starter can remove a stale record.
export async function checkedManagedRecord(recoverStale = false, recordPath = PID_FILE, ensureFree = portIsFree, checkpoint) {
  if (checkpoint && recoverStale) throw Error('ACTIVE_EVENT_INPUT_DENIED');
  if (checkpoint) await checkpoint();
  const snapshot = readManagedRecordSnapshot(recordPath);
  if (!snapshot) {
    const journal = readMetroCustodySnapshot(recordPath);
    if (journal) {
      if (!recoverStale) throw Error('ACTIVE_METRO_CUSTODY_PENDING');
      const settled = await retryOwnership(() => requireSettledMetroCustody(null, recordPath, true));
      if (!settled || settled.header.id !== journal.header.id || readManagedRecordSnapshot(recordPath)) {
        throw Error('ACTIVE_METRO_CUSTODY_CHANGED');
      }
      await ensureFree(settled.header.port);
      if (readManagedRecordSnapshot(recordPath)) throw Error('ACTIVE_METRO_CUSTODY_CHANGED');
      clearMetroCustody(recordPath, settled);
      console.log('STALE_CUSTODY_CLEARED: Verified settled or previous-kernel-boot journal.');
    }
    return null;
  }
  const { record } = snapshot;
  if (checkpoint) requireSupervisedMetroIdentity(record);
  const inspect = () => inspectManagedMetro(record, ROOT, recordPath);
  const { state } = await retryOwnership(inspect, { checkpoint });
  if (state === 'OWNED_METRO') return record;
  if (!recoverStale) throw Error('STALE_RECORD: Run Live Expo Go Preview manually to recover the exited managed Metro.');
  await ensureFree(record.port ?? PORT);
  if ((await retryOwnership(inspect)).state !== 'STALE_RECORD') {
    throw Error('OWNERSHIP_CHANGED: Managed Metro state changed during stale-record recovery.');
  }
  requireUnchangedRecord(recordPath, snapshot);
  const journal = requireSettledMetroCustody(record, recordPath, true);
  rmSync(recordPath);
  if (journal) { syncStateDirectory(dirname(recordPath)); clearMetroCustody(recordPath, journal); }
  console.log('STALE_RECORD_CLEARED: Managed Metro exited and its group and port are clear.');
  return null;
}

// A newly spawned npm process can rewrite its command title while starting.
// Resample only a command-only denial after the full structural identity and
// listener checks passed. Never retry a foreign listener or hard identity
// mismatch, and never accept an unmatched command or adopt an unknown child.
export async function retryStartupOwnership(check, options) {
  return retryOwnership(async () => {
    try { return await check(); }
    catch (error) {
      if (!['OWNERSHIP_COMMAND_UNKNOWN', 'PROCESS_UID_TRANSITION'].includes(error?.code)) throw error;
      const code = error.code === 'PROCESS_UID_TRANSITION' ? 'START_UID_TRANSITION_PENDING' :
        'START_COMMAND_UNVERIFIED';
      throw Object.assign(Error(`${code}: Newly spawned Metro identity is still transitioning.`), {
        code: 'OWNERSHIP_RACE',
      });
    }
  }, options);
}

async function verifyListener(record, retry = retryOwnership) {
  const { state, listener } = await retry(() => inspectManagedMetro(record, ROOT));
  return state === 'OWNED_METRO' && listener === 'OWNED';
}

export async function request(path, json = false, port = PORT, signal) {
  if (signal !== undefined && !(signal instanceof AbortSignal)) throw Error('ACTIVE_EVENT_INPUT_DENIED');
  const requireRequest = () => { if (signal?.aborted) throw Error('ACTIVE_REFRESH_ABORTED'); };
  requireRequest();
  try {
    const timeout = AbortSignal.timeout(1800);
    const response = await fetch('http://127.0.0.1:' + port + path, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      redirect: 'error',
    });
    requireRequest();
    if (response.status !== 200 || response.redirected) return null;
    const reader = response.body?.getReader();
    if (!reader) return null;
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let body = '';
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      requireRequest();
      if (done) break;
      size += value.length;
      if (size > 65536) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    requireRequest();
    return json ? JSON.parse(body) : body;
  } catch {
    requireRequest();
    return null;
  }
}

export async function metroReady(port = PORT, signal) {
  const body = await request('/status', false, port, signal);
  return typeof body === 'string' && body.trim() === 'packager-status:running';
}

async function tunnelUrl(port, signal) {
  const body = await request('/_expo/open?platform=ios&runtime=expo', true, port, signal);
  return validExpoGoTunnel(body?.url) ? body.url : null;
}

export async function tunnelReady(port = PORT, signal) {
  return (await tunnelUrl(port, signal)) !== null;
}

async function ownedTunnel(record, retry = retryOwnership) {
  const port = record.port ?? PORT;
  if (!(await verifyListener(record, retry)) || !(await metroReady(port))) return null;
  const url = await tunnelUrl(port);
  return await verifyListener(record, retry) ? url : null;
}

// Event mode keeps the same pre/post ownership checks and tunnel policy,
// but never starts another probe after cancellation or generation loss.
async function ownedEventTunnel(record, retry, checkpoint, signal) {
  const port = record.port ?? PORT;
  const guardedRetry = check => retry(check, { checkpoint });
  await checkpoint();
  if (!(await verifyListener(record, guardedRetry))) return null;
  await checkpoint();
  if (!(await metroReady(port, signal))) { await checkpoint(); return null; }
  await checkpoint();
  const url = await tunnelUrl(port, signal);
  await checkpoint();
  const owned = await verifyListener(record, guardedRetry);
  await checkpoint();
  return owned ? url : null;
}

async function portIsFree(port = PORT) {
  if (listeners(port).size) throw Error('PORT_OCCUPIED: Metro port is occupied; inspect the dedicated Codespace.');
  await new Promise((ok, fail) => {
    const server = createServer();
    server.once('error', (error) => {
      fail(error.code === 'EADDRINUSE'
        ? new Error('PORT_OCCUPIED: Metro port is occupied; inspect the dedicated Codespace.')
        : error);
    });
    server.listen(port, '127.0.0.1', () => {
      server.close((error) => error ? fail(error) : ok());
    });
  });
}

// flock serializes new callers, including stale marker cleanup. Keep a PID marker
// at the legacy path while holding it so a pre-upgrade devcontainer postStart
// still waits for this invocation rather than competing to launch Metro.
export async function withStartupLock(state, task, timeoutSeconds = 30, signal) {
  if (signal !== undefined && !(signal instanceof AbortSignal)) throw Error('ACTIVE_EVENT_INPUT_DENIED');
  const requireWaiting = () => {
    if (signal?.aborted) throw Error('ACTIVE_REFRESH_ABORTED');
  };
  requireWaiting();
  mkdirSync(state, { recursive: true, mode: 0o700 });
  const directory = lstatSync(state);
  if (!directory.isDirectory() || directory.uid !== process.getuid() || (directory.mode & 0o077)) {
    throw Error('STATE_UNSAFE: Managed Metro state directory must be private.');
  }
  const fd = openSync(join(state, 'startup.flock'),
    constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW | constants.O_NONBLOCK, 0o600);
  const marker = join(state, 'startup.lock');
  let ownsMarker = false;
  try {
    const lock = fstatSync(fd);
    if (!lock.isFile() || lock.uid !== process.getuid() || (lock.mode & 0o077)) {
      throw Error('LOCK_UNSAFE: Metro startup lock must be a private regular file.');
    }
    const deadline = Date.now() + timeoutSeconds * 1000;
    await new Promise((done, fail) => {
      const child = spawn('/usr/bin/flock', ['--exclusive', '--timeout', String(timeoutSeconds),
        '--conflict-exit-code', '75', '3'], { stdio: ['ignore', 'ignore', 'ignore', fd] });
      let exited = false, spawnFailed = false, cancelRequested = false;
      // This child only acquires the lock on our open file description.
      // Stop may cancel the waiter, never the active task or another PID.
      const cancelWaiter = () => {
        if (cancelRequested) return;
        cancelRequested = true;
        if (!exited && child.exitCode === null && child.signalCode === null) {
          try { child.kill('SIGTERM'); } catch { /* still await close */ }
        }
      };
      child.once('error', () => { spawnFailed = true; });
      child.once('exit', () => { exited = true; });
      child.once('close', (code) => {
        signal?.removeEventListener('abort', cancelWaiter);
        if (signal?.aborted) fail(Error('ACTIVE_REFRESH_ABORTED'));
        else if (spawnFailed) fail(Error('LOCK_UNAVAILABLE: Linux flock is required in the preview Codespace.'));
        else if (code === 0) done();
        else fail(Error(code === 75 ? 'LOCK_TIMEOUT: Another preview lifecycle operation is still running.'
          : 'LOCK_UNAVAILABLE: Could not acquire the Metro startup lock.'));
      });
      signal?.addEventListener('abort', cancelWaiter, { once: true });
      if (signal?.aborted) cancelWaiter();
    });
    do {
      requireWaiting();
      try {
        writeFileSync(marker, String(process.pid), { flag: 'wx', mode: 0o600 });
        ownsMarker = true;
        break;
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        const stat = lstatSync(marker, { throwIfNoEntry: false });
        if (!stat) continue;
        if (!stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o077) || stat.size > 32) {
          throw Error('LOCK_UNSAFE: Legacy Metro startup marker is not a private PID file.');
        }
        const owner = Number(readFileSync(marker, 'utf8'));
        const ownerStat = Number.isSafeInteger(owner) && owner > 1 ? processStat(owner) : null;
        if (Date.now() - stat.mtimeMs > 5000 && (!ownerStat || ['Z', 'X'].includes(ownerStat.state))) {
          const current = lstatSync(marker, { throwIfNoEntry: false });
          if (current?.ino === stat.ino && current.dev === stat.dev) rmSync(marker);
          continue;
        }
      }
      await wait(250);
    } while (Date.now() < deadline);
    requireWaiting();
    if (!ownsMarker) throw Error('LOCK_TIMEOUT: Legacy Codespace Metro startup is still running.');
    // Once admitted, await the task's own safe settlement. An abort
    // never releases the active owner's lock or removes another marker.
    return await task();
  } finally {
    try { if (ownsMarker) rmSync(marker, { force: true }); }
    finally { closeSync(fd); }
  }
}

const withLock = (task) => withStartupLock(STATE, task);

function requireExpoAccount() {
  const bin = join(ROOT, 'node_modules', '.bin', 'expo');
  if (!existsSync(bin)) {
    throw new Error('Expo CLI is missing. Run npm ci --no-audit --no-fund in this Codespace.');
  }
  const [file, args] = streamed ? restrictedRuntimeCommand('whoami') : [bin, ['whoami']];
  const result = spawnSync(file, args, {
    cwd: ROOT, timeout: 20_000, encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...previewProcessEnvironment(), EXPO_NO_TELEMETRY: '1' },
  });
  if (!validWhoami(result)) {
    throw new Error('EXPO_WORKER_AUTH_UNAVAILABLE: The isolated preview worker could not verify the configured Expo owner. Preserve the existing node login; isolated session access needs a separate owner decision.');
  }
}

export async function requireEventExpoAccount(checkpoint, run = runSettledPreviewCommand,
  useRestricted = streamed) {
  const bin = join(ROOT, 'node_modules', '.bin', 'expo');
  if (!useRestricted && !existsSync(bin)) throw Error('Expo CLI is missing.');
  const [file, args] = useRestricted ? restrictedRuntimeCommand('whoami') : [bin, ['whoami']];
  const stdout = await run(file, args, {
    cwd: ROOT, timeout: 20_000, maxBuffer: 64 * 1024,
    env: { ...previewProcessEnvironment(), EXPO_NO_TELEMETRY: '1' }, checkpoint,
  });
  if (!validWhoami({ status: 0, stdout: stdout.toString('utf8') })) {
    throw Error(useRestricted
      ? 'EXPO_WORKER_AUTH_UNAVAILABLE: The isolated preview worker could not verify the configured Expo owner. Preserve the existing node login; isolated session access needs a separate owner decision.'
      : 'Expo CLI must be signed in as the configured owner.');
  }
}

// Acquire a Linux pidfd for each member and verify its start ticks and
// group/session before sending any signal. A recycled numeric PID cannot receive
// a signal through the old process handle.
const PIDFD_SIGNAL = `import json, os, signal, sys

group, name = int(sys.argv[1]), sys.argv[2]
handles = []
try:
    for pid, ticks in json.load(sys.stdin):
        try:
            fd = os.pidfd_open(pid)
        except ProcessLookupError:
            continue
        path = f"/proc/{pid}"
        try:
            with open(path + "/stat") as stat:
                fields = stat.read().rsplit(")", 1)[1].split()
            if (fields[19] != ticks or int(fields[2]) != group or
                int(fields[3]) != group or os.stat(path).st_uid != os.getuid()):
                sys.exit(3)
        except FileNotFoundError:
            os.close(fd)
            continue
        handles.append(fd)
    for fd in handles:
        try:
            signal.pidfd_send_signal(fd, getattr(signal, name))
        except ProcessLookupError:
            pass
finally:
    for fd in handles:
        os.close(fd)
`;

export function signalMetroGroup(pid, group, name) {
  const file = streamed ? RESTRICTED_LAUNCHER : '/usr/bin/python3';
  const args = streamed ? ['signal', String(pid), name]
    : ['-I', '-c', PIDFD_SIGNAL, String(pid), name];
  const result = spawnSync(file, args, {
    input: JSON.stringify([...group]), stdio: ['pipe', 'ignore', 'ignore'], timeout: 5000,
  });
  if (result.status === 3) throw Error('SIGNAL_IDENTITY_CHANGED: Managed process identity changed before signaling.');
  if (result.status !== 0 || result.error) {
    throw Error('SIGNAL_FAILED: Could not safely signal managed Metro. Check Linux pidfd support and the private preview state.');
  }
}

// Event TERM uses the identical pidfd program and verified identity list.
// A private, unlinked file supplies stdin without a pipe/early-exit race.
// Once admitted, settle the helper even if Stop arrives; the caller then
// finishes bounded read-only group/port inspection before its final fence.
export async function signalEventMetroGroup(pid, group, name, checkpoint, useRestricted = streamed) {
  if (name !== 'SIGTERM' || typeof checkpoint !== 'function') throw Error('ACTIVE_EVENT_INPUT_DENIED');
  await checkpoint();
  const dir = mkdtempSync(join(tmpdir(), 'tk-metro-pidfd-'));
  let fd;
  try {
    const input = join(dir, 'targets.json');
    writeFileSync(input, JSON.stringify([...group]), { flag: 'wx', mode: 0o600 });
    fd = openSync(input, constants.O_RDONLY | constants.O_NOFOLLOW);
    rmSync(input);
    let admitted = false;
    const file = useRestricted ? RESTRICTED_LAUNCHER : '/usr/bin/python3';
    const args = useRestricted ? ['signal', String(pid), name]
      : ['-I', '-c', PIDFD_SIGNAL, String(pid), name];
    await runSettledPreviewCommand(file, args, {
      stdinFd: fd, capture: false, timeout: 5000,
      checkpoint: async () => {
        if (!admitted) { await checkpoint(); admitted = true; }
      },
    });
  } finally {
    try { if (fd !== undefined) closeSync(fd); }
    finally { rmSync(dir, { recursive: true, force: true }); }
  }
}

async function verifiedRemaining(record, original, readGroup, verify) {
  const remaining = readGroup(record.pid);
  // If the leader exited, only the exact survivors of the verified TERM group
  // can be escalated. Never follow a new PID or an unverified group member.
  if (!remaining.has(record.pid)) {
    for (const [pid, ticks] of remaining) {
      if (original.get(pid) !== ticks) throw Error('GROUP_UNKNOWN: Unverified process remains in the managed Metro group.');
    }
    return remaining;
  }
  if (remaining.get(record.pid) !== record.startTicks) throw Error('PID_REUSED: Managed Metro PID changed during shutdown.');
  return (await verify(record)).group;
}

export async function stopOwnedMetro(record, {
  verify, readGroup, readListener, send, ensureFree, forceAfterTimeout = false,
  readLeader = processStat,
  pause = wait, now = Date.now, log = console.log, checkpoint, readSessionMembers, settleCustody,
}) {
  if (checkpoint && forceAfterTimeout) throw Error('ACTIVE_EVENT_INPUT_DENIED');
  if (checkpoint) await checkpoint();
  const initial = await verify(record);
  if (checkpoint) await checkpoint();
  if (initial.state === 'OWNED_METRO') {
    log('METRO_SIGTERM: Stopping verified managed Metro.');
    await send(record.pid, initial.group, 'SIGTERM');
    // TERM is an admitted mutation. Do not race it against cancellation
    // or release the lifecycle lock before bounded settlement inspection.
    // Event mode never escalates to KILL.
    const waitForGroup = async (timeout) => {
      const deadline = now() + timeout;
      while (now() < deadline) {
        const members = readGroup(record.pid);
        const leader = readLeader(record.pid);
        // A terminated child can briefly remain a zombie until its parent
        // reaps it. Yield within the same shutdown budget before reinspection;
        // never treat a reused PID or a foreign process as that original child.
        const reaping = leader?.startTicks === record.startTicks && leader.state === 'Z';
        if (!members.size && !reaping) break;
        await pause(250);
      }
    };
    await waitForGroup(TERM_TIMEOUT_MS);
    const remaining = await verifiedRemaining(record, initial.group, readGroup, verify);
    if (remaining.size) {
      if (!forceAfterTimeout) throw Error('STOP_TIMEOUT: Managed Metro did not exit after SIGTERM. Use manual Live Expo Go Preview to recover.');
      const port = record.port ?? PORT;
      if (await retryOwnership(() => readListener(port, remaining, record.pid)) === 'FOREIGN') {
        throw Error('FOREIGN_LISTENER: Refusing to escalate while an unverified listener occupies the managed port.');
      }
      log('METRO_SIGKILL: SIGTERM timed out; reverified surviving managed Metro processes.');
      await send(record.pid, remaining, 'SIGKILL');
      await waitForGroup(KILL_TIMEOUT_MS);
    }
    if (readGroup(record.pid).size) {
      throw Error('STOP_TIMEOUT: Managed Metro group remains after shutdown. Inspect the private preview state.');
    }
  }
  if (settleCustody) await settleCustody();
  // Recheck the port and original session after the custody wait, not
  // only before it. Never signal a discovered extra session/group member.
  await ensureFree(record.port ?? PORT);
  if (readSessionMembers && readSessionMembers(record.pid)) throw Error('ACTIVE_COMMAND_UNSETTLED');
  if (checkpoint) await checkpoint();
}

// Once TERM was admitted, wait for the positive persistent-supervisor
// receipt without racing it against Stop. Timeout is uncertainty; never
// signal the supervisor or adopted/escaped descendants to force success.
async function waitMetroCustodySettlement(record) {
  const deadline = Date.now() + TERM_TIMEOUT_MS;
  do {
    try { return requireSettledMetroCustody(record, PID_FILE, true); }
    catch (error) {
      if (error?.code !== 'OWNERSHIP_RACE') throw error;
      await wait(250);
    }
  } while (Date.now() < deadline);
  throw Error('ACTIVE_METRO_CUSTODY_UNSETTLED');
}

export async function stopManaged(record, manual = false, checkpoint) {
  if (checkpoint && manual) throw Error('ACTIVE_EVENT_INPUT_DENIED');
  if (checkpoint) await checkpoint();
  if (!record) return;
  if (checkpoint) requireSupervisedMetroIdentity(record);
  const snapshot = readManagedRecordSnapshot(PID_FILE);
  if (!snapshot || JSON.stringify(snapshot.record) !== JSON.stringify(record)) {
    throw Error('RECORD_CHANGED: Managed Metro record changed before shutdown.');
  }
  await stopOwnedMetro(record, {
    verify: (candidate) => retryOwnership(() => inspectManagedMetro(candidate, ROOT)),
    readGroup: metroGroup,
    readListener: groupListener,
    send: (pid, group, signal) => {
      if (checkpoint) return signalEventMetroGroup(pid, group, signal, async () => {
        await checkpoint();
        requireUnchangedRecord(PID_FILE, snapshot);
        requireRunningMetroCustody(record, PID_FILE);
      });
      requireUnchangedRecord(PID_FILE, snapshot);
      // Manual escalation is only for the original legacy path; a
      // supervised runtime never expands or forcibly escalates custody.
      if (record.custodyId && signal !== 'SIGTERM') throw Error('ACTIVE_METRO_CUSTODY_UNSETTLED');
      requireRunningMetroCustody(record, PID_FILE);
      signalMetroGroup(pid, group, signal);
    },
    ensureFree: portIsFree,
    forceAfterTimeout: streamed && manual && !record.custodyId, checkpoint,
    readSessionMembers: checkpoint || record.custodyId ? commandSessionHasLiveMember : undefined,
    settleCustody: record.custodyId ? () => waitMetroCustodySettlement(record) : undefined,
  });
  if (checkpoint) await checkpoint();
  requireUnchangedRecord(PID_FILE, snapshot);
  const journal = requireSettledMetroCustody(record, PID_FILE, true);
  rmSync(PID_FILE);
  if (journal) { syncStateDirectory(STATE); clearMetroCustody(PID_FILE, journal); }
}

export function candidatePorts(manual, preferredPort = PORT) {
  if (!Number.isSafeInteger(preferredPort) || preferredPort < 8081 || preferredPort > 8085) {
    throw Error('Unapproved managed preview port.');
  }
  return manual ? [8081, 8082, 8083, 8084, 8085] : [preferredPort];
}

export function startupFailureCategory(log) {
  if (/EADDRINUSE|port (?:is )?in use/i.test(log)) return 'PORT_CONFLICT';
  if (/not logged in|authentication failed|unauthorized/i.test(log)) return 'EXPO_AUTH';
  if (/ENOTFOUND|ETIMEDOUT|ECONNREFUSED|network error/i.test(log)) return 'NETWORK';
  if (/Cannot find module|MODULE_NOT_FOUND/i.test(log)) return 'DEPENDENCY';
  return 'UNKNOWN';
}

function startupFailure() {
  // Emit only a fixed code, never raw logs, credentials or signed tunnel URLs.
  try {
    const stat = lstatSync(LOG_FILE);
    if (!stat.isFile() || stat.size > 2097152 || stat.uid !== process.getuid() || (stat.mode & 0o077) !== 0) return 'UNKNOWN';
    const fd = openSync(LOG_FILE, constants.O_RDONLY | constants.O_NOFOLLOW);
    try { return startupFailureCategory(readFileSync(fd, 'utf8').slice(-65536)); }
    finally { closeSync(fd); }
  } catch { return 'UNKNOWN'; }
}

async function selectPort(manual, preferredPort) {
  for (const port of candidatePorts(manual, preferredPort)) {
    try { await portIsFree(port); return port; }
    catch (error) { if (!manual || !error.message.includes('port is occupied')) throw error; }
  }
  throw Error('No free managed preview port in the approved range.');
}

// Persistent subreaper. The journal FD is opened and fsynced before spawn;
// the child receives no journal/environment-channel FD. When streamed, launch
// executes exclusively through the root-installed restricted launcher.
// No lifecycle API, privilege change, automatic restart or signal handler.
const PERSISTENT_METRO_SUPERVISOR = String.raw`
import ctypes, json, os, subprocess, sys

if len(sys.argv) < 3:
    sys.exit(1)
libc = ctypes.CDLL(None, use_errno=True)
value = ctypes.c_int()
if (libc.prctl(36, 1, 0, 0, 0) != 0 or
    libc.prctl(37, ctypes.byref(value), 0, 0, 0) != 0 or value.value != 1):
    sys.exit(1)
os.close(os.pidfd_open(os.getpid()))
os.set_inheritable(3, False)
os.set_inheritable(4, False)
with os.fdopen(4, "rb") as channel:
    raw = channel.read(1048577)
if len(raw) > 1048576:
    sys.exit(1)
env = json.loads(raw)
del raw
if not isinstance(env, dict) or any(not isinstance(k, str) or not isinstance(v, str) for k, v in env.items()):
    sys.exit(1)

def ticks(pid):
    with open("/proc/%d/stat" % pid, encoding="ascii") as stat:
        return stat.read().rsplit(")", 1)[1].split()[19]

def receipt(data):
    payload = (json.dumps(data, separators=(",", ":")) + "\n").encode("ascii")
    if os.write(3, payload) != len(payload):
        raise OSError("receipt")
    os.fsync(3)

identity = {"id": sys.argv[1], "supervisorPid": os.getpid(), "supervisorTicks": ticks(os.getpid())}
child = subprocess.Popen(sys.argv[2:],
                         env=env, close_fds=True, start_new_session=True)
del env
identity.update(pid=child.pid, startTicks=ticks(child.pid))
receipt(dict(identity, kind="launch"))
adopted = False
status = None
while True:
    try:
        pid, raw_status = os.waitpid(-1, 0)
    except ChildProcessError:
        break
    if pid == child.pid:
        status = os.waitstatus_to_exitcode(raw_status)
        child.returncode = status
    else:
        adopted = True
if status is None:
    sys.exit(1)
receipt(dict(identity, kind="settled", status=status, adopted=adopted))
os.close(3)
`;

export function persistentMetroLaunchCommand(port, useRestricted = streamed, project = resolveExpoProject()) {
  if (!Number.isInteger(port) || port < 8081 || port > 8085) throw Error('PREVIEW_WORKER_OPERATION_DENIED');
  const [file, args] = useRestricted ? restrictedRuntimeCommand('metro', project, port)
    : ['npm', ['run', 'mobile', '--', '--port', String(port)]];
  return [file, ...args];
}

export function launchPersistentMetro(port, logFd, {
  cwd = ROOT, stateDir = STATE, envSource = metroChildEnvironment(),
  command = persistentMetroLaunchCommand(port),
} = {}) {
  if (!Array.isArray(command) || command.length < 2 || command.some(part => typeof part !== 'string' || !part)) {
    throw Error('PREVIEW_WORKER_OPERATION_DENIED');
  }
  const header = { version: 1, id: randomUUID(), bootId: currentBootId(),
    initTicks: processStat(1)?.startTicks, port };
  if (!/^[0-9]+$/.test(header.initTicks ?? '')) throw Error('ACTIVE_METRO_CUSTODY_LOST');
  const env = Buffer.from(JSON.stringify(Object.fromEntries(Object.entries(envSource)
    .filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]))));
  if (env.length > 1048576) throw Error('ACTIVE_METRO_CUSTODY_INVALID');
  const fd = openSync(join(stateDir, METRO_CUSTODY_FILE),
    constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_APPEND | constants.O_NOFOLLOW, 0o600);
  try {
    writeFileSync(fd, JSON.stringify(header) + '\n');
    fsyncSync(fd);
    syncStateDirectory(stateDir);
    const child = spawn('/usr/bin/python3', ['-I', '-S', '-c', PERSISTENT_METRO_SUPERVISOR,
      header.id, ...command], {
      cwd, detached: true, shell: false,
      env: { PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' },
      stdio: ['ignore', logFd, logFd, fd, 'pipe'],
    });
    // A lost parent or partial launch is fenced by the durable reservation.
    child.on('error', () => {});
    child.stdio[4].on('error', () => {});
    child.stdio[4].end(env);
    child.unref();
    return { child, header };
  } finally { closeSync(fd); }
}

async function awaitPersistentLaunch(supervisor, checkpoint) {
  const deadline = Date.now() + 5000;
  do {
    await checkpoint();
    const journal = await retryOwnership(() => readMetroCustodySnapshot(PID_FILE), { checkpoint });
    if (!journal || journal.header.id !== supervisor.header.id ||
        journal.header.bootId !== supervisor.header.bootId || journal.header.port !== supervisor.header.port) {
      throw Error('ACTIVE_METRO_CUSTODY_CHANGED');
    }
    if (journal.launch) {
      if (journal.launch.supervisorPid !== supervisor.child.pid || journal.settled) {
        throw Error('ACTIVE_METRO_CUSTODY_LOST');
      }
      return journal.launch;
    }
    if (!supervisor.child.pid || supervisor.child.exitCode !== null || supervisor.child.signalCode !== null) {
      throw Error('ACTIVE_METRO_CUSTODY_LOST');
    }
    await wait(100);
  } while (Date.now() < deadline);
  throw Error('ACTIVE_METRO_CUSTODY_LOST');
}

export async function startAttempt(fingerprint, manual, preferredPort, checkpoint, signal,
  supervised = Boolean(checkpoint)) {
  if (typeof supervised !== 'boolean' ||
      (checkpoint !== undefined && (typeof checkpoint !== 'function' || manual || !supervised)) ||
      (signal !== undefined && (!(signal instanceof AbortSignal) || !checkpoint))) {
    throw Error('ACTIVE_EVENT_INPUT_DENIED');
  }
  if (checkpoint) await checkpoint();
  if (readMetroCustodySnapshot(PID_FILE)) throw Error('ACTIVE_METRO_CUSTODY_PENDING');
  if (supervised && readManagedRecordSnapshot(PID_FILE)) throw Error('ACTIVE_METRO_CUSTODY_PENDING');
  const port = await selectPort(manual, preferredPort);
  if (streamed) requireWorkerQuiescent();
  if (checkpoint) await checkpoint();
  if (readMetroCustodySnapshot(PID_FILE)) throw Error('ACTIVE_METRO_CUSTODY_PENDING');
  if (supervised && readManagedRecordSnapshot(PID_FILE)) throw Error('ACTIVE_METRO_CUSTODY_PENDING');
  const logFd = openSync(LOG_FILE, constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | constants.O_NOFOLLOW, 0o600);
  let child, supervisor;
  try {
    if (supervised) { supervisor = launchPersistentMetro(port, logFd); child = supervisor.child; }
    else {
      const [file, args] = streamed ? restrictedRuntimeCommand('metro', resolveExpoProject(), port)
        : ['npm', ['run', 'mobile', '--', '--port', String(port)]];
      child = spawn(file, args, {
      cwd: ROOT, detached: true, stdio: ['ignore', logFd, logFd],
      env: metroChildEnvironment(),
      });
    }
  } finally {
    closeSync(logFd);
  }
  let exited = false;
  child.once('exit', () => { exited = true; });
  child.once('error', () => { exited = true; });
  if (!child.pid) throw Error('START_FAILED: Unable to launch Metro; inspect the private Codespace log.');
  const launch = supervisor ? await awaitPersistentLaunch(supervisor, checkpoint ?? (async () => {})) : null;
  const metroPid = launch?.pid ?? child.pid;
  const started = processStat(metroPid);
  if (launch && (!started || started.startTicks !== launch.startTicks)) throw Error('ACTIVE_METRO_CUSTODY_LOST');
  let verified = false;
  const idDeadline = Date.now() + 5000;
  while (started && Date.now() < idDeadline && !exited) {
    verified = await retryStartupOwnership(() => checkStartupIdentity(metroPid, started.startTicks, processIdentity(metroPid)), { checkpoint });
    if (verified) break;
    await wait(100);
  }
  if (!verified || exited) {
    if (supervisor) throw Error('ACTIVE_METRO_CUSTODY_LOST');
    if ((exited || !started || started.state === 'Z') && metroGroup(metroPid).size === 0) {
      await portIsFree(port);
      if (checkpoint && commandSessionHasLiveMember(metroPid)) throw Error('ACTIVE_COMMAND_UNSETTLED');
      if (checkpoint) await checkpoint();
      return { reason: 'START_EXITED', category: startupFailure() };
    }
    throw Error('START_IDENTITY_UNKNOWN: Could not verify the launched command. Inspect the dedicated Codespace.');
  }
  const record = {
    pid: metroPid, startTicks: started.startTicks, bootId: currentBootId(), runtimeFingerprint: fingerprint, port,
    ...(supervisor ? { custodyId: supervisor.header.id } : {}),
  };
  const pending = join(STATE, 'metro-' + randomUUID() + '.tmp');
  try {
    await retryOwnership(() => {
      requireStartupIdentity(metroPid, started.startTicks);
      if (supervisor) requireRunningMetroCustody(record, PID_FILE);
      writeFileSync(pending, JSON.stringify(record), { flag: 'wx', mode: 0o600, flush: Boolean(supervisor) });
      renameSync(pending, PID_FILE);
      if (supervisor) syncStateDirectory(STATE);
    }, { checkpoint });
  } finally { rmSync(pending, { force: true }); }
  child.unref();
  const deadline = Date.now() + (manual ? MANUAL_START_TIMEOUT_MS : START_TIMEOUT_MS);
  let reason = 'START_TIMEOUT';
  while (Date.now() < deadline) {
    if (checkpoint) await checkpoint();
    if (exited || (supervisor && !processStat(metroPid))) {
      reason = 'START_EXITED';
      break;
    }
    if (checkpoint ? await ownedEventTunnel(record, retryStartupOwnership, checkpoint, signal)
      : await ownedTunnel(record, retryStartupOwnership)) {
      if (checkpoint) await checkpoint();
      console.log(`TK Money Expo Go tunnel ready; managed Metro serves port ${port}.`);
      return null;
    }
    await wait(750);
  }
  if (checkpoint) await checkpoint();
  const category = startupFailure();
  console.log(`${reason} (${category}): Checking ownership before startup cleanup.`);
  if (checkpoint) await stopManaged(record, manual, checkpoint);
  else await stopManaged(record, manual);
  return { reason, category };
}

export async function retryStartup(start, manual, pause = wait, log = console.log, checkpoint) {
  if (checkpoint) await checkpoint();
  const first = await start();
  if (checkpoint) await checkpoint();
  if (!first) return;
  if (manual && ['NETWORK', 'UNKNOWN'].includes(first.category)) {
    log(`METRO_START_RETRY: Retrying after clean shutdown (${first.reason}, ${first.category}).`);
    await pause(1000);
    if (checkpoint) await checkpoint();
    const second = await start();
    if (checkpoint) await checkpoint();
    if (!second) return;
    throw Error(`${second.reason} (${second.category}): Metro failed on its second attempt. Inspect the private Codespace log.`);
  }
  throw Error(`${first.reason} (${first.category}): Metro did not become ready. Inspect the private Codespace log.`);
}

async function startManaged(fingerprint, manual = false, preferredPort = PORT, checkpoint, signal,
  supervised = Boolean(checkpoint)) {
  if (checkpoint) await retryStartup(() => startAttempt(fingerprint, manual, preferredPort, checkpoint, signal, supervised),
    manual, wait, console.log, checkpoint);
  else if (supervised) await retryStartup(() => startAttempt(fingerprint, manual, preferredPort, undefined, undefined, true), manual);
  else await retryStartup(() => startAttempt(fingerprint, manual, preferredPort), manual);
}

export async function syncSelected(before, target, manual = false, activeOnly = false, checkpoint, signal,
  supervised = Boolean(checkpoint)) {
  // Event-controller checkpoints are only valid for an already-active,
  // non-manual preview. Never alter manual startup/recovery semantics.
  if (typeof supervised !== 'boolean' ||
      (checkpoint !== undefined && (typeof checkpoint !== 'function' || manual || !activeOnly || !supervised)) ||
      (signal !== undefined && (!(signal instanceof AbortSignal) || !checkpoint))) {
    throw Error('ACTIVE_EVENT_INPUT_DENIED');
  }
  if (checkpoint) await checkpoint();
  const git = (operation, ...args) => checkpoint
    ? eventGitOutput(ROOT, operation, checkpoint, ...args) : gitOutput(ROOT, operation, ...args);
  const fingerprintFor = revision => checkpoint
    ? eventRuntimeFingerprint(revision, checkpoint) : runtimeFingerprint(revision);
  const depsFor = revision => checkpoint
    ? eventDependenciesMatch(revision, checkpoint) : dependenciesMatch(revision);
  if (activeOnly) {
    if (!lstatSync(join(STATE, ACTIVE_REFRESH_PENDING_FILE), { throwIfNoEntry: false })) {
      throw Error('ACTIVE_REFRESH_CHECKPOINT_REQUIRED');
    }
  } else requireNoInterruptedRefresh();
  // An event may replace only an already supervised Metro. Never let
  // an event enter Git work or stop a legacy process as a migration.
  if (checkpoint) requireSupervisedMetroIdentity(readManagedRecordSnapshot(PID_FILE)?.record);
  if (!/^[0-9a-f]{40}$/.test(target) || (await git('FETCH_HEAD', 'rev-parse', 'FETCH_HEAD^{commit}')).trim() !== target) {
    throw Error('Prepared bundle commit no longer matches the selected revision.');
  }
  if (checkpoint) await requireEventGitLfs(ROOT, checkpoint);
  else requireGitLfs(ROOT);
  requireSyncSnapshot(before, (await git('HEAD', 'rev-parse', 'HEAD')).trim(),
    await git('WORKTREE', 'status', '--porcelain=v1', '--untracked-files=normal'));
  const current = checkpoint ? await checkedManagedRecord(manual, undefined, undefined, checkpoint)
    : await checkedManagedRecord(manual);
  if (activeOnly && !current) throw Error('ACTIVE_METRO_REQUIRED: Manually activate a live preview first.');
  if (!current && !manual) await portIsFree();
  const fingerprint = await fingerprintFor(target);
  const dependenciesReady = await depsFor(target);

  // Stop an incompatible owned process before changing the files it is using.
  // Hold the startup lock through source switch, install and managed restart.
  let managed = current;
  const recoveryPort = current?.port ?? PORT;
  if (checkpoint) await checkpoint();
  if (current && (manual || !compatibleRuntime(current, fingerprint, dependenciesReady))) {
    console.log(manual ? 'MANUAL_REFRESH: Replacing the managed preview for the selected PR commit.'
      : 'RUNTIME_CHANGED: Replacing an incompatible managed Metro.');
    if (checkpoint) await stopManaged(current, manual, checkpoint);
    else await stopManaged(current, manual);
    managed = null;
  } else if (current && supervised && !current.custodyId) {
    console.log('SUPERVISED_BOOTSTRAP: Replacing legacy unsupervised Metro.');
    await stopManaged(current, manual);
    managed = null;
  }
  if (checkpoint) await checkpoint();
  const eventTunnel = record => ownedEventTunnel(record, retryOwnership, checkpoint, signal);
  const previousTunnel = managed
    ? (checkpoint ? await eventTunnel(managed) : await ownedTunnel(managed)) : null;
  if (checkpoint) await checkpoint();
  requireSyncSnapshot(before, (await git('HEAD', 'rev-parse', 'HEAD')).trim(),
    await git('WORKTREE', 'status', '--porcelain=v1', '--untracked-files=normal'));
  const branch = (await git('BRANCH', 'branch', '--show-current')).trim();
  if (checkpoint) await checkpoint();
  if (before !== target || (streamed && branch)) {
    if (checkpoint) await switchEventPreviewCheckout(ROOT, target, streamed || !branch, checkpoint);
    else switchPreviewCheckout(ROOT, target, streamed || !branch);
  }
  if (checkpoint) await checkpoint();
  if (!dependenciesReady) {
    if (checkpoint) await installEventDependencies(DEPENDENCY_MARKER, await eventDependencyStamp(target, checkpoint), ROOT, checkpoint);
    else installLockedDependencies(DEPENDENCY_MARKER, dependencyStamp(target));
  }
  if (checkpoint) await checkpoint();
  requireSyncSnapshot(target, (await git('HEAD', 'rev-parse', 'HEAD')).trim(),
    await git('WORKTREE', 'status', '--porcelain=v1', '--untracked-files=normal'));
  if (await fingerprintFor(target) !== fingerprint || !await depsFor(target)) {
    throw Error('Preview runtime inputs changed during synchronization.');
  }
  if (previousTunnel) {
    const currentRecord = checkpoint ? await checkedManagedRecord(false, undefined, undefined, checkpoint)
      : await checkedManagedRecord();
    if (!currentRecord || currentRecord.pid !== managed.pid ||
        currentRecord.startTicks !== managed.startTicks || currentRecord.custodyId !== managed.custodyId ||
        (checkpoint ? await eventTunnel(currentRecord) : await ownedTunnel(currentRecord)) !== previousTunnel) {
      throw Error('Source synchronized, but the existing Metro/tunnel session could not be confirmed.');
    }
    if (checkpoint) await checkpoint();
    console.log('Exact preview checkout synchronized; compatible Metro PID and tunnel reused.');
    return;
  }
  if (checkpoint) await checkpoint();
  if (checkpoint) await requireEventExpoAccount(checkpoint);
  else requireExpoAccount();
  if (checkpoint) await checkpoint();
  if (managed) {
    console.log('METRO_UNHEALTHY: Recovering the managed Metro and tunnel.');
    if (checkpoint) await stopManaged(managed, manual, checkpoint);
    else await stopManaged(managed, manual);
  }
  if (checkpoint) await checkpoint();
  if (checkpoint) await startManaged(fingerprint, manual, recoveryPort, checkpoint, signal, true);
  else if (supervised) await startManaged(fingerprint, manual, recoveryPort, undefined, undefined, true);
  else await startManaged(fingerprint, manual, recoveryPort);
  if (checkpoint) await checkpoint();
  requireSyncSnapshot(target, (await git('HEAD', 'rev-parse', 'HEAD')).trim(),
    await git('WORKTREE', 'status', '--porcelain=v1', '--untracked-files=normal'));
}

async function main() {
  if (streamed) for (const key of PREVIEW_CREDENTIAL_KEYS) delete process.env[key];
  if (process.platform !== 'linux' || !existsSync('/proc')) {
    throw new Error('This managed starter supports Linux Codespaces only.');
  }
  requireRuntimeBoundary();
  const flags = process.argv.slice(2);
  if ((flags.length === 3 || flags.length === 4) && flags[0] === '--sync-selected') {
    const [, before, target, mode] = flags;
    if (mode !== undefined && mode !== '' && mode !== '--manual' && mode !== '--manual-supervised') {
      throw Error('Invalid sync mode.');
    }
    const manual = mode === '--manual' || mode === '--manual-supervised';
    await withLock(() => syncSelected(before, target, manual, false, undefined, undefined, mode === '--manual-supervised'));
    return;
  }
  if (flags.length > 1 || flags.some((x) => !['--start', '--stop', '--status', '--restart', '--check-account', '--preflight'].includes(x))) {
    throw new Error('Usage: node scripts/codespaces/start-codespace-expo.mjs [--start|--status|--restart|--stop|--check-account|--preflight]');
  }
  await withLock(async () => {
    if (!flags.some(flag => ['--stop', '--check-account', '--preflight'].includes(flag))) {
      requireNoInterruptedRefresh();
      requireCompleteDependencies();
    }
    const current = await checkedManagedRecord(flags.includes('--restart') || flags.includes('--stop'));
    const listening = current && await verifyListener(current);
    if (flags.includes('--preflight')) {
      if (!current) await portIsFree();
      console.log(current ? 'Verified managed Metro ownership.' : 'No managed Metro occupies the preview port.');
      return;
    }
    if (flags.includes('--check-account')) {
      requireExpoAccount();
      console.log('Expo account verified for the configured TK Money owner.');
      return;
    }
    const revision = gitOutput(ROOT, 'HEAD', 'rev-parse', 'HEAD').trim();
    const fingerprint = runtimeFingerprint(revision);
    const compatible = compatibleRuntime(current, fingerprint, !streamed || dependenciesMatch(revision));
    if (flags.includes('--status')) {
      if (!compatible || !listening || !(await metroReady(current.port ?? PORT)) || !(await tunnelReady(current.port ?? PORT)) || !(await verifyListener(current))) {
        throw new Error('No healthy project-owned Metro and tunnel are running.');
      }
      console.log(`TK Money Expo Go tunnel healthy on port ${current.port ?? PORT}.`);
      return;
    }
    if (flags.includes('--stop')) {
      if (!current) await portIsFree();
      await stopManaged(current);
      console.log('Project-owned Expo server stopped (or was not running).');
      return;
    }
    requireExpoAccount();
    const recoveryPort = current?.port ?? PORT;
    if (flags.includes('--restart')) await stopManaged(current);
    else {
      const action = previewAction(current, compatible && listening && await metroReady(current.port ?? PORT), listening && await tunnelReady(current.port ?? PORT) && await verifyListener(current));
      if (action === 'reuse') {
        console.log('Expo tunnel already healthy; no duplicate Metro started.');
        return;
      }
      if (action === 'recover') {
        if (process.env.CODESPACES === 'true') {
          throw Error('MANUAL_RECOVERY_REQUIRED: Use the trusted Live Expo Go Preview action for Codespace recovery.');
        }
        await stopManaged(current);
      }
    }
    await startManaged(fingerprint, false, recoveryPort);
  });
}

if (!packed && (streamed || (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)))) {
  main().catch((error) => {
    console.error('TK Money preview: ' + error.message);
    process.exitCode = 1;
  });
}
