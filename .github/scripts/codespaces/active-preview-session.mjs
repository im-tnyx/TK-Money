// This program is packed from the reviewed infrastructure revision, never
// loaded from the selected PR. It has no Codespaces lifecycle API or SSH.
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { constants, closeSync, fstatSync, ftruncateSync, lstatSync, mkdtempSync,
  openSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { TextDecoder } from 'node:util';
import { currentBootId, processStat, requirePreviewListener } from './preflight-pr-codespaces-preview.mjs';
import { requireGitLfs, syncSelected, withStartupLock } from '../../../scripts/codespaces/start-codespace-expo.mjs';
import { selectOwnerPreview } from './authorize-codespaces-preview.mjs';
import { verifyServedSource } from './verify-codespace-served-source.mjs';

const ROOT = '/workspaces/TK-Money';
const REPO = 'im-tnyx/TK-Money';
const PUBLIC_REMOTE = 'https://github.com/' + REPO;
const STATE = join(homedir(), '.cache', 'tk-money-expo-preview');
const RECORD = join(STATE, 'active-preview.json');
const PROGRAM = join(STATE, 'active-preview-worker.mjs');
const LOG = join(STATE, 'active-refresh.log');
const SHA = /^[0-9a-f]{40}$/;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const POSITIVE = /^[1-9][0-9]*$/;
const TICKS = /^[0-9]+$/;
const OWNER = 'im-tnyx';
const OWNER_ID = 271889561;
const REPO_ID = 1475367706;
const EDITING = 'automatic-orbit-jjxwq55wqr5gcj7gj';
const ALLOWED = /^(?:(?:src|assets|tests|docs|\.ai)\/.+|README\.md|DESIGN\.md|CHANGELOG\.md)$/u;
export const POLL_MS = 90_000;
const MAX_READ_FAILURES = 4;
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

export function takeLocalMetadataToken(env = process.env) {
  const token = env.GITHUB_TOKEN;
  for (const key of CREDENTIAL_KEYS) delete env[key];
  return token;
}
class SourceMoved extends Error {}
const deny = code => { throw Error(code); };
const positive = value => typeof value === 'string' && POSITIVE.test(value) && Number.isSafeInteger(Number(value));
const validName = value => typeof value === 'string' && value.length <= 128 &&
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value !== EDITING;
const validSha = value => typeof value === 'string' && SHA.test(value);
const validPlatform = value => ['all', 'android', 'ios'].includes(value);
const validPid = value => Number.isSafeInteger(value) && value > 1;
const validTicks = value => typeof value === 'string' && TICKS.test(value);
const repoMatches = value => value?.id === REPO_ID && value.full_name === REPO;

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

// Existing session-scoped Codespaces credential, held in trusted memory.
// No token on disk, in argv, or in worker/Metro child environments.
// It may have repository write scope: this client permits only fixed GET
// routes, not a permission reduction or isolation from arbitrary same-UID code.
export function createMetadataReader(token, request = fetch, clock = Date.now) {
  requireLocalMetadataToken(token);
  return async function metadataGet(path) {
    const url = publicApiUrl(path);
    let response;
    try {
      response = await request(url, {
        method: 'GET', redirect: 'error', cache: 'no-store',
        signal: AbortSignal.timeout(20_000),
        headers: { accept: 'application/vnd.github+json', authorization: 'Bearer ' + token,
          'user-agent': 'TK-Money-active-preview', 'x-github-api-version': '2022-11-28' },
      });
    } catch { throw new MetadataReadError('ACTIVE_METADATA_NETWORK_FAILED'); }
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
        size += chunk.length;
        if (size > 16 * 1024 * 1024) deny('ACTIVE_METADATA_BODY_LIMIT');
        chunks.push(chunk);
      }
    } catch (error) {
      if (error.message === 'ACTIVE_METADATA_BODY_LIMIT') throw error;
      throw new MetadataReadError('ACTIVE_METADATA_NETWORK_FAILED');
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { deny('ACTIVE_METADATA_JSON_DENIED'); }
  };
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
  return selectOwnerPreview(number, () => snapshots.shift());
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

export function requireSourceDiff(diff, tree) {
  const safePath = path => ALLOWED.test(path) && !/[\r\n]/.test(path) &&
    path.split('/').every(part => part && part !== '.' && part !== '..');
  if (typeof diff !== 'string' || (diff && !diff.endsWith('\0')) ||
      diff.split('\0').filter(Boolean).some(path => !safePath(path)) ||
      typeof tree !== 'string' || !tree.endsWith('\0') ||
      tree.split('\0').slice(0, -1).some(entry => !/^100(?:644|755) blob [0-9a-f]{40}\t[^\0]+$/u.test(entry))) {
    deny('ACTIVE_SOURCE_SCOPE_DENIED');
  }
}

// Public network fetch is isolated from the Codespace's local Git config,
// credential helpers, URL rewrites and the owner's existing GitHub login.
// Only a verified local Git object import reaches the managed worktree.
function prepareSource(session, selected) {
  const temp = mkdtempSync(join(tmpdir(), 'tk-active-public-git-'));
  const env = publicGitEnvironment();
  // A private HOME also excludes a potential owner .netrc or XDG config.
  const publicEnv = { ...env, HOME: temp, XDG_CONFIG_HOME: temp };
  const run = (...args) => git(temp, args, { env: publicEnv, timeout: 120_000 });
  try {
    run('init', '--bare', '--template=', '.');
    run('-c', 'credential.helper=', '-c', 'http.followRedirects=false',
      '-c', 'fetch.fsckObjects=true', 'fetch', '--no-tags', '--no-recurse-submodules',
      '--no-auto-maintenance', PUBLIC_REMOTE,
      'refs/pull/' + session.pr + '/head:refs/tk-preview/selected');
    if (run('rev-parse', 'refs/tk-preview/selected^{commit}').trim() !== selected.head) throw new SourceMoved();
    const inventory = run('count-objects', '-v');
    const size = /^size: ([0-9]+)$/m.exec(inventory);
    const packed = /^size-pack: ([0-9]+)$/m.exec(inventory);
    if (!size || !packed || Number(size[1]) + Number(packed[1]) > 131072) deny('ACTIVE_FETCH_SIZE_DENIED');
    // Only the local private repository is an allowed transport for import.
    if (git(ROOT, ['ls-remote', '--get-url', temp], { env }).trim() !== temp) deny('ACTIVE_IMPORT_REMOTE_DENIED');
    git(ROOT, ['-c', 'protocol.allow=never', '-c', 'protocol.file.allow=always',
      '-c', 'fetch.fsckObjects=true', 'fetch', '--no-tags', '--no-recurse-submodules',
      '--no-auto-maintenance', temp, 'refs/tk-preview/selected'], { env, timeout: 120_000 });
    if (git(ROOT, ['rev-parse', 'FETCH_HEAD^{commit}']).trim() !== selected.head) deny('ACTIVE_FETCH_SHA_DENIED');
    git(ROOT, ['merge-base', '--is-ancestor', selected.mergeBase, selected.head]);
    requireSourceDiff(git(ROOT, ['diff', '--no-ext-diff', '--no-textconv', '--no-renames',
      '--name-only', '-z', session.head, selected.head, '--']),
    git(ROOT, ['ls-tree', '-r', '-z', selected.head]));
  } finally { rmSync(temp, { recursive: true, force: true }); }
}

function assertContext(name, id) {
  if (process.platform !== 'linux' || process.env.CODESPACES !== 'true' ||
      process.env.CODESPACE_NAME !== name || !validName(name) || !positive(id) ||
      realpathSync(ROOT) !== ROOT) deny('ACTIVE_CODESPACE_CONTEXT_DENIED');
}

function bootIdentity() {
  const host = currentBootId(), init = processStat(1)?.startTicks;
  if (!UUID.test(host) || !validTicks(init)) deny('ACTIVE_BOOT_DENIED');
  return host + ':' + init;
}

function exactCheckout(head) {
  const origin = git(ROOT, ['remote', 'get-url', 'origin']).trim().replace(/\.git$/, '');
  if (![PUBLIC_REMOTE, 'git@github.com:' + REPO, 'ssh://git@github.com/' + REPO].includes(origin) ||
      git(ROOT, ['rev-parse', 'HEAD']).trim() !== head ||
      git(ROOT, ['branch', '--show-current']).trim() ||
      git(ROOT, ['status', '--porcelain=v1', '--untracked-files=normal']) !== '') {
    deny('ACTIVE_WORKTREE_DENIED');
  }
}

function validMetro(value) {
  return value && validPid(value.pid) && validTicks(value.startTicks) &&
    UUID.test(value.bootId ?? '') && Number.isSafeInteger(value.port) && value.port >= 8081 && value.port <= 8085;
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
export function readSession(path = RECORD) {
  const initial = lstatSync(path, { throwIfNoEntry: false });
  if (!initial) return null;
  privateFile(initial, 8192);
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    privateFile(stat, 8192);
    if (stat.dev !== initial.dev || stat.ino !== initial.ino) deny('ACTIVE_STATE_CHANGED');
    const value = JSON.parse(readFileSync(fd, 'utf8'));
    if (!validSession(value)) deny('ACTIVE_STATE_INVALID');
    return value;
  } finally { closeSync(fd); }
}

function writePrivate(path, data) {
  const initial = lstatSync(path, { throwIfNoEntry: false });
  if (initial) privateFile(initial);
  const temp = path + '.' + randomUUID();
  try {
    writeFileSync(temp, data, { mode: 0o600, flag: 'wx' });
    renameSync(temp, path);
  } finally { rmSync(temp, { force: true }); }
}

export function writeSession(path, value) {
  if (!validSession(value)) deny('ACTIVE_STATE_INVALID');
  writePrivate(path, JSON.stringify(value) + '\n');
}

function revoke() {
  // Refuse symlinks/foreign files rather than removing an unknown path.
  if (readSession()) rmSync(RECORD);
}

async function requireLocal(session) {
  assertContext(session.name, session.id);
  if (bootIdentity() !== session.boot) deny('ACTIVE_BOOT_CHANGED');
  exactCheckout(session.head);
  requireGitLfs(ROOT);
  await requirePreviewListener(session.metro);
}

// One cycle runs under the same lifecycle lock as the managed Metro starter.
// It reads only the active PR, not arbitrary push payloads or branch names.
export async function refreshActiveRevision(session, ops) {
  await ops.requireLocal(session);
  const captured = await ops.read('pulls/' + session.pr);
  if (!eligibleActivePR(captured, session.pr, session.branch)) return { kind: 'revoke' };
  if (sameTuple(captured, session)) return { kind: 'unchanged' };
  let selected;
  try { selected = await ops.select(captured, session); }
  catch (error) {
    if (error instanceof SourceMoved) return { kind: 'retry' };
    throw error;
  }
  if (!selected) return { kind: 'revoke' };
  if (selected.head === session.head) {
    // The base changed without a source revision. Revalidate policy but do
    // not mutate the checkout or restart a healthy tunnel.
    return { kind: 'updated', session: { ...session, base: selected.base, mergeBase: selected.mergeBase } };
  }
  try { await ops.prepare(session, selected); }
  catch (error) {
    if (error instanceof SourceMoved) return { kind: 'retry' };
    throw error;
  }
  const current = await ops.read('pulls/' + session.pr);
  if (!eligibleActivePR(current, session.pr, session.branch)) return { kind: 'revoke' };
  if (!sameTuple(current, selected)) return { kind: 'retry' };
  await ops.requireLocal(session);
  await ops.sync(session.head, selected.head);
  const metro = await ops.verify(selected, session.platform);
  return { kind: 'refreshed', session: { ...session, head: selected.head, base: selected.base,
    mergeBase: selected.mergeBase, metro } };
}

export async function runSessionCycle(generation, identity, io, ops) {
  const session = io.read();
  if (!session || session.generation !== generation || session.workerPid !== identity.pid ||
      session.workerTicks !== identity.ticks || session.boot !== identity.boot) return 'inactive';
  const result = await refreshActiveRevision(session, ops);
  if (result.kind === 'revoke') {
    io.revoke();
    return 'revoked';
  }
  if (result.session) io.write(result.session);
  return result.kind;
}

const operations = read => ({
  requireLocal, read, select: (captured, session) => selectSnapshot(captured, session, read),
  prepare: prepareSource,
  sync: (before, target) => syncSelected(before, target, false, true),
  verify: async (selected, platform) => {
    // Metro's file watcher may need a short bounded interval after checkout.
    await wait(1500);
    const metro = await requirePreviewListener();
    exactCheckout(selected.head);
    await verifyServedSource(selected.head, platform, selected.mergeBase);
    await requirePreviewListener(metro);
    exactCheckout(selected.head);
    return metro;
  },
});

export function requireWorkerReady(ack, generation, boot, pid, proc) {
  if (!ack || ack.generation !== generation || ack.pid !== pid || ack.boot !== boot ||
      !validTicks(ack.ticks) || !proc || proc.startTicks !== ack.ticks ||
      proc.group !== pid || proc.session !== pid || ['Z', 'X'].includes(proc.state)) {
    deny('ACTIVE_WORKER_START_FAILED');
  }
  return ack.ticks;
}

export async function runWorker(args) {
  const [generation] = args;
  if (args.length !== 1 || !UUID.test(generation ?? '') ||
      typeof process.send !== 'function' || !process.connected) deny('ACTIVE_WORKER_INPUT_DENIED');
  const identity = { pid: process.pid, ticks: processStat(process.pid)?.startTicks, boot: bootIdentity() };
  // One-time parent/child IPC; the detached program and environment
  // contain no credential and cannot authenticate independently.
  const [message] = await once(process, 'message', { signal: AbortSignal.timeout(15_000) });
  if (message?.generation !== generation) deny('ACTIVE_WORKER_INPUT_DENIED');
  const read = createMetadataReader(message.metadataToken);
  const ops = operations(read);
  const released = once(process, 'disconnect', { signal: AbortSignal.timeout(20_000) });
  process.send({ generation, ...identity });
  await released;
  const io = { read: readSession, write: value => writeSession(RECORD, value), revoke };
  let failures = 0, retryMs = 0;
  for (;;) {
    // Respect server reset/retry-after; do not retry before the deadline.
    await wait(Math.max(POLL_MS * Math.min(2 ** failures, 8), retryMs));
    const result = await withStartupLock(STATE, async () => {
      try {
        return await runSessionCycle(generation, identity, io, ops);
      } catch (error) {
        const current = readSession();
        if (!current || current.generation !== generation) return 'inactive';
        if (error instanceof MetadataReadError && failures + 1 < MAX_READ_FAILURES) {
          retryMs = error.retryMs;
          console.error(activeDiagnostic(error));
          return 'read-retry';
        }
        revoke();
        console.error('ACTIVE_REFRESH_REVOKED: ' + activeDiagnostic(error) + '; manually activate again.');
        return 'revoked';
      }
    }, 240);
    if (result === 'inactive' || result === 'revoked') return;
    if (result === 'read-retry') {
      failures++;
      console.error('ACTIVE_METADATA_READ_RETRY: retaining existing verified preview; bounded backoff.');
      continue;
    }
    failures = 0;
    retryMs = 0;
    if (result === 'refreshed') console.log('ACTIVE_REFRESH_PASS: exact selected PR source and platform maps verified.');
  }
}

async function activate(name, id, number, head, base, mergeBase, platform, token) {
  if (!positive(number) || !validSha(head) || !validSha(base) || !validSha(mergeBase) ||
      !validPlatform(platform)) deny('ACTIVE_INPUT_DENIED');
  assertContext(name, id);
  const read = createMetadataReader(token);
  await withStartupLock(STATE, async () => {
    revoke();
    exactCheckout(head);
    requireGitLfs(ROOT);
    const metro = await requirePreviewListener();
    const pr = await read('pulls/' + number);
    if (!eligibleActivePR(pr, number) || !sameTuple(pr, { head, base })) deny('ACTIVE_PR_MOVED');
    const generation = randomUUID();
    const boot = bootIdentity();
    // The packed module URL contains only reviewed source. The spawned
    // program never imports code through the selected worktree.
    writePrivate(PROGRAM, 'import { runWorker, activeDiagnostic } from ' + JSON.stringify(import.meta.url) +
      ';\nawait runWorker(process.argv.slice(2)).catch(error => { console.error("ACTIVE_WORKER_FAILED: " + activeDiagnostic(error)); process.exitCode = 1; });\n');
    const fd = openSync(LOG, constants.O_WRONLY | constants.O_CREAT | constants.O_NOFOLLOW |
      constants.O_NONBLOCK, 0o600);
    let child;
    try {
      privateFile(fstatSync(fd));
      ftruncateSync(fd, 0);
      child = spawn(process.execPath, [PROGRAM, generation], {
        cwd: ROOT, detached: true, env: workerEnvironment(), stdio: ['ignore', fd, fd, 'ipc'],
      });
      const [[ack]] = await Promise.all([
        once(child, 'message', { signal: AbortSignal.timeout(15_000) }),
        new Promise((resolve, reject) => child.send({ generation, metadataToken: token },
          error => error ? reject(Error('ACTIVE_WORKER_IPC_FAILED')) : resolve())),
      ]).catch(() => deny('ACTIVE_WORKER_READY_FAILED'));
      const workerTicks = requireWorkerReady(ack, generation, boot, child.pid, processStat(child.pid));
      const session = { generation, boot, name, id, pr: Number(number), branch: pr.head.ref,
        head, base, mergeBase, platform, metro, workerPid: child.pid, workerTicks };
      writeSession(RECORD, session);
      console.log('ACTIVE_SESSION_ARMED: running-only authenticated PR metadata observer; no wake capability.');
    } finally {
      // If launch fails, no generation was published; the orphan observer
      // sees inactive state and exits. Do not signal an unverified PID.
      if (child?.connected) child.disconnect();
      child?.unref();
      closeSync(fd);
    }
  }, 240);
}

export async function control(args) {
  if (process.argv[1] !== '-' || !import.meta.url.startsWith('data:')) deny('ACTIVE_TRUSTED_STREAM_REQUIRED');
  const [mode, name, id, ...rest] = args;
  const token = takeLocalMetadataToken();
  assertContext(name, id);
  if (mode === 'disarm' && rest.length === 0) {
    await withStartupLock(STATE, async () => { revoke(); }, 240);
    console.log('ACTIVE_SESSION_DISARMED');
  } else if (mode === 'activate' && rest.length === 5) await activate(name, id, ...rest, token);
  else deny('ACTIVE_CONTROL_DENIED');
}
