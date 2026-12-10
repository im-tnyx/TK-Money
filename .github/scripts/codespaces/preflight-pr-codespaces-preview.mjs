// Stream this trusted-main code over Codespaces SSH. It never loads a PR script.
import { closeSync, constants, fstatSync, openSync, readFileSync, readlinkSync, lstatSync, readdirSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';

const root = '/workspaces/TK-Money';
const recordPath = join(homedir(), '.cache', 'tk-money-expo-preview', 'metro.json');

export function isMobileCommand(command) {
  return /(?:^|[\s/])npm(?:-cli)?(?:\.js)?\s+run\s+mobile(?:\s|$)/.test(command);
}

function ownedProcessIdentity(record, proc, projectRoot) {
  return Number.isSafeInteger(record?.pid) && record.pid > 1
    && typeof record.startTicks === 'string' && /^[0-9]+$/.test(record.startTicks)
    && record.startTicks === proc?.startTicks
    && proc.cwd === projectRoot;
}

export function ownedMetro(record, proc, projectRoot = root) {
  return ownedProcessIdentity(record, proc, projectRoot) && isMobileCommand(proc.command);
}

export function preflightDecision(recordPresent, record, proc, portFree, listener = 'EMPTY', manual = false) {
  if (recordPresent) {
    if (!ownedMetro(record, proc)) throw Error('Managed Metro ownership is uncertain.');
    if (!['EMPTY', 'OWNED'].includes(listener)) throw Error('Metro listener ownership is uncertain.');
    return 'OWNED_METRO';
  }
  if (!portFree) {
    if (manual) return 'FOREIGN_PORT';
    throw Error('Metro port is occupied without a managed ownership record.');
  }
  return 'EMPTY_PORT';
}

function statFields(stat) {
  const end = stat.lastIndexOf(')');
  if (end < 0) throw Error('Invalid Linux process stat.');
  const fields = stat.slice(end + 1).trim().split(/\s+/);
  return { state: fields[0], group: Number(fields[2]), session: Number(fields[3]), startTicks: fields[19] };
}

const gone = (error) => ['ENOENT', 'ESRCH'].includes(error.code);
const live = (proc) => proc && !['Z', 'X'].includes(proc.state);
const race = () => Object.assign(Error('OWNERSHIP_RACE: Metro identity or listener changed while being checked.'), { code: 'OWNERSHIP_RACE' });

export function processStat(pid) {
  try {
    return statFields(readFileSync(`/proc/${pid}/stat`, 'utf8'));
  } catch (error) {
    if (gone(error)) return null;
    throw Error('PROCESS_UNREADABLE: Cannot inspect Linux process identity.');
  }
}

export function processIdentity(pid) {
  const before = processStat(pid);
  if (!live(before)) return null;
  try {
    const proc = {
      ...before,
      pid,
      cwd: resolve(readlinkSync(`/proc/${pid}/cwd`)),
      command: readFileSync(`/proc/${pid}/cmdline`, 'utf8').replaceAll('\0', ' ').trim(),
      uid: lstatSync(`/proc/${pid}`).uid,
    };
    const after = processStat(pid);
    if (after && after.startTicks !== before.startTicks) {
      throw Object.assign(Error('PID_REUSED: PID changed while reading Metro identity.'), { code: 'PID_REUSED' });
    }
    if (!live(after) || after.group !== before.group || after.session !== before.session) throw race();
    return proc;
  } catch (error) {
    if (gone(error)) throw race();
    if (['OWNERSHIP_RACE', 'PID_REUSED'].includes(error.code)) throw error;
    throw Error('PROCESS_UNREADABLE: Cannot inspect managed Metro command, directory or user.');
  }
}

export function metroGroup(pid) {
  const group = new Map();
  for (const entry of readdirSync('/proc')) {
    if (!/^[1-9][0-9]*$/.test(entry)) continue;
    const proc = processStat(entry);
    if (live(proc) && proc.group === pid && proc.session === pid) group.set(Number(entry), proc.startTicks);
  }
  return group;
}

// Command settlement only: a child may create a different process group
// within the detached session. Do not reuse Metro's narrower signaling
// membership predicate and never signal the processes discovered here.
function commandSessionHasLiveMember(session) {
  for (const entry of readdirSync('/proc')) {
    if (!/^[1-9][0-9]*$/.test(entry)) continue;
    const proc = processStat(entry);
    if (live(proc) && proc.session === session) return true;
  }
  return false;
}

// Linux-only, one spawned command at a time under the caller's lifecycle
// lock. Cancellation is cooperative: do not kill a mutation on Stop. Keep
// waiting for actual close (not just exit or a rejected AbortSignal). The
// existing command deadline requests SIGTERM on this spawned child only.
// No PID lookup or group-wide signal; a survivor means uncertain settlement.
export async function runSettledPreviewCommand(file, args, {
  cwd, env = process.env, timeout = 30_000, maxBuffer = 16 * 1024 * 1024,
  checkpoint, capture = true, stdinFd,
} = {}) {
  if (process.platform !== 'linux' || typeof checkpoint !== 'function' ||
      typeof file !== 'string' || !Array.isArray(args) ||
      (stdinFd !== undefined && (!Number.isSafeInteger(stdinFd) || stdinFd < 3)) ||
      !Number.isSafeInteger(timeout) || timeout < 1 || timeout > 600_000 ||
      !Number.isSafeInteger(maxBuffer) || maxBuffer < 1 || maxBuffer > 16 * 1024 * 1024) {
    throw Error('ACTIVE_COMMAND_INPUT_DENIED');
  }
  await checkpoint();
  const outcome = await new Promise(resolve => {
    let child;
    try {
      child = spawn(file, args, {
        cwd, env, detached: true, shell: false,
        stdio: [stdinFd ?? 'ignore', capture ? 'pipe' : 'ignore', 'ignore'],
      });
    } catch { resolve({ failure: 'ACTIVE_COMMAND_SPAWN_FAILED' }); return; }
    let failure, exited = false, bytes = 0;
    const chunks = [];
    const terminate = code => {
      failure ??= code;
      if (!exited && child.exitCode === null && child.signalCode === null) {
        // Node owns the ChildProcess handle. Never signal a discovered PID
        // or a negative group ID, and never escalate on cancellation.
        try { child.kill('SIGTERM'); } catch { /* settlement still required */ }
      }
    };
    const deadline = setTimeout(() => terminate('ACTIVE_COMMAND_TIMEOUT'), timeout);
    child.once('error', () => { failure ??= 'ACTIVE_COMMAND_SPAWN_FAILED'; });
    child.once('exit', () => { exited = true; });
    child.stdout?.on('data', chunk => {
      if (failure) return; // continue draining without retaining output
      bytes += chunk.length;
      if (bytes > maxBuffer) terminate('ACTIVE_COMMAND_OUTPUT_LIMIT');
      else chunks.push(chunk);
    });
    child.stdout?.on('error', () => terminate('ACTIVE_COMMAND_OUTPUT_FAILED'));
    child.once('close', (code, signal) => {
      clearTimeout(deadline);
      // Direct-child close alone does not prove the process tree settled.
      // Check all groups in its original detached session. Do not kill
      // or adopt them. A descendant that creates another session can
      // still escape this observational check.
      try {
        if (child.pid && commandSessionHasLiveMember(child.pid)) failure = 'ACTIVE_COMMAND_UNSETTLED';
      } catch { failure = 'ACTIVE_COMMAND_UNSETTLED'; }
      if (!failure && (code !== 0 || signal)) failure = 'ACTIVE_COMMAND_EXIT_FAILED';
      resolve({ failure, output: failure ? null : Buffer.concat(chunks) });
    });
  });
  // Preserve observed uncertainty even when Stop arrived concurrently:
  // the controller must retain (or create) durable recovery evidence.
  if (outcome.failure === 'ACTIVE_COMMAND_UNSETTLED') throw Error(outcome.failure);
  // An abort/stale fence is never classified as a retryable public fetch.
  // No next command or success is allowed before this barrier.
  await checkpoint();
  if (outcome.failure) throw Error(outcome.failure);
  return outcome.output;
}

export async function retryOwnership(check, { attempts = 5, pause = wait, checkpoint } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    if (checkpoint) await checkpoint();
    let result;
    try { result = await check(); }
    catch (error) {
      if (error.code !== 'OWNERSHIP_RACE' || attempt >= attempts) throw error;
      if (checkpoint) await checkpoint();
      await pause(Math.min(100 * 2 ** (attempt - 1), 500));
      continue;
    }
    if (checkpoint) await checkpoint();
    return result;
  }
}

export function listenerState(inodes, ownedInodes) {
  if (inodes.size === 0) return 'EMPTY';
  if (inodes.size === 1 && ownedInodes.has([...inodes][0])) return 'OWNED';
  return 'FOREIGN';
}

export function listeners(port = 8081) {
  if (!Number.isSafeInteger(port) || port < 8081 || port > 8085) throw Error('Unsupported Metro port.');
  const suffix = ':' + port.toString(16).toUpperCase().padStart(4, '0');
  const inodes = new Set();
  for (const name of ['tcp', 'tcp6']) {
    const rows = readFileSync(`/proc/net/${name}`, 'utf8').trim().split('\n').slice(1);
    for (const row of rows) {
      const fields = row.trim().split(/\s+/);
      if (fields[1]?.endsWith(suffix) && fields[3] === '0A') {
        if (!/^[1-9][0-9]*$/.test(fields[9])) throw Error('Unverifiable Metro listener.');
        inodes.add(fields[9]);
      }
    }
  }
  return inodes;
}

export function groupListener(port, group, groupId) {
  const before = listeners(port);
  const owned = new Set();
  if (before.size) {
    for (const [pid, ticks] of group) {
      const dir = `/proc/${pid}`;
      try {
        const sockets = [];
        for (const fd of readdirSync(`${dir}/fd`)) {
          try {
            const match = /^socket:\[([0-9]+)\]$/.exec(readlinkSync(`${dir}/fd/${fd}`));
            if (match) sockets.push(match[1]);
          } catch (error) {
            if (!gone(error)) throw error;
          }
        }
        const after = processStat(pid);
        if (live(after) && after.startTicks === ticks && after.group === groupId && after.session === groupId) {
          for (const inode of sockets) owned.add(inode);
        }
      } catch (error) {
        if (!gone(error)) throw Error('LISTENER_UNREADABLE: Cannot inspect a managed Metro socket.');
      }
    }
  }
  const current = listeners(port);
  if (current.size !== before.size || [...current].some((inode) => !before.has(inode))) throw race();
  return listenerState(current, owned);
}

export function classifyRecord(record, leader, group, listener, projectRoot = root, uid = process.getuid()) {
  if (leader && leader.startTicks !== record.startTicks) {
    throw Error('PID_REUSED: Managed Metro PID now identifies another process. Inspect the private preview state.');
  }
  if (!leader) {
    if (group.size || listener !== 'EMPTY') {
      throw Error('STALE_STATE_OCCUPIED: Managed Metro leader is gone but its group or port remains occupied. Inspect the dedicated Codespace.');
    }
    return 'STALE_RECORD';
  }
  if (!live(leader)) throw Error('PID_PRESENT: Managed Metro PID has not exited from the process table.');
  if (!ownedProcessIdentity(record, leader, projectRoot) || leader.group !== record.pid ||
      leader.session !== record.pid || leader.uid !== uid) {
    throw Error('OWNERSHIP_UNKNOWN: Managed Metro user, directory, group or session could not be verified.');
  }
  if (listener === 'FOREIGN') {
    throw Error('FOREIGN_LISTENER: Metro port ownership could not be verified. Inspect the port in the dedicated Codespace.');
  }
  if (!isMobileCommand(leader.command)) {
    // Keep this a hard denial for preflight, stop, reuse and active refresh.
    // Only the starter that just spawned this exact child may resample it.
    throw Object.assign(Error('OWNERSHIP_UNKNOWN: Managed Metro command could not be verified.'), {
      code: 'OWNERSHIP_COMMAND_UNKNOWN',
    });
  }
  return 'OWNED_METRO';
}

export function inspectManagedMetro(record, projectRoot = root) {
  const stat = processStat(record.pid);
  if (stat && record.bootId && record.bootId !== currentBootId()) {
    throw Error('PID_REUSED: Previous-boot Metro PID is present in the current process table.');
  }
  if (stat && stat.startTicks !== record.startTicks) {
    throw Error('PID_REUSED: Managed Metro PID now identifies another process.');
  }
  const leader = live(stat) ? processIdentity(record.pid) : stat;
  const group = metroGroup(record.pid);
  if (live(leader) && leader.group === record.pid && leader.session === record.pid &&
      group.get(record.pid) !== leader.startTicks) throw race();
  const port = record.port ?? 8081;
  const listener = groupListener(port, group, record.pid);
  const after = processStat(record.pid);
  if (after && after.startTicks !== record.startTicks) throw Error('PID_REUSED: Metro PID changed during inspection.');
  if (after?.startTicks !== stat?.startTicks || Boolean(live(after)) !== Boolean(live(stat))) throw race();
  if (listener === 'FOREIGN' && live(leader)) {
    const latest = metroGroup(record.pid);
    if (latest.size !== group.size || [...latest].some(([pid, ticks]) => group.get(pid) !== ticks)) throw race();
  }
  return { state: classifyRecord(record, leader, group, listener, projectRoot), listener, group };
}

export function managedListener(record, projectRoot = root) {
  const current = inspectManagedMetro(record, projectRoot);
  if (current.state !== 'OWNED_METRO') throw Error('METRO_EXITED: Managed Metro exited before listener verification.');
  return current.listener;
}

export function currentBootId() {
  return readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim();
}

async function freePort(port = 8081) {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once('error', (error) => error.code === 'EADDRINUSE' ? done(false) : fail(error));
    server.listen(port, '127.0.0.1', () => server.close((error) => error ? fail(error) : done(true)));
  });
}

function recordStamp(stat) {
  return [stat.dev, stat.ino, stat.size, stat.uid, stat.mode, stat.mtimeNs, stat.ctimeNs].join(':');
}

export function readManagedRecordSnapshot(recordPath) {
  if (process.platform !== 'linux') throw Error('Linux Codespace required.');
  try {
    const initial = lstatSync(recordPath, { bigint: true, throwIfNoEntry: false });
    if (!initial) return null;
    if (!initial.isFile()) throw Error('RECORD_UNSAFE: Managed Metro record must be a private regular file.');
    const fd = openSync(recordPath, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stat = fstatSync(fd, { bigint: true });
      if (!stat.isFile() || stat.uid !== BigInt(process.getuid()) || (stat.mode & 0o077n) !== 0n ||
          stat.size > 4096n) {
        throw Error('RECORD_UNSAFE: Managed Metro record must be a private regular file.');
      }
      const stamp = recordStamp(stat);
      const raw = readFileSync(fd, 'utf8');
      if (recordStamp(initial) !== stamp ||
          recordStamp(lstatSync(recordPath, { bigint: true })) !== stamp) {
        throw Error('RECORD_CHANGED: Managed Metro record changed while being read.');
      }
      const record = JSON.parse(raw);
      const port = record?.port ?? 8081;
      if (!Number.isSafeInteger(record?.pid) || record.pid <= 1 || !/^[0-9]+$/.test(record.startTicks) ||
          typeof record.startTicks !== 'string' || !Number.isSafeInteger(port) || port < 8081 || port > 8085 ||
          (record.bootId !== undefined && !/^[0-9a-f-]{36}$/.test(record.bootId))) {
        throw Error('RECORD_INVALID: Managed Metro record has an unsupported PID, identity or port.');
      }
      return { record, stamp, raw };
    } finally { closeSync(fd); }
  } catch (error) {
    if (error.code === 'ENOENT') throw Error('RECORD_CHANGED: Managed Metro record disappeared while being read.');
    if (error instanceof SyntaxError) throw Error('RECORD_INVALID: Managed Metro record is malformed. Inspect the private preview state.');
    if (error.code) throw Error('RECORD_UNREADABLE: Cannot read the private managed Metro record.');
    throw error;
  }
}

export function readManagedRecord(recordPath) {
  return readManagedRecordSnapshot(recordPath)?.record ?? null;
}

export async function requirePreviewListener(expected, checkpoint) {
  if (checkpoint) await checkpoint();
  const record = readManagedRecord(recordPath);
  if (!record || await retryOwnership(() => managedListener(record), { checkpoint }) !== 'OWNED') {
    throw Error('Metro listener ownership is uncertain.');
  }
  const { pid, startTicks, bootId, port = 8081 } = record;
  if (expected && (expected.pid !== pid || expected.startTicks !== startTicks ||
      expected.bootId !== bootId || expected.port !== port)) {
    throw Error('Managed Metro instance changed during source verification.');
  }
  return { pid, startTicks, bootId, port };
}

async function main() {
  const manual = process.argv.includes('--manual');
  const record = readManagedRecord(recordPath);
  if (!record) {
    const portFree = await freePort() && listeners().size === 0;
    console.log(preflightDecision(false, null, null, portFree, 'EMPTY', manual));
    return;
  }
  const { state } = await retryOwnership(() => inspectManagedMetro(record));
  if (state === 'STALE_RECORD' && !manual) {
    throw Error('STALE_RECORD: Run Live Expo Go Preview manually to recover the exited managed Metro.');
  }
  console.log(state);
}

if (process.argv[1] === '-' && !import.meta.url.startsWith('data:')) {
  main().catch((error) => { console.error(`Trusted preview preflight: ${error.message}`); process.exitCode = 1; });
}
