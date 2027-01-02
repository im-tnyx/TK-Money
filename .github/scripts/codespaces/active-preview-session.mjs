// This program is packed from the reviewed infrastructure revision, never
// loaded from the selected PR. It has no Codespaces lifecycle API or SSH.
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { constants, closeSync, fstatSync, lstatSync, mkdtempSync,
  openSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { setTimeout as wait, setImmediate as yieldIO } from 'node:timers/promises';
import { TextDecoder } from 'node:util';
import { currentBootId, kernelBootChanged, listeners, processStat, readManagedRecordSnapshot,
  readMetroCustodySnapshot, requirePreviewListener, requireSettledMetroCustody,
  requireSupervisedMetroIdentity, requireSupervisedPreviewListenerNow,
  runSettledPreviewCommand } from './preflight-pr-codespaces-preview.mjs';
import { ACTIVE_REFRESH_PENDING_FILE, requireGitLfs, requireNoInterruptedRefresh,
  requireCompleteDependencies, requireRuntimeBoundary, syncSelected, syncStateDirectory,
  withStartupLock, requireEventGitLfs } from '../../../scripts/codespaces/start-codespace-expo.mjs';
import { selectOwnerPreview } from './authorize-codespaces-preview.mjs';
import { verifyServedSource } from './verify-codespace-served-source.mjs';
import { checkLiveSourceTree, checkLiveSourceTreeAsync } from './verify-preview-source-tree.mjs';
import { verifyAdmission } from './event-relay/protocol.mjs';

const ROOT = '/var/lib/tk-money-preview/checkout';
// The trusted runner replaces this single literal with the admitted Actions name
// before streaming the closed program. The unbundled module cannot run control.
const REPO = 'im-tnyx/TK-Money';
const PUBLIC_REMOTE = 'https://github.com/' + REPO;
const STATE = join(homedir(), '.cache', 'tk-money-expo-preview');
const RECORD = join(STATE, 'active-preview.json');
const PENDING = join(STATE, ACTIVE_REFRESH_PENDING_FILE);
const SHA = /^[0-9a-f]{40}$/;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const POSITIVE = /^[1-9][0-9]*$/;
const TICKS = /^[0-9]+$/;
const OWNER = 'im-tnyx';
const OWNER_ID = 271889561;
const REPO_ID = 1475367706;
const EDITING = 'automatic-orbit-jjxwq55wqr5gcj7gj';
const MAX_READ_FAILURES = 4;
export const INTERRUPTED_REFRESH_RECOVERED =
  'ACTIVE_INTERRUPTED_REFRESH_RECOVERED: verified clean detached checkout after boot change.';
class MetadataReadError extends Error {
  constructor(code, retryMs = 0) {
    super(code);
    this.retryMs = retryMs;
  }
}
const CREDENTIAL_KEYS = ['GITHUB_TOKEN', 'GH_TOKEN', 'GH_ENTERPRISE_TOKEN',
  'GITHUB_ENTERPRISE_TOKEN', 'PR_READ_TOKEN', 'CODESPACES_TOKEN', 'EXPO_TOKEN'];
const MAX_RATE_WAIT_MS = 60 * 60_000;

export function activeDiagnostic(error) {
  const message = error?.message;
  return typeof message === 'string' && /^ACTIVE_[A-Z_]{1,70}$/.test(message)
    ? message : 'ACTIVE_INTERNAL_FAILED';
}

// Accept only the provider's existing Codespaces user-token format.
// A format check does not prove its effective permissions.
function requireLocalMetadataToken(token) {
  if (typeof token !== 'string' || !/^ghu_[A-Za-z0-9]{20,252}$/.test(token)) {
    deny('ACTIVE_LOCAL_AUTH_REQUIRED');
  }
  return token;
}

// Dedicated repository-scoped read-only metadata credential interface.
// Preferred: fine-grained PAT restricted solely to im-tnyx/TK-Money with
// Contents (Read-only) and Pull Requests (Read-only). Alternative: short-lived
// GitHub App installation token (ghs_, 1h TTL) with the same minimal scope.
// Token prefixes check syntax only, not authorization or repo scope.
// Expiry (401) / denial (403) fails closed, revokes the session and exits
// without renewal or polling; rotation requires updating the environment secret
// and re-running manual workflow_dispatch codespaces_live. Never accepts
// ghu_/gho_/ghp_/CODESPACES_TOKEN/EXPO_TOKEN or Attribution App 5032971.
export function requireScopedMetadataToken(token) {
  if (typeof token !== 'string' ||
      (!/^ghs_[A-Za-z0-9]{20,252}$/.test(token) && !/^github_pat_[A-Za-z0-9_]{22,255}$/.test(token))) {
    deny('ACTIVE_LOCAL_AUTH_REQUIRED');
  }
  return token;
}

export function takeLocalMetadataToken(env = process.env) {
  const token = env.GITHUB_TOKEN;
  for (const key of CREDENTIAL_KEYS) delete env[key];
  return token;
}
class SourceMoved extends Error {}
class PublicFetchError extends Error {
  constructor() { super('ACTIVE_PUBLIC_FETCH_FAILED'); }
}
// Only prepareSource may create this denial before any managed Git import.
// It permits verified checkpoint cleanup, not an automatic network retry.
class PreImportSizeError extends Error {
  constructor() { super('ACTIVE_FETCH_SIZE_DENIED'); }
}
const deny = code => { throw Error(code); };
class ActiveCycleFence extends Error {}
function requireActiveSignal(signal) {
  if (signal !== undefined && !(signal instanceof AbortSignal)) deny('ACTIVE_EVENT_INPUT_DENIED');
  if (signal?.aborted) throw new ActiveCycleFence('ACTIVE_REFRESH_ABORTED');
}
const sameRecord = (a, b) => Boolean(a && b && JSON.stringify(a) === JSON.stringify(b));
function ownsGeneration(record, generation, identity, pr) {
  return Boolean(record && record.generation === generation && record.workerPid === identity.pid &&
    record.workerTicks === identity.ticks && record.boot === identity.boot &&
    (pr === undefined || record.pr === pr));
}
const positive = value => typeof value === 'string' && POSITIVE.test(value) && Number.isSafeInteger(Number(value));
const validName = value => typeof value === 'string' && value.length <= 128 &&
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value !== EDITING;
const validSha = value => typeof value === 'string' && SHA.test(value);
const validPlatform = value => ['all', 'android', 'ios'].includes(value);
const validPid = value => Number.isSafeInteger(value) && value > 1;
const validTicks = value => typeof value === 'string' && TICKS.test(value);
const repoMatches = value => value?.id === REPO_ID && value.full_name === REPO &&
  value.owner?.id === OWNER_ID && (value.owner.login === undefined || value.owner.login === OWNER);

export function eligibleActivePR(pr, number, branch) {
  return positive(String(number)) && pr?.number === Number(number) && pr.state === 'open' &&
    pr.user?.id === OWNER_ID && pr.user.login === OWNER &&
    repoMatches(pr.head?.repo) && repoMatches(pr.base?.repo) && pr.base.ref === 'main' &&
    typeof pr.head.ref === 'string' && pr.head.ref.length > 0 && pr.head.ref !== 'main' &&
    (!branch || pr.head.ref === branch) && validSha(pr.head.sha) && validSha(pr.base.sha) &&
    Number.isSafeInteger(pr.changed_files) && pr.changed_files > 0 && pr.changed_files <= 100;
}

function sameTuple(pr, selected) {
  return pr.head.sha === selected.head && pr.base.sha === selected.base;
}

export function publicApiUrl(path) {
  if (typeof path !== 'string' || !/^(?:pulls\/[1-9][0-9]*|compare\/[0-9a-f]{40}\.\.\.[0-9a-f]{40}\?per_page=100)$/.test(path)) {
    deny('ACTIVE_PUBLIC_PATH_DENIED');
  }
  return 'https://api.github.com/repos/' + REPO + '/' + path;
}

// Fixed-route GET reader kept in trusted controller memory only.
function metadataRequest(token, request = fetch, clock = Date.now) {
  return async function metadataGet(path, signal) {
    requireActiveSignal(signal);
    const url = publicApiUrl(path);
    const timeout = AbortSignal.timeout(20_000);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let response;
    try {
      response = await request(url, {
        method: 'GET', redirect: 'error', cache: 'no-store',
        signal: requestSignal,
        headers: { accept: 'application/vnd.github+json', authorization: 'Bearer ' + token,
          'user-agent': 'TK-Money-active-preview', 'x-github-api-version': '2022-11-28' },
      });
    } catch {
      requireActiveSignal(signal);
      throw new MetadataReadError('ACTIVE_METADATA_NETWORK_FAILED');
    }
    requireActiveSignal(signal);
    if (response.status === 404 || response.status === 410) return null;
    if (response.status === 401) deny('ACTIVE_LOCAL_AUTH_EXPIRED');
    if (response.status === 403 || response.status === 429) {
      const remaining = response.headers.get('x-ratelimit-remaining');
      const reset = response.headers.get('x-ratelimit-reset');
      const retry = response.headers.get('retry-after');
      if (remaining === '0' || response.status === 429 || retry !== null) {
        const resetMs = remaining === '0' && /^\d+$/.test(reset ?? '')
          ? Number(reset) * 1000 - clock() + 1000 : 0;
        const retryMs = /^\d+$/.test(retry ?? '') ? Number(retry) * 1000 : 0;
        const delay = Math.max(60_000, resetMs, retryMs);
        if (!Number.isFinite(delay) || delay > MAX_RATE_WAIT_MS ||
            (remaining === '0' && !/^\d+$/.test(reset ?? ''))) {
          deny('ACTIVE_METADATA_RATE_LIMIT_REACTIVATE');
        }
        throw new MetadataReadError('ACTIVE_METADATA_RATE_LIMITED', delay);
      }
      deny('ACTIVE_LOCAL_AUTH_DENIED');
    }
    if (response.status >= 500) throw new MetadataReadError('ACTIVE_METADATA_SERVER_FAILED');
    if (response.status !== 200 || !response.body || response.redirected) deny('ACTIVE_METADATA_RESPONSE_DENIED');
    const chunks = [];
    let size = 0;
    try {
      for await (const chunk of response.body) {
        requireActiveSignal(signal);
        size += chunk.length;
        if (size > 16 * 1024 * 1024) deny('ACTIVE_METADATA_BODY_LIMIT');
        chunks.push(chunk);
      }
    } catch (error) {
      requireActiveSignal(signal);
      if (error.message === 'ACTIVE_METADATA_BODY_LIMIT') throw error;
      throw new MetadataReadError('ACTIVE_METADATA_NETWORK_FAILED');
    }
    requireActiveSignal(signal);
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { deny('ACTIVE_METADATA_JSON_DENIED'); }
  };
}

export function createMetadataReader(token, request = fetch, clock = Date.now) {
  requireLocalMetadataToken(token);
  return metadataRequest(token, request, clock);
}

export function createScopedMetadataReader(token, request = fetch, clock = Date.now) {
  takeLocalMetadataToken();
  requireScopedMetadataToken(token);
  return metadataRequest(token, request, clock);
}

async function selectSnapshot(captured, session, read) {
  const number = session.pr;
  const comparisonPath = 'compare/' + captured.base.sha + '...' + captured.head.sha + '?per_page=100';
  const compare = await read(comparisonPath);
  const current = await read('pulls/' + number);
  if (!eligibleActivePR(current, number, session.branch)) return null;
  if (current.head.sha !== captured.head.sha || current.base.sha !== captured.base.sha ||
      current.changed_files !== captured.changed_files) throw new SourceMoved();
  // Reuse the existing immutable owner/source-only selection policy.
  const snapshots = [captured, compare, current];
  return selectOwnerPreview(number, () => snapshots.shift(), undefined, REPO);
}

export function workerEnvironment(env = process.env) {
  const clean = {};
  for (const key of ['HOME', 'PATH', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'TMPDIR',
    'CODESPACES', 'CODESPACE_NAME']) {
    if (typeof env[key] === 'string') clean[key] = env[key];
  }
  return { ...clean, CI: 'false', EXPO_NO_TELEMETRY: '1' };
}

export function publicGitEnvironment(env = process.env) {
  return { ...workerEnvironment(env), GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '/bin/false', GCM_INTERACTIVE: 'Never' };
}

function git(cwd, args, { env = process.env, timeout = 30_000 } = {}) {
  try {
    const output = execFileSync('git', args, { cwd, env, timeout,
      maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(output);
  } catch { deny('ACTIVE_GIT_OPERATION_FAILED'); }
}

// Public network fetch is isolated from the Codespace's local Git config,
// credential helpers, URL rewrites and the owner's existing GitHub login.
// Only a verified local Git object import reaches the managed worktree.
function* prepareCommands(session, selected, temp) {
  const env = publicGitEnvironment();
  // A private HOME also excludes a potential owner .netrc or XDG config.
  const publicEnv = { ...env, HOME: temp, XDG_CONFIG_HOME: temp };
  const run = (...args) => [temp, args, { env: publicEnv, timeout: 120_000 }];
    yield run('init', '--bare', '--template=', '.');
    // Only this isolated network command may produce a retryable fetch error.
    // Local import, integrity checks and temporary-repository cleanup failures
    // must never be classified as safe public fetch failures.
    try {
      yield run('-c', 'credential.helper=', '-c', 'http.followRedirects=false',
        '-c', 'fetch.fsckObjects=true', 'fetch', '--no-tags', '--no-recurse-submodules',
        '--no-auto-maintenance', PUBLIC_REMOTE,
        'refs/pull/' + session.pr + '/head:refs/tk-preview/selected',
        selected.base + ':refs/tk-preview/base');
    } catch (error) {
      if (error?.message !== 'ACTIVE_GIT_OPERATION_FAILED') throw error;
      throw new PublicFetchError();
    }
    if ((yield run('rev-parse', 'refs/tk-preview/selected^{commit}')).trim() !== selected.head ||
        (yield run('rev-parse', 'refs/tk-preview/base^{commit}')).trim() !== selected.base) throw new SourceMoved();
    const inventory = yield run('count-objects', '-v');
    const counts = ['size', 'size-pack'].map(key => {
      const rows = inventory.split('\n').filter(line => line.startsWith(key + ':'));
      const match = rows.length === 1 && /^size(?:-pack)?: ([0-9]+)$/u.exec(rows[0]);
      return match ? Number(match[1]) : NaN;
    });
    if (counts.some(value => !Number.isSafeInteger(value) || value < 0 || value > 131072) ||
        counts[0] + counts[1] > 131072) throw new PreImportSizeError();
    // Only the local private repository is an allowed transport for import.
    if ((yield [ROOT, ['ls-remote', '--get-url', temp], { env }]).trim() !== temp) deny('ACTIVE_IMPORT_REMOTE_DENIED');
    const importRef = function* (ref, expected) {
      yield [ROOT, ['-c', 'protocol.allow=never', '-c', 'protocol.file.allow=always',
        '-c', 'fetch.fsckObjects=true', 'fetch', '--no-tags', '--no-recurse-submodules',
        '--no-auto-maintenance', temp, ref], { env, timeout: 120_000 }];
      if ((yield [ROOT, ['rev-parse', 'FETCH_HEAD^{commit}']]).trim() !== expected) deny('ACTIVE_FETCH_SHA_DENIED');
    };
    yield* importRef('refs/tk-preview/base', selected.base);
    yield* importRef('refs/tk-preview/selected', selected.head);
}

// A shared command plan keeps the manual/legacy and event selection rules
// identical, including the isolated public fetch and verified local import.
export function prepareSource(session, selected, runGit = git) {
  const temp = mkdtempSync(join(tmpdir(), 'tk-active-public-git-'));
  try {
    const commands = prepareCommands(session, selected, temp);
    for (let step = commands.next(); !step.done;) {
      let output;
      try { output = runGit(...step.value); }
      catch (error) { step = commands.throw(error); continue; }
      step = commands.next(output);
    }
    checkLiveSourceTree(ROOT, selected.base, selected.head, selected.mergeBase, session.head);
  } finally { rmSync(temp, { recursive: true, force: true }); }
}

async function eventGit(cwd, args, options, event) {
  const output = await runSettledPreviewCommand('git', args, { cwd, ...options,
    checkpoint: event.checkpoint });
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(output); }
  catch { deny('ACTIVE_GIT_OPERATION_FAILED'); }
}

export async function prepareEventSource(session, selected, event, runGit = eventGit,
  verify = checkLiveSourceTreeAsync) {
  await event.checkpoint();
  const temp = mkdtempSync(join(tmpdir(), 'tk-active-public-git-'));
  let completed = false;
  try {
    const commands = prepareCommands(session, selected, temp);
    for (let step = commands.next(); !step.done;) {
      await event.checkpoint();
      // Unlike the synchronous path, never translate command uncertainty
      // into a retryable fetch. The private checkpoint stays on any failure.
      const output = await runGit(...[step.value[0], step.value[1], step.value[2], event]);
      await event.checkpoint();
      step = commands.next(output);
    }
    await verify(ROOT, selected.base, selected.head, selected.mergeBase, session.head,
      (cwd, args, options) => runGit(cwd, args, options, event));
    await event.checkpoint();
    completed = true;
  } finally {
    // On failure/cancellation retain the private temporary repository as
    // evidence: an uncertain descendant may still hold it. Never rm while
    // claiming an unverified process tree has settled.
    if (completed) rmSync(temp, { recursive: true, force: true });
  }
}

function assertContext(name, id) {
  // Preserve all fail-closed predicates on disarm, activation and refresh.
  // trusted-ssh-shell clears unauthenticated provider env vars; enforce format
  // and workspace checks and reject any mismatched env override if present.
  if (process.platform !== 'linux') deny('ACTIVE_PLATFORM_DENIED');
  if (!validName(name)) deny('ACTIVE_CODESPACE_NAME_DENIED');
  if (!positive(id)) deny('ACTIVE_CODESPACE_ID_DENIED');
  if (process.env.CODESPACES !== undefined && process.env.CODESPACES !== 'true') {
    deny('ACTIVE_CODESPACES_ENV_DENIED');
  }
  if (process.env.CODESPACE_NAME !== undefined && process.env.CODESPACE_NAME !== name) {
    deny('ACTIVE_CODESPACE_NAME_MISMATCH');
  }
  let realRoot;
  try { realRoot = realpathSync(ROOT); }
  catch { deny('ACTIVE_WORKSPACE_DENIED'); }
  if (realRoot !== ROOT) deny('ACTIVE_WORKSPACE_DENIED');
}

// Manual disarm performs no PR metadata read. The trusted runner verifies
// name, immutable ID, display name, owner and repository through the provider
// API before SSH. The remote half requires no provider-local GitHub token.
export function requireManualDisarmContext(name, id, realpath = realpathSync) {
  if (process.platform !== 'linux') deny('ACTIVE_PLATFORM_DENIED');
  // The trusted Actions runner authenticates this configured tuple against
  // GitHub's provider record immediately before and after the SSH command.
  // No repository constant can substitute for that live provider check.
  if (!validName(name) || !positive(id))
    deny('ACTIVE_MANUAL_IDENTITY_DENIED');
  let observed;
  try { observed = realpath(ROOT); }
  catch { deny('ACTIVE_WORKSPACE_DENIED'); }
  if (observed !== ROOT) deny('ACTIVE_WORKSPACE_DENIED');
}

function bootIdentity() {
  const host = currentBootId(), init = processStat(1)?.startTicks;
  if (!UUID.test(host) || !validTicks(init)) deny('ACTIVE_BOOT_DENIED');
  return host + ':' + init;
}

function exactCheckout(head, root = ROOT) {
  const origin = git(root, ['remote', 'get-url', 'origin']).replace(/\r?\n$/, '').replace(/\.git$/, '');
  if (![PUBLIC_REMOTE, 'git@github.com:' + REPO, 'ssh://git@github.com/' + REPO].includes(origin) ||
      git(root, ['rev-parse', 'HEAD']).trim() !== head ||
      git(root, ['branch', '--show-current']).trim() ||
      git(root, ['--no-optional-locks', 'status', '--porcelain=v1', '--untracked-files=normal']) !== '') {
    deny('ACTIVE_WORKTREE_DENIED');
  }
}

async function exactEventCheckout(head, event, root = ROOT) {
  const run = (...args) => eventGit(root, args, undefined, event);
  const origin = (await run('remote', 'get-url', 'origin')).replace(/\r?\n$/, '').replace(/\.git$/, '');
  if (![PUBLIC_REMOTE, 'git@github.com:' + REPO, 'ssh://git@github.com/' + REPO].includes(origin) ||
      (await run('rev-parse', 'HEAD')).trim() !== head ||
      (await run('branch', '--show-current')).trim() ||
      (await run('--no-optional-locks', 'status', '--porcelain=v1', '--untracked-files=normal')) !== '') {
    deny('ACTIVE_WORKTREE_DENIED');
  }
}

function validMetro(value) {
  return value && validPid(value.pid) && validTicks(value.startTicks) &&
    UUID.test(value.bootId ?? '') && Number.isSafeInteger(value.port) && value.port >= 8081 && value.port <= 8085 &&
    (value.custodyId === undefined || (typeof value.custodyId === 'string' && UUID.test(value.custodyId)));
}

export function validSession(value) {
  return Boolean(value && UUID.test(value.generation ?? '') && typeof value.boot === 'string' &&
    /^[0-9a-f-]{36}:[0-9]+$/.test(value.boot) && validName(value.name) && positive(value.id) &&
    Number.isSafeInteger(value.pr) && value.pr > 0 && typeof value.branch === 'string' &&
    value.branch.length > 0 && value.branch !== 'main' && validPlatform(value.platform) &&
    validSha(value.head) && validSha(value.base) && validSha(value.mergeBase) &&
    validPid(value.workerPid) && validTicks(value.workerTicks) && validMetro(value.metro));
}

function privateFile(stat, limit = Infinity) {
  if (!stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o077) || stat.nlink !== 1 ||
      stat.size > limit) deny('ACTIVE_STATE_UNSAFE');
}

// All persistent state operations occur under the existing private flock.
function readPrivateRecord(path, validate) {
  const initial = lstatSync(path, { throwIfNoEntry: false });
  if (!initial) return null;
  privateFile(initial, 8192);
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    privateFile(stat, 8192);
    if (stat.dev !== initial.dev || stat.ino !== initial.ino) deny('ACTIVE_STATE_CHANGED');
    const value = JSON.parse(readFileSync(fd, 'utf8'));
    if (!validate(value)) deny('ACTIVE_STATE_INVALID');
    return value;
  } finally { closeSync(fd); }
}

export function readSession(path = RECORD) {
  return readPrivateRecord(path, validSession);
}

function writePrivate(path, data) {
  const initial = lstatSync(path, { throwIfNoEntry: false });
  if (initial) privateFile(initial);
  const temp = path + '.' + randomUUID();
  try {
    writeFileSync(temp, data, { mode: 0o600, flag: 'wx', flush: true });
    renameSync(temp, path);
    syncStateDirectory(dirname(path));
  } finally { rmSync(temp, { force: true }); }
}

export function writeSession(path, value) {
  if (!validSession(value)) deny('ACTIVE_STATE_INVALID');
  writePrivate(path, JSON.stringify(value) + '\n');
}

// A service stop cannot join the in-container flock without a transport that
// may wake the Codespace. Instead, persist a private transaction checkpoint
// before importing or switching source. Keep it on interruption or uncertain
// mutation; only a later verified clean recovery may discard it.
function validPendingRefresh(value) {
  return Boolean(value && validName(value.name) && positive(value.id) &&
    UUID.test(value.generation ?? '') && typeof value.boot === 'string' &&
    /^[0-9a-f-]{36}:[0-9]+$/.test(value.boot) &&
    validSha(value.before) && validSha(value.target));
}

export function readPendingRefresh(path = PENDING) {
  return readPrivateRecord(path, validPendingRefresh);
}

export function beginPendingRefresh(path, session, selected) {
  if (readPendingRefresh(path)) deny('ACTIVE_INTERRUPTED_REFRESH');
  const pending = { name: session.name, id: session.id, generation: session.generation,
    boot: session.boot, before: session.head, target: selected.head };
  if (!validPendingRefresh(pending)) deny('ACTIVE_STATE_INVALID');
  writePrivate(path, JSON.stringify(pending) + '\n');
  return pending;
}

// Event mode reserves recovery before its first subprocess. Promote the
// same exact boot/generation record before importing a selected revision.
export function retargetPendingRefresh(path, expected, selected) {
  const current = readPendingRefresh(path);
  if (!current || JSON.stringify(current) !== JSON.stringify(expected) ||
      current.before !== current.target) deny('ACTIVE_STATE_CHANGED');
  const next = { ...current, target: selected.head };
  if (!validPendingRefresh(next)) deny('ACTIVE_STATE_INVALID');
  writePrivate(path, JSON.stringify(next) + '\n');
  return next;
}

export function finishPendingRefresh(path, expected) {
  const current = readPendingRefresh(path);
  if (!current || JSON.stringify(current) !== JSON.stringify(expected)) deny('ACTIVE_STATE_CHANGED');
  rmSync(path);
  syncStateDirectory(dirname(path));
}

// Use the same known Git-operation/lock gate for clean retry and new-boot
// recovery. Never remove a lock or an unfinished operation automatically.
const IDLE_GIT_ENTRIES = ['index.lock', 'HEAD.lock', 'FETCH_HEAD.lock', 'packed-refs.lock',
  'shallow.lock', 'config.lock', 'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD',
  'rebase-merge', 'rebase-apply', 'sequencer', 'BISECT_START'];

export function requireIdleGit(root = ROOT) {
  for (const entry of IDLE_GIT_ENTRIES) {
    const gitPath = git(root, ['rev-parse', '--path-format=absolute', '--git-path', entry]).trim();
    if (!isAbsolute(gitPath) || lstatSync(gitPath, { throwIfNoEntry: false })) {
      deny('ACTIVE_GIT_NOT_IDLE');
    }
  }
}

async function requireEventIdleGit(event, root = ROOT) {
  for (const entry of IDLE_GIT_ENTRIES) {
    const gitPath = (await eventGit(root, ['rev-parse', '--path-format=absolute', '--git-path', entry],
      undefined, event)).trim();
    if (!isAbsolute(gitPath) || lstatSync(gitPath, { throwIfNoEntry: false })) deny('ACTIVE_GIT_NOT_IDLE');
  }
}

// Invoked only by trusted manual disarm under the lifecycle lock, after the
// old generation is revoked. Never reset, force checkout, delete Git locks,
// signal a process, or guess which dirty files belonged to a stopped worker.
export function recoverInterruptedRefresh(path, name, id, root = ROOT, boot = bootIdentity()) {
  const pending = readPendingRefresh(path);
  if (!pending) return false;
  if (pending.name !== name || pending.id !== id) deny('ACTIVE_RECOVERY_IDENTITY_DENIED');
  const parseBoot = value => {
    if (typeof value !== 'string') deny('ACTIVE_BOOT_DENIED');
    const [kernel, init, ...extra] = value.split(':');
    if (extra.length || !UUID.test(kernel ?? '') || !validTicks(init)) deny('ACTIVE_BOOT_DENIED');
    return kernel;
  };
  const previousKernel = parseBoot(pending.boot);
  if (!kernelBootChanged(previousKernel, parseBoot(boot))) deny('ACTIVE_RECOVERY_REQUIRES_NEW_BOOT');
  // A source checkpoint and persistent Metro journal may describe the
  // same interrupted operation. Never clear the former while evidence
  // from a different kernel or an occupied runtime remains.
  const managedPath = join(dirname(path), 'metro.json');
  const verifyCustody = () => {
    const snapshot = readManagedRecordSnapshot(managedPath);
    const metro = snapshot?.record;
    const journal = readMetroCustodySnapshot(managedPath);
    if (journal || metro?.custodyId) {
      if (!journal || journal.header.bootId !== previousKernel) deny('ACTIVE_RECOVERY_CUSTODY_DENIED');
      const settled = requireSettledMetroCustody(metro ?? null, managedPath, true);
      if (!settled || settled.raw !== journal.raw || settled.stamp !== journal.stamp ||
          listeners(journal.header.port).size) deny('ACTIVE_RECOVERY_CUSTODY_DENIED');
    }
    return { metro: snapshot?.stamp, journal: journal?.stamp };
  };
  const custody = verifyCustody();
  try {
    requireIdleGit(root);
    const head = git(root, ['rev-parse', 'HEAD']).trim();
    if (![pending.before, pending.target].includes(head)) deny('ACTIVE_RECOVERY_OWNER_REQUIRED');
    exactCheckout(head, root);
  } catch { deny('ACTIVE_RECOVERY_OWNER_REQUIRED'); }
  const current = verifyCustody();
  if (current.metro !== custody.metro || current.journal !== custody.journal) deny('ACTIVE_RECOVERY_CUSTODY_DENIED');
  finishPendingRefresh(path, pending);
  return true;
}

function revoke() {
  // Refuse symlinks/foreign files rather than removing an unknown path.
  if (readSession()) rmSync(RECORD);
}

async function requireLocal(session, event) {
  assertContext(session.name, session.id);
  if (bootIdentity() !== session.boot) deny('ACTIVE_BOOT_CHANGED');
  if (event) {
    await requireEventIdleGit(event);
    await exactEventCheckout(session.head, event);
    await requireEventGitLfs(ROOT, event.checkpoint);
  } else {
    requireIdleGit(ROOT);
    exactCheckout(session.head);
    requireGitLfs(ROOT);
  }
  requireCompleteDependencies();
  if (event) await requirePreviewListener(session.metro, event.checkpoint);
  else await requirePreviewListener(session.metro);
  if (event) {
    await requireEventIdleGit(event);
    await exactEventCheckout(session.head, event);
  } else {
    requireIdleGit(ROOT);
    exactCheckout(session.head);
  }
}

// One cycle runs under the same lifecycle lock as the managed Metro starter.
// It reads only the active PR, not arbitrary push payloads or branch names.
export async function refreshActiveRevision(session, ops, event) {
  // Event mode yields to socket I/O and validates generation before/after
  // every awaited operation. Legacy polling callers keep their semantics.
  const perform = async (name, ...args) => {
    if (!event) return ops[name](...args);
    await event.checkpoint();
    const result = await ops[name](...args, event);
    await event.checkpoint();
    return result;
  };
  await perform('requireLocal', session);
  const captured = await perform('read', 'pulls/' + session.pr);
  if (!eligibleActivePR(captured, session.pr, session.branch)) return { kind: 'revoke' };
  if (sameTuple(captured, session)) return { kind: 'unchanged' };
  // Event delivery is commit-only. A delayed hint with unchanged PR head
  // cannot cause a base-only import. Conservatively require manual activation
  // rather than retaining an unverified base or weakening source policy.
  if (event && captured.head.sha === session.head) return { kind: 'revoke' };
  let selected;
  try { selected = await perform('select', captured, session); }
  catch (error) {
    if (error instanceof SourceMoved) return { kind: 'retry' };
    throw error;
  }
  if (!selected) return { kind: 'revoke' };
  // Even when only main moved, import and validate its exact base tree
  // before accepting a new tuple. Do not acknowledge protected drift.
  try { await perform('prepare', session, selected); }
  catch (error) {
    if (error instanceof SourceMoved) return { kind: 'retry' };
    throw error;
  }
  const current = await perform('read', 'pulls/' + session.pr);
  if (!eligibleActivePR(current, session.pr, session.branch)) return { kind: 'revoke' };
  if (!sameTuple(current, selected) || current.changed_files !== captured.changed_files) return { kind: 'retry' };
  await perform('requireLocal', session);
  if (selected.head === session.head) {
    const latest = await perform('read', 'pulls/' + session.pr);
    if (!eligibleActivePR(latest, session.pr, session.branch)) return { kind: 'revoke' };
    if (!sameTuple(latest, selected) || latest.changed_files !== captured.changed_files) return { kind: 'retry' };
    return { kind: 'updated', session: { ...session, base: selected.base, mergeBase: selected.mergeBase } };
  }
  await perform('sync', session.head, selected.head);
  const metro = await perform('verify', selected, session.platform);
  // Local verification is necessary, but does not establish that the PR
  // remained open/current through a long checkout, install and map probe.
  const latest = await perform('read', 'pulls/' + session.pr);
  if (!eligibleActivePR(latest, session.pr, session.branch)) return { kind: 'revoke' };
  const verified = { ...session, head: selected.head, base: selected.base,
    mergeBase: selected.mergeBase, metro };
  if (!sameTuple(latest, selected)) {
    // Preserve the exact verified LOCAL checkout as the next cycle's starting
    // point. Never acknowledge this superseded tuple as a successful refresh.
    return { kind: 'superseded', session: verified };
  }
  if (latest.changed_files !== captured.changed_files) return { kind: 'revoke' };
  return { kind: 'refreshed', session: verified };
}

export async function runSessionCycle(generation, identity, io, ops, eventInput) {
  if (eventInput !== undefined && (!(eventInput.signal instanceof AbortSignal) ||
      !['activation', 'commit'].includes(eventInput.trigger) ||
      !Number.isSafeInteger(eventInput.pr) || eventInput.pr < 1)) deny('ACTIVE_EVENT_INPUT_DENIED');
  const session = io.read();
  if (!ownsGeneration(session, generation, identity, eventInput?.pr)) return 'inactive';
  const event = eventInput && Object.freeze({
    signal: eventInput.signal, trigger: eventInput.trigger,
    async checkpoint() {
      requireActiveSignal(eventInput.signal);
      // This is an event-loop yield, never a timer-based refresh/retry.
      // Allows close/Stop callbacks to run after a blocking segment settles.
      await yieldIO();
      requireActiveSignal(eventInput.signal);
      if (!sameRecord(io.read(), session)) throw new ActiveCycleFence('ACTIVE_GENERATION_CHANGED');
    },
  });
  let pending, prepareEntered = false, prepared = false, mutationEntered = false;
  let result;
  try {
    if (event) {
      await event.checkpoint();
      // A live legacy process cannot be retroactively placed under a
      // subreaper. Check actual persistent custody before any event work
      // or interrupted marker, and never automatically migrate it.
      requireSupervisedMetroIdentity(session.metro);
      if (typeof ops.requireEventAdmission !== 'function' ||
          ops.requireEventAdmission(session) !== true) deny('ACTIVE_SUPERVISED_METRO_REQUIRED');
      requireActiveSignal(event.signal);
      if (!sameRecord(io.read(), session)) throw new ActiveCycleFence('ACTIVE_GENERATION_CHANGED');
      // Cover worker/supervisor loss even during pre-selection local reads.
      pending = io.begin(session, session);
      await event.checkpoint();
    }
    result = await refreshActiveRevision(session, {
      ...ops,
      prepare: async (active, selected) => {
        if (event) await event.checkpoint();
        pending = event ? io.retarget(pending, selected) : io.begin(active, selected);
        if (event) await event.checkpoint();
        prepareEntered = true;
        await ops.prepare(active, selected, ...(event ? [event] : []));
        prepared = true;
      },
      sync: async (before, target) => {
        if (event) await event.checkpoint();
        mutationEntered = true;
        await ops.sync(before, target, ...(event ? [event] : []));
      },
    }, event);
  } catch (error) {
    // Cancellation/stale-generation uncertainty is never retryable or a
    // reason to discard durable evidence, even if a stage appeared to finish.
    if (event) {
      // Read-only event commands can also leave a surviving process before
      // a target is selected. Fence same-boot recovery using the current
      // exact checkout as both endpoints; never overwrite a new generation.
      if (error?.message === 'ACTIVE_COMMAND_UNSETTLED') {
        if (!pending && sameRecord(io.read(), session)) pending = io.begin(session, session);
        throw error;
      }
      // Preserve the fixed cancellation/stale-generation disposition.
      if (error instanceof ActiveCycleFence) throw error;
      await event.checkpoint();
      // A subsequent successful local read is not proof an earlier
      // uncertain command settled. Retain any event checkpoint on thrown
      // errors, even if the source was prepared but mutation not entered.
      throw error;
    }
    // Existing typed safe pre-import/read failure cleanup remains restricted.
    if (pending && !mutationEntered && (prepared || error instanceof PublicFetchError ||
        error instanceof PreImportSizeError)) {
      await ops.requireLocal(session, ...(event ? [event] : []));
      if (event) await event.checkpoint();
      io.finish(pending);
    }
    throw error;
  }
  // The last metadata response can arrive after the verified local Metro,
  // supervisor or checkout changed. Recheck the actual local candidate
  // (including the verified superseded head, never the newer remote hint).
  // On any denial preserve the existing interrupted checkpoint.
  // A typed SourceMoved during prepare may leave temporary evidence
  // even though all individual commands settled. Do not acknowledge
  // retry or erase recovery in that case.
  if (event && prepareEntered && !prepared) deny('ACTIVE_REFRESH_RECOVERY_REQUIRED');
  const publication = event && (['unchanged', 'updated', 'refreshed', 'superseded'].includes(result.kind) ||
    (!mutationEntered && ['retry', 'revoke'].includes(result.kind)))
    ? (result.session ?? session) : null;
  if (publication) {
    await event.checkpoint();
    await ops.requireLocal(publication, event);
  } else if (pending && !mutationEntered && (!event || prepared)) {
    await ops.requireLocal(session, ...(event ? [event] : []));
  }
  if (event) await event.checkpoint();
  if (publication) {
    // No asynchronous yield after this fresh custody/listener sample.
    // Require the synchronous operation to succeed explicitly; a missing
    // or promise-valued operation is not a publication authorization.
    requireSupervisedMetroIdentity(publication.metro);
    if (typeof ops.requirePublicationCustody !== 'function' ||
        ops.requirePublicationCustody(publication) !== true) deny('ACTIVE_PUBLICATION_DENIED');
    requireActiveSignal(event.signal);
    if (!sameRecord(io.read(), session)) throw new ActiveCycleFence('ACTIVE_GENERATION_CHANGED');
  }
  // No await between the final generation/custody fence and synchronous
  // record mutation/checkpoint completion. The lifecycle lock serializes
  // trusted callers, not external process death or same-UID interference.
  if (result.kind === 'revoke') {
    io.revoke();
    // Terminal metadata after checkout/Metro mutation is not proof of a
    // valid published local session. Keep the marker for explicit recovery.
    if (pending && (!event || !mutationEntered)) io.finish(pending);
    return 'revoked';
  }
  if (result.session) io.write(result.session);
  if (pending) io.finish(pending);
  return result.kind;
}

// Receiver-facing callback contract. No transport or periodic worker is
// started here. A trusted caller supplies the existing lifecycle lock and
// reviewed operations. An old callback must never delete a new generation.
export function createEventCycleCallbacks(generation, pr, identity, io, ops, lock, initialSession) {
  if (!UUID.test(generation ?? '') || !Number.isSafeInteger(pr) || pr < 1 ||
      !validPid(identity?.pid) || !validTicks(identity?.ticks) ||
      typeof identity?.boot !== 'string' || typeof lock !== 'function') deny('ACTIVE_EVENT_INPUT_DENIED');
  const owner = Object.freeze({ ...identity });
  const initial = initialSession === undefined ? null : structuredClone(initialSession);
  if (initial && (!validSession(initial) || !ownsGeneration(initial, generation, owner, pr))) {
    deny('ACTIVE_EVENT_INPUT_DENIED');
  }
  let activationEntered = false;
  const matches = ctx => ctx?.generation === generation && ctx.pr === pr;
  return Object.freeze({
    async reconcile(ctx) {
      if (!matches(ctx) || !(ctx.signal instanceof AbortSignal) ||
          !['activation', 'commit'].includes(ctx.trigger)) deny('ACTIVE_EVENT_INPUT_DENIED');
      requireActiveSignal(ctx.signal);
      return lock(async () => {
        requireActiveSignal(ctx.signal);
        if (initial && !activationEntered) {
          if (ctx.trigger !== 'activation' || !sameRecord(io.read(), initial)) return 'inactive';
          activationEntered = true;
        } else if (initial && ctx.trigger === 'activation') return 'inactive';
        return runSessionCycle(generation, owner, io, ops, { pr, trigger: ctx.trigger, signal: ctx.signal });
      }, ctx.signal);
    },
    async revoke(ctx) {
      if (!matches(ctx)) deny('ACTIVE_EVENT_INPUT_DENIED');
      return lock(() => {
        if (ownsGeneration(io.read(), generation, owner, pr)) io.revoke();
        // The interrupted-refresh marker is deliberately never removed here.
      });
    },
  });
}

function requireEventMetroFence(candidate) {
  assertContext(candidate.name, candidate.id);
  if (bootIdentity() !== candidate.boot) deny('ACTIVE_BOOT_CHANGED');
  requireCompleteDependencies();
  requireSupervisedPreviewListenerNow(candidate.metro);
  return true;
}

const operations = read => ({
  requireLocal,
  requireEventAdmission: requireEventMetroFence,
  requirePublicationCustody: requireEventMetroFence,
  read: (path, event) => read(path, event?.signal),
  select: (captured, session, event) => selectSnapshot(captured, session, async path => {
    if (event) await event.checkpoint();
    return read(path, event?.signal);
  }),
  prepare: (session, selected, event) => event
    ? prepareEventSource(session, selected, event) : prepareSource(session, selected),
  sync: (before, target, event) => event
    ? syncSelected(before, target, false, true, event.checkpoint, event.signal)
    : syncSelected(before, target, false, true),
  verify: async (selected, platform, event) => {
    // Existing one-shot Metro watcher settle interval, not a refresh timer.
    await wait(1500, undefined, event ? { signal: event.signal } : undefined);
    if (event) await event.checkpoint();
    const metro = event ? await requirePreviewListener(undefined, event.checkpoint) : await requirePreviewListener();
    if (event) await event.checkpoint();
    if (event) {
      await exactEventCheckout(selected.head, event);
      await verifyServedSource(selected.head, platform, selected.mergeBase, event.signal, event.checkpoint);
    } else {
      exactCheckout(selected.head);
      await verifyServedSource(selected.head, platform, selected.mergeBase);
    }
    if (event) await event.checkpoint();
    if (event) await requirePreviewListener(metro, event.checkpoint);
    else await requirePreviewListener(metro);
    if (event) await event.checkpoint();
    if (event) await exactEventCheckout(selected.head, event);
    else exactCheckout(selected.head);
    return metro;
  },
});

const activeEventIO = () => ({
  read: readSession, pending: readPendingRefresh, write: value => writeSession(RECORD, value), revoke,
  begin: (active, selected) => beginPendingRefresh(PENDING, active, selected),
  retarget: (pending, selected) => retargetPendingRefresh(PENDING, pending, selected),
  finish: pending => finishPendingRefresh(PENDING, pending),
});
const eventLifecycleLock = (task, signal) => withStartupLock(STATE, task, 240, signal);

// Prepared actual-controller adapter, not called by the current worker.
export function createActiveEventCallbacks(generation, pr, identity, read) {
  if (typeof read !== 'function') deny('ACTIVE_EVENT_INPUT_DENIED');
  return createEventCycleCallbacks(generation, pr, identity, activeEventIO(), operations(read), eventLifecycleLock);
}

// A single connection attempt binds an immutable, locally established
// provisional session. A signed ticket or a socket hint cannot supply
// local boot/worker/Metro identity. No subprocess or pending marker is
// admitted here; the actual activation cycle does that under flock.
export function createEventReceiverBinding(session, identity, io, ops, lock) {
  // Match the signed relay protocol before local admission. Do not widen
  // the legacy disk-record format or treat an unsigned UUID as authority.
  if (!validSession(session) || typeof session.generation !== 'string' ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(session.generation) ||
      !ownsGeneration(session, session.generation, identity ?? {}, session.pr) ||
      typeof io?.pending !== 'function' || typeof ops?.requireEventAdmission !== 'function' ||
      typeof lock !== 'function') deny('ACTIVE_EVENT_INPUT_DENIED');
  requireSupervisedMetroIdentity(session.metro);
  const initial = structuredClone(session);
  const expected = Object.freeze({ generation: initial.generation, pr: initial.pr, branch: initial.branch,
    head: initial.head, base: initial.base, mergeBase: initial.mergeBase,
    codespace: initial.name, codespaceId: Number(initial.id) });
  const callbacks = createEventCycleCallbacks(initial.generation, initial.pr, identity, io, ops, lock, initial);
  let attempted = false;
  return Object.freeze({
    expected, callbacks,
    async admit(signal) {
      if (attempted || !(signal instanceof AbortSignal)) deny('ACTIVE_EVENT_INPUT_DENIED');
      attempted = true;
      requireActiveSignal(signal);
      return lock(() => {
        requireActiveSignal(signal);
        if (!sameRecord(io.read(), initial)) deny('ACTIVE_GENERATION_CHANGED');
        if (io.pending() !== null) deny('ACTIVE_INTERRUPTED_REFRESH');
        if (ops.requireEventAdmission(initial) !== true) deny('ACTIVE_SUPERVISED_METRO_REQUIRED');
        requireActiveSignal(signal);
        if (!sameRecord(io.read(), initial) || io.pending() !== null) deny('ACTIVE_GENERATION_CHANGED');
        return true;
      }, signal);
    },
  });
}

// Real private state and real operations, no fixture transport here. A
// future trusted launcher must establish the provisional supervised
// record and worker identity before use. Not a production entrypoint.
export function createActiveEventReceiverBinding(read) {
  if (typeof read !== 'function') deny('ACTIVE_EVENT_INPUT_DENIED');
  const proc = processStat(process.pid);
  if (!proc || proc.group !== process.pid || proc.session !== process.pid ||
      ['Z', 'X'].includes(proc.state)) deny('ACTIVE_WORKER_START_FAILED');
  return createEventReceiverBinding(readSession(), {
    pid: process.pid, ticks: proc.startTicks, boot: bootIdentity(),
  }, activeEventIO(), operations(read), eventLifecycleLock);
}

export function requireWorkerReady(ack, generation, boot, pid, proc) {
  if (!ack || ack.generation !== generation || ack.pid !== pid || ack.boot !== boot ||
      !validTicks(ack.ticks) || !proc || proc.startTicks !== ack.ticks ||
      proc.group !== pid || proc.session !== pid || ['Z', 'X'].includes(proc.state)) {
    deny('ACTIVE_WORKER_START_FAILED');
  }
  return ack.ticks;
}

// Share the existing bounded read-failure budget. A message string alone
// never makes an error retryable, and a retained checkpoint always blocks it.
export function refreshRetryDelay(error, pending, failures) {
  if (pending || failures + 1 >= MAX_READ_FAILURES) return null;
  if (error instanceof PublicFetchError) return 0;
  if (error instanceof MetadataReadError) return error.retryMs;
  return null;
}

// The old periodic refresh entrypoint is deliberately retired. No worker,
// timer, credential reader or automatic retry is started by this entrypoint.
export async function runWorker() {
  deny('ACTIVE_POLLING_DISABLED');
}

const ACTIVATION_KEYS = ['admission', 'relayOrigin', 'publicKey', 'metadataToken', 'expected'];
const EXPECTED_KEYS = ['generation', 'pr', 'branch', 'head', 'base', 'mergeBase', 'codespace', 'codespaceId', 'platform'];

function verifyRuntimeBoundaryStrict(fn) {
  if (typeof fn === 'function') {
    try { fn(); return; }
    catch { deny('ACTIVE_RUNTIME_TRUST_UNVERIFIED'); }
  }
  if (process.argv[1] !== '-' || !import.meta.url.startsWith('data:')) {
    deny('ACTIVE_RUNTIME_TRUST_UNVERIFIED');
  }
  try { requireRuntimeBoundary(); }
  catch { deny('ACTIVE_RUNTIME_TRUST_UNVERIFIED'); }
}

function readActivationPayloadFd(fd = 3) {
  try {
    const raw = readFileSync(fd, 'utf8');
    if (Buffer.byteLength(raw) > 16384) deny('ACTIVE_EVENT_INPUT_DENIED');
    return raw;
  } catch { deny('ACTIVE_EVENT_INPUT_DENIED'); }
  finally { try { closeSync(fd); } catch { /* ignore */ } }
}

export async function parseEventActivationPayload(raw, expectedName, expectedId,
  { now = Date.now, allowLoopback = false } = {}) {
  if (typeof raw !== 'string' || !raw || Buffer.byteLength(raw) > 16384) deny('ACTIVE_EVENT_INPUT_DENIED');
  let payload;
  try { payload = JSON.parse(raw); }
  catch { deny('ACTIVE_EVENT_INPUT_DENIED'); }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
      ACTIVATION_KEYS.some(key => !Object.hasOwn(payload, key)) ||
      Object.keys(payload).length !== ACTIVATION_KEYS.length) {
    deny('ACTIVE_EVENT_INPUT_DENIED');
  }
  const { admission, relayOrigin, publicKey, metadataToken, expected } = payload;
  if (typeof relayOrigin !== 'string' || relayOrigin.length > 512 ||
      typeof publicKey !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(publicKey) ||
      typeof admission !== 'string') deny('ACTIVE_EVENT_INPUT_DENIED');
  let originUrl;
  try { originUrl = new URL(relayOrigin); }
  catch { deny('ACTIVE_EVENT_INPUT_DENIED'); }
  const loopback = ['127.0.0.1', '[::1]', 'localhost'].includes(originUrl.hostname);
  const allowedProto = originUrl.protocol === 'https:' || (allowLoopback && loopback && originUrl.protocol === 'http:');
  if (!allowedProto || (!allowLoopback && loopback) || originUrl.origin !== relayOrigin ||
      originUrl.username || originUrl.password || originUrl.search || originUrl.hash) {
    deny('ACTIVE_EVENT_INPUT_DENIED');
  }
  requireScopedMetadataToken(metadataToken);
  if (!expected || typeof expected !== 'object' || Array.isArray(expected) ||
      EXPECTED_KEYS.some(key => !Object.hasOwn(expected, key)) ||
      Object.keys(expected).length !== EXPECTED_KEYS.length) {
    deny('ACTIVE_EVENT_INPUT_DENIED');
  }
  if (!validName(expectedName) || !positive(expectedId) ||
      expected.codespace !== expectedName || String(expected.codespaceId) !== expectedId ||
      !validPlatform(expected.platform)) {
    deny('ACTIVE_EVENT_INPUT_DENIED');
  }
  const claims = await verifyAdmission(admission, publicKey, now());
  if (!claims || claims.generation !== expected.generation || claims.pr !== expected.pr ||
      claims.branch !== expected.branch || claims.head !== expected.head ||
      claims.base !== expected.base || claims.mergeBase !== expected.mergeBase ||
      claims.codespace !== expected.codespace || claims.codespaceId !== expected.codespaceId) {
    deny('ACTIVE_EVENT_INPUT_DENIED');
  }
  return { admission, relayOrigin, publicKey, metadataToken, expected: Object.freeze({ ...expected }) };
}

// Open pidfd BEFORE validating /proc/<pid> identity so a recycled numeric PID
// can never receive SIGTERM through the stale process identifier.
const CONTROLLER_PIDFD_TERM = [
  'import os, signal, sys',
  'pid, expected_ticks = int(sys.argv[1]), sys.argv[2]',
  'try:',
  '    fd = os.pidfd_open(pid)',
  'except ProcessLookupError:',
  '    sys.exit(0)',
  'try:',
  '    try:',
  '        if os.lstat(f"/proc/{pid}").st_uid != os.getuid():',
  '            sys.exit(3)',
  '        with open(f"/proc/{pid}/stat", encoding="ascii") as stream:',
  '            raw = stream.read()',
  '    except FileNotFoundError:',
  '        sys.exit(0)',
  '    fields = raw.rsplit(")", 1)[1].split()',
  '    if len(fields) <= 19:',
  '        sys.exit(3)',
  '    if fields[0] in ("Z", "X"):',
  '        sys.exit(0)',
  '    if fields[19] != expected_ticks or int(fields[2]) != pid or int(fields[3]) != pid:',
  '        sys.exit(3)',
  '    try:',
  '        signal.pidfd_send_signal(fd, signal.SIGTERM)',
  '    except ProcessLookupError:',
  '        sys.exit(0)',
  'finally:',
  '    os.close(fd)',
].join('\n');

export function sendControllerPidfdTerm(pid, expectedTicks) {
  try {
    execFileSync('/usr/bin/python3', ['-I', '-S', '-c', CONTROLLER_PIDFD_TERM, String(pid), expectedTicks], {
      env: { PATH: '/usr/bin:/bin', HOME: '/nonexistent' },
      stdio: ['ignore', 'ignore', 'ignore'],
      timeout: 5000,
    });
    return 'signaled';
  } catch (error) {
    if (error?.status === 3) return 'identity-changed';
    deny('ACTIVE_WORKER_STOP_FAILED');
  }
}

export async function settlePriorEventController(session, {
  readStat = processStat,
  readOwner = pid => lstatSync('/proc/' + pid).uid,
  signalProcess,
  pause = wait,
  boot = bootIdentity,
  timeoutMs = 5000,
} = {}) {
  if (!session || typeof session !== 'object') return false;
  if (!validPid(session.workerPid) || !validTicks(session.workerTicks) ||
      session.workerPid === process.pid || session.boot !== boot()) return false;
  let owner;
  try { owner = readOwner(session.workerPid); }
  catch { return false; }
  if (owner !== process.getuid()) return false;
  const initial = readStat(session.workerPid);
  if (!initial || ['Z', 'X'].includes(initial.state) ||
      initial.startTicks !== session.workerTicks ||
      initial.group !== session.workerPid || session.workerPid !== initial.session) {
    return false;
  }
  if (typeof signalProcess === 'function') {
    try { signalProcess(session.workerPid, 'SIGTERM'); }
    catch (error) {
      if (error?.code === 'ESRCH') return true;
      deny('ACTIVE_WORKER_STOP_FAILED');
    }
  } else {
    const outcome = sendControllerPidfdTerm(session.workerPid, session.workerTicks);
    if (outcome === 'identity-changed') return false;
  }
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const current = readStat(session.workerPid);
    if (!current || ['Z', 'X'].includes(current.state) || current.startTicks !== session.workerTicks) {
      return true;
    }
    await pause(100);
  }
  deny('ACTIVE_WORKER_STOP_FAILED');
}

function spawnDetachedEventDaemon({ workerUrl, lifecycleUrl, name, id, payloadRaw }) {
  return new Promise((resolveReady, rejectReady) => {
    const entry = 'import { control, activeDiagnostic } from ' + JSON.stringify(workerUrl) +
      ';\nimport { openTrustedEventLifecycle } from ' + JSON.stringify(lifecycleUrl) +
      ';\nawait control(process.argv.slice(2), { openLifecycle: openTrustedEventLifecycle }).catch(error => { console.error("ACTIVE_CONTROL_FAILED: " + activeDiagnostic(error)); process.exitCode = 1; });\n';
    const child = spawn(process.execPath, ['--input-type=module', '-', 'daemon-event', name, id], {
      cwd: ROOT, detached: true, shell: false,
      env: workerEnvironment(),
      stdio: ['pipe', 'ignore', 'ignore', 'pipe', 'pipe'],
    });
    let output = '', settled = false;
    const finish = fn => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };
    const timer = setTimeout(() => finish(() => {
      try { child.kill('SIGTERM'); } catch { /* ignore */ }
      rejectReady(Error('ACTIVE_WORKER_START_FAILED'));
    }), 45_000);
    child.once('error', () => finish(() => rejectReady(Error('ACTIVE_WORKER_START_FAILED'))));
    child.stdio[4].on('data', chunk => {
      output += chunk.toString('utf8');
      if (output.length > 256) {
        finish(() => rejectReady(Error('ACTIVE_WORKER_START_FAILED')));
        return;
      }
      const line = output.split('\n')[0];
      if (!output.includes('\n')) return;
      if (line.startsWith('ACTIVE_EVENT_READY ')) {
        finish(() => {
          child.stdio[4].destroy();
          child.unref();
          resolveReady(line.slice('ACTIVE_EVENT_READY '.length).trim());
        });
      } else {
        finish(() => rejectReady(Error('ACTIVE_WORKER_START_FAILED')));
      }
    });
    child.once('exit', () => finish(() => rejectReady(Error('ACTIVE_WORKER_START_FAILED'))));
    child.stdin.on('error', () => {});
    child.stdio[3].on('error', () => {});
    child.stdio[4].on('error', () => {});
    child.stdio[3].end(payloadRaw);
    child.stdin.end(entry);
  });
}

export async function activateEventSession(name, id, payloadRaw, hooks = {}) {
  takeLocalMetadataToken();
  verifyRuntimeBoundaryStrict(hooks.verifyBoundary);
  requireManualDisarmContext(name, id);
  assertContext(name, id);
  const parsed = await parseEventActivationPayload(payloadRaw, name, id,
    { now: hooks.now, allowLoopback: hooks.allowLoopback });
  const { workerUrl, lifecycleUrl } = hooks;
  if (!hooks.spawnDaemon && (typeof workerUrl !== 'string' || !workerUrl.startsWith('data:') ||
      typeof lifecycleUrl !== 'string' || !lifecycleUrl.startsWith('data:'))) {
    deny('ACTIVE_EVENT_INPUT_DENIED');
  }
  const generation = await (hooks.spawnDaemon
    ? hooks.spawnDaemon({ workerUrl, lifecycleUrl, name, id, payloadRaw, expected: parsed.expected })
    : spawnDetachedEventDaemon({ workerUrl, lifecycleUrl, name, id, payloadRaw }));
  if (generation !== parsed.expected.generation) deny('ACTIVE_WORKER_START_FAILED');
  console.log(`ACTIVE_EVENT_ACTIVATED: generation=${generation} pr=${parsed.expected.pr}`);
  return generation;
}

export async function runEventDaemon(name, id, payloadRaw, hooks = {}) {
  takeLocalMetadataToken();
  verifyRuntimeBoundaryStrict(hooks.verifyBoundary);
  assertContext(name, id);
  const proc = (hooks.readStat ?? processStat)(process.pid);
  if (!proc || proc.group !== process.pid || proc.session !== process.pid || ['Z', 'X'].includes(proc.state)) {
    deny('ACTIVE_WORKER_START_FAILED');
  }
  const parsed = await parseEventActivationPayload(payloadRaw, name, id,
    { now: hooks.now, allowLoopback: hooks.allowLoopback });
  const { admission, relayOrigin, publicKey, expected } = parsed;
  let token = parsed.metadataToken;
  parsed.metadataToken = '';
  const read = (hooks.createReader ?? createScopedMetadataReader)(token);
  token = '';
  const lock = hooks.lock ?? eventLifecycleLock;
  await lock(async () => {
    if ((hooks.pending ?? readPendingRefresh)()) deny('ACTIVE_INTERRUPTED_REFRESH');
    if ((hooks.readSession ?? readSession)()) deny('ACTIVE_GENERATION_CHANGED');
    (hooks.verifyCheckout ?? (() => {
      exactCheckout(expected.head);
      requireCompleteDependencies();
    }))();
    const metro = (hooks.verifyMetro ?? (() => {
      const snapshot = readManagedRecordSnapshot(join(STATE, 'metro.json'));
      if (!snapshot) deny('ACTIVE_SUPERVISED_METRO_REQUIRED');
      return requireSupervisedPreviewListenerNow(snapshot.record);
    }))();
    const sessionRecord = {
      generation: expected.generation, boot: (hooks.boot ?? bootIdentity)(),
      name, id, pr: expected.pr, branch: expected.branch, platform: expected.platform,
      head: expected.head, base: expected.base, mergeBase: expected.mergeBase,
      workerPid: process.pid, workerTicks: proc.startTicks, metro,
    };
    (hooks.writeSession ?? (value => writeSession(RECORD, value)))(sessionRecord);
  }, hooks.startupSignal);
  const binding = (hooks.createBinding ?? createActiveEventReceiverBinding)(read);
  const openLifecycle = hooks.openLifecycle;
  if (typeof openLifecycle !== 'function') deny('ACTIVE_EVENT_INPUT_DENIED');
  const shutdown = new AbortController();
  const stop = () => shutdown.abort();
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
  const notify = hooks.notify ?? (msg => {
    try { writeFileSync(4, msg); closeSync(4); } catch { /* ignore */ }
  });
  try {
    const receiver = await openLifecycle(binding, {
      relayOrigin, admission, publicKey, signal: shutdown.signal,
      ...(hooks.handshakeSignal ? { handshakeSignal: hooks.handshakeSignal } : {}),
    });
    const readyState = await receiver.ready;
    if (readyState?.status !== 'ready') {
      notify('ACTIVE_EVENT_FAILED ' + (readyState?.reason ?? 'rejected') + '\n');
      await receiver.done;
      deny('ACTIVE_WORKER_START_FAILED');
    }
    notify('ACTIVE_EVENT_READY ' + expected.generation + '\n');
    await receiver.done;
  } finally {
    process.off('SIGTERM', stop);
    process.off('SIGINT', stop);
  }
}

export async function control(args, hooks = {}) {
  if (process.argv[1] !== '-' || !import.meta.url.startsWith('data:')) deny('ACTIVE_TRUSTED_STREAM_REQUIRED');
  const [mode, name, id, ...rest] = args;
  if (mode === 'disarm' && rest.length === 0) {
    takeLocalMetadataToken();
    requireManualDisarmContext(name, id);
    let prior = null;
    await withStartupLock(STATE, async () => {
      prior = readSession();
      revoke();
      if (recoverInterruptedRefresh(PENDING, name, id)) {
        console.log(INTERRUPTED_REFRESH_RECOVERED);
      }
    }, 240);
    await settlePriorEventController(prior);
    console.log('ACTIVE_SESSION_DISARMED');
  } else if (mode === 'activate') deny('ACTIVE_POLLING_DISABLED');
  else if (mode === 'activate-event' && rest.length === 0) {
    await activateEventSession(name, id, hooks.readPayload ? hooks.readPayload() : readActivationPayloadFd(), hooks);
  } else if (mode === 'daemon-event' && rest.length === 0) {
    await runEventDaemon(name, id, hooks.readPayload ? hooks.readPayload() : readActivationPayloadFd(), hooks);
  } else deny('ACTIVE_CONTROL_DENIED');
}
