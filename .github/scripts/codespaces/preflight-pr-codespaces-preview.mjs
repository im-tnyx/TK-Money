// Stream this trusted-main code over Codespaces SSH. It never loads a PR script.
import { closeSync, constants, fstatSync, openSync, readFileSync, readlinkSync, lstatSync, readdirSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';

const root = '/var/lib/tk-money-preview/checkout';
const recordPath = join(homedir(), '.cache', 'tk-money-expo-preview', 'metro.json');
const streamed = process.argv[1] === '-' || import.meta.url.startsWith('data:');
const attestDir = '/run/tk-money-preview';

// The controller owns private records; Metro belongs to a distinct local UID.
// Direct file imports keep their old fixture default. Streamed Live requires
// the installed worker account and never falls back to the controller UID.
export function runtimeMetroUid(passwd = () => readFileSync('/etc/passwd', 'utf8'),
  streaming = streamed) {
  if (!streaming) return process.getuid();
  const entries = passwd().split('\n').filter(line => line.startsWith('tkpreview:'));
  const fields = entries.length === 1 ? entries[0].split(':') : [];
  const uid = Number(fields[2]);
  if (fields.length !== 7 || !Number.isSafeInteger(uid) || uid <= 0 || uid === process.getuid()) {
    throw Error('PREVIEW_WORKER_IDENTITY_DENIED');
  }
  return uid;
}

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
  return { state: fields[0], parent: Number(fields[1]), group: Number(fields[2]), session: Number(fields[3]), startTicks: fields[19] };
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

export function processUids(pid) {
  try {
    const line = readFileSync(`/proc/${pid}/status`, 'utf8').split('\n').find(value => value.startsWith('Uid:'));
    const values = line?.split(/\s+/).slice(1).map(Number);
    if (!values || values.length !== 4 || values.some(value => !Number.isSafeInteger(value) || value < 0))
      throw Error('UID_UNVERIFIABLE');
    return values;
  } catch (error) {
    if (gone(error)) return null;
    throw Error('PROCESS_UNREADABLE: Cannot inspect Linux process user.');
  }
}

export function processUid(pid) {
  const values = processUids(pid);
  if (!values) return null;
  if (values.some(value => value !== values[0]))
    throw Object.assign(Error('PROCESS_UID_TRANSITION'), { code: 'PROCESS_UID_TRANSITION' });
  return values[0];
}

export function readLaunchAttestation(pid, ticks, directory = attestDir) {
  if (!Number.isSafeInteger(pid) || pid <= 1 || !/^[0-9]+$/.test(ticks)) throw Error('ATTESTATION_DENIED');
  const dir = lstatSync(directory);
  if (!dir.isDirectory() || dir.uid !== 0 || (dir.mode & 0o022)) throw Error('ATTESTATION_UNSAFE');
  const path = join(directory, `${pid}-${ticks}.json`);
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.uid !== 0 || (stat.mode & 0o022) || stat.size > 512)
    throw Error('ATTESTATION_UNSAFE');
  const data = JSON.parse(readFileSync(path, 'utf8'));
  return validateLaunchAttestation(data, pid, ticks);
}

export function validateLaunchAttestation(data, pid, ticks,
  uid = runtimeMetroUid(), bootId = currentBootId(), projectRoot = root) {
  if (data?.pid !== pid || data.startTicks !== ticks || data.bootId !== bootId ||
      data.uid !== uid || data.root !== projectRoot ||
      !Number.isSafeInteger(data.port) || data.port < 8081 || data.port > 8085) {
    throw Error('ATTESTATION_MISMATCH');
  }
  return data;
}

export function processIdentity(pid) {
  const before = processStat(pid);
  if (!live(before)) return null;
  try {
    const attestation = streamed ? readLaunchAttestation(pid, before.startTicks) : null;
    const proc = {
      ...before,
      pid,
      cwd: attestation ? attestation.root : resolve(readlinkSync(`/proc/${pid}/cwd`)),
      command: readFileSync(`/proc/${pid}/cmdline`, 'utf8').replaceAll('\0', ' ').trim(),
      uid: streamed ? processUid(pid) : lstatSync(`/proc/${pid}`).uid,
      ...(attestation ? { attestedPort: attestation.port } : {}),
    };
    const after = processStat(pid);
    if (after && after.startTicks !== before.startTicks) {
      throw Object.assign(Error('PID_REUSED: PID changed while reading Metro identity.'), { code: 'PID_REUSED' });
    }
    if (!live(after) || after.group !== before.group || after.session !== before.session ||
        (streamed && processUid(pid) !== proc.uid)) throw race();
    return proc;
  } catch (error) {
    if (gone(error)) throw race();
    if (['OWNERSHIP_RACE', 'PID_REUSED', 'PROCESS_UID_TRANSITION'].includes(error.code)) throw error;
    throw Error('PROCESS_UNREADABLE: Cannot inspect managed Metro command, directory or user.');
  }
}

export function workerGroupExclusive(group, groupId, uid = runtimeMetroUid()) {
  for (const entry of readdirSync('/proc')) {
    if (!/^[1-9][0-9]*$/.test(entry)) continue;
    const stat = processStat(entry);
    if (!live(stat)) continue;
    const uids = processUids(entry);
    if (uids?.includes(uid) && (uids.some(value => value !== uid) ||
        stat.group !== groupId || stat.session !== groupId ||
        group.get(Number(entry)) !== stat.startTicks)) return false;
    if (group.has(Number(entry)) && (!uids || uids.some(value => value !== uid))) return false;
  }
  return group.size > 0;
}

export function requireWorkerQuiescent(uid = runtimeMetroUid()) {
  for (const entry of readdirSync('/proc')) {
    if (!/^[1-9][0-9]*$/.test(entry)) continue;
    const stat = processStat(entry);
    if (live(stat) && processUids(entry)?.includes(uid)) throw Error('WORKER_ALREADY_ACTIVE');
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

// Observation only, never a signaling target. A process can change group
// or session, so this scan alone is not process-tree custody.
export function commandSessionHasLiveMember(session) {
  for (const entry of readdirSync('/proc')) {
    if (!/^[1-9][0-9]*$/.test(entry)) continue;
    const proc = processStat(entry);
    if (live(proc) && proc.session === session) return true;
  }
  return false;
}

// A finite-command subreaper owns the child ancestry, including ordinary
// orphaned setsid/double-fork descendants. It is not a sandbox against
// same-UID code. The fixed launcher has no privilege or lifecycle API.
// FD 3 is a private result channel; FD 4 carries the existing command env.
// Neither descriptor is inherited by the command.
const COMMAND_CUSTODY = String.raw`
import ctypes, json, os, select, signal, subprocess, sys

libc = ctypes.CDLL(None, use_errno=True)
value = ctypes.c_int()
if (libc.prctl(36, 1, 0, 0, 0) != 0 or
    libc.prctl(37, ctypes.byref(value), 0, 0, 0) != 0 or value.value != 1):
    sys.exit(1)
# Check kernel support before admitting a command.
os.close(os.pidfd_open(os.getpid()))
if not hasattr(signal, "pidfd_send_signal"):
    sys.exit(1)
os.set_inheritable(3, False)
os.set_inheritable(4, False)
wake_r, wake_w = os.pipe()
os.set_inheritable(wake_r, False)
os.set_inheritable(wake_w, False)
os.set_blocking(wake_r, False)
os.set_blocking(wake_w, False)
requested = False
delivered = False
signal_failed = False
pidfd = None
child_pid = None
child_ticks = None
RESTRICTED_LAUNCHER = "/usr/local/libexec/tk-money-preview/restricted-preview"

def request_term(*_):
    global requested
    requested = True
    try:
        os.write(wake_w, b"1")
    except OSError:
        pass

def deliver_term():
    global delivered, signal_failed
    if pidfd is None or delivered:
        return
    delivered = True
    try:
        signal.pidfd_send_signal(pidfd, signal.SIGTERM)
    except ProcessLookupError:
        pass
    except PermissionError:
        # Streamed commands drop UID to tkpreview inside restricted-preview.
        # Route cross-UID SIGTERM through the root-installed identity-verified helper
        # from the main custody loop (never inside the signal handler).
        if (child_pid is not None and isinstance(child_ticks, str) and
            child_ticks.isascii() and child_ticks.isdecimal() and
            os.path.exists(RESTRICTED_LAUNCHER)):
            try:
                res = subprocess.run(
                    [RESTRICTED_LAUNCHER, "signal", str(child_pid), "SIGTERM"],
                    input=json.dumps([[child_pid, child_ticks]]).encode("ascii"),
                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                    env={"PATH": "/usr/bin:/bin", "HOME": "/nonexistent"},
                    timeout=5, check=False,
                )
                if res.returncode != 0:
                    signal_failed = True
            except (OSError, subprocess.SubprocessError):
                signal_failed = True
        else:
            signal_failed = True
    except OSError:
        signal_failed = True

signal.signal(signal.SIGTERM, request_term)
with os.fdopen(4, "rb") as channel:
    raw = channel.read(1048577)
if len(raw) > 1048576:
    sys.exit(1)
env = json.loads(raw)
del raw
if not isinstance(env, dict) or any(not isinstance(k, str) or not isinstance(v, str) for k, v in env.items()):
    sys.exit(1)

def report(message):
    os.write(3, message.encode("ascii"))
    os.close(3)

if requested:
    report("NOT_STARTED\n")
    sys.exit(0)
try:
    child = subprocess.Popen(sys.argv[1:], env=env, close_fds=True, start_new_session=True)
except OSError:
    report("SPAWN_FAILED\n")
    sys.exit(0)
del env
# Only the direct child gets a TERM. Do not signal adopted descendants.
child_pid = child.pid
try:
    pidfd = os.pidfd_open(child.pid)
except OSError:
    signal_failed = True
try:
    with open(f"/proc/{child.pid}/stat", encoding="ascii") as stat_stream:
        fields = stat_stream.read().rsplit(")", 1)[1].split()
        if len(fields) > 19:
            child_ticks = fields[19]
except OSError:
    pass
if requested:
    deliver_term()
# Hold custody until all children (including reparented descendants) are
# reaped. ECHILD, not the direct child's exit, is the settlement barrier.
adopted = False
status = None
try:
    while True:
        if requested and not delivered:
            deliver_term()
        try:
            pid, raw_status = os.waitpid(-1, os.WNOHANG)
        except ChildProcessError:
            break
        if pid == 0:
            try:
                ready, _, _ = select.select([wake_r], [], [], 0.05)
                if ready:
                    try:
                        os.read(wake_r, 64)
                    except BlockingIOError:
                        pass
            except InterruptedError:
                pass
            continue
        if pid == child.pid:
            status = os.waitstatus_to_exitcode(raw_status)
            child.returncode = status
            oldfd, pidfd = pidfd, None
            if oldfd is not None:
                os.close(oldfd)
        else:
            adopted = True
finally:
    os.close(wake_r)
    os.close(wake_w)
if status is None or signal_failed:
    sys.exit(1)
report("SETTLED %d %d %d\n" % (child.pid, status, adopted))
`;

// Linux-only. A deadline requests TERM once via the live supervisor handle;
// the supervisor forwards only to its direct child's pidfd. Stop itself
// never kills a mutation. No negative PID/group signal or KILL escalation.
// An uncooperative child may still prevent settlement indefinitely.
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
  const commandEnv = Buffer.from(JSON.stringify(Object.fromEntries(
    Object.entries(env).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]))));
  if (commandEnv.length > 1048576) throw Error('ACTIVE_COMMAND_INPUT_DENIED');
  await checkpoint();
  const outcome = await new Promise(resolve => {
    let child;
    try {
      child = spawn('/usr/bin/python3', ['-I', '-S', '-c', COMMAND_CUSTODY, file, ...args], {
        cwd, env: { PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' },
        detached: true, shell: false,
        stdio: [stdinFd ?? 'ignore', capture ? 'pipe' : 'ignore', 'ignore', 'pipe', 'pipe'],
      });
    } catch { resolve({ failure: 'ACTIVE_COMMAND_SPAWN_FAILED' }); return; }
    let failure, exited = false, bytes = 0, termRequested = false;
    let proof = '', proofInvalid = false;
    const chunks = [];
    const terminate = code => {
      failure ??= code;
      if (termRequested) return;
      termRequested = true;
      if (!exited && child.exitCode === null && child.signalCode === null) {
        try { child.kill('SIGTERM'); } catch { /* settlement still required */ }
      }
    };
    const deadline = setTimeout(() => terminate('ACTIVE_COMMAND_TIMEOUT'), timeout);
    child.once('error', () => { failure ??= 'ACTIVE_COMMAND_SPAWN_FAILED'; });
    child.once('exit', () => { exited = true; });
    child.stdio[3].on('data', chunk => {
      if (proofInvalid) return;
      proof += chunk.toString('latin1');
      if (proof.length > 128) { proofInvalid = true; proof = ''; }
    });
    child.stdio[3].on('error', () => { proofInvalid = true; });
    child.stdio[4].on('error', () => { proofInvalid = true; });
    child.stdio[4].end(commandEnv);
    child.stdout?.on('data', chunk => {
      if (failure) return;
      bytes += chunk.length;
      if (bytes > maxBuffer) terminate('ACTIVE_COMMAND_OUTPUT_LIMIT');
      else chunks.push(chunk);
    });
    child.stdout?.on('error', () => terminate('ACTIVE_COMMAND_OUTPUT_FAILED'));
    child.once('close', (code, signal) => {
      clearTimeout(deadline);
      const settled = /^SETTLED ([1-9][0-9]*) (-?[0-9]+) ([01])\n$/.exec(proof);
      // A missing/malformed proof, supervisor death or adopted descendant
      // is never success or a retryable fetch. Keep the recovery marker.
      if (!child.pid && failure === 'ACTIVE_COMMAND_SPAWN_FAILED') {
        resolve({ failure }); return;
      }
      if (proofInvalid || code !== 0 || signal ||
          (!settled && proof !== 'SPAWN_FAILED\n' && proof !== 'NOT_STARTED\n')) {
        failure = 'ACTIVE_COMMAND_UNSETTLED';
      } else if (settled) {
        const pid = Number(settled[1]), status = Number(settled[2]);
        try {
          if (!Number.isSafeInteger(pid) || pid <= 1 || !Number.isInteger(status) ||
              status < -64 || status > 255 || settled[3] === '1' ||
              commandSessionHasLiveMember(pid) || commandSessionHasLiveMember(child.pid)) {
            failure = 'ACTIVE_COMMAND_UNSETTLED';
          }
        } catch { failure = 'ACTIVE_COMMAND_UNSETTLED'; }
        if (!failure && status !== 0) failure = 'ACTIVE_COMMAND_EXIT_FAILED';
      } else if (proof === 'SPAWN_FAILED\n') {
        failure ??= 'ACTIVE_COMMAND_SPAWN_FAILED';
      } else {
        failure ??= 'ACTIVE_COMMAND_EXIT_FAILED';
      }
      resolve({ failure, output: failure ? null : Buffer.concat(chunks) });
    });
  });
  // Preserve uncertainty even if cancellation arrived concurrently.
  if (outcome.failure === 'ACTIVE_COMMAND_UNSETTLED') throw Error(outcome.failure);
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

export function listenerDetails(port = 8081) {
  if (!Number.isSafeInteger(port) || port < 8081 || port > 8085) throw Error('Unsupported Metro port.');
  const suffix = ':' + port.toString(16).toUpperCase().padStart(4, '0');
  const inodes = new Map();
  for (const name of ['tcp', 'tcp6']) {
    const rows = readFileSync(`/proc/net/${name}`, 'utf8').trim().split('\n').slice(1);
    for (const row of rows) {
      const fields = row.trim().split(/\s+/);
      if (fields[1]?.endsWith(suffix) && fields[3] === '0A') {
        if (!/^[1-9][0-9]*$/.test(fields[9])) throw Error('Unverifiable Metro listener.');
        const uid = Number(fields[7]);
        if (!Number.isSafeInteger(uid) || uid < 0) throw Error('Unverifiable Metro listener user.');
        inodes.set(fields[9], uid);
      }
    }
  }
  return inodes;
}

export function listeners(port = 8081) { return new Set(listenerDetails(port).keys()); }

export function groupListener(port, group, groupId) {
  if (streamed) return kernelGroupListener(port, group, groupId);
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

export function kernelGroupListener(port, group, groupId, uid = runtimeMetroUid()) {
  const before = listenerDetails(port);
  const exclusive = workerGroupExclusive(group, groupId, uid);
  const after = listenerDetails(port);
  const exclusiveAfter = workerGroupExclusive(group, groupId, uid);
  if (before.size !== after.size || [...before].some(([inode, owner]) => after.get(inode) !== owner) ||
      exclusive !== exclusiveAfter) throw race();
  if (!before.size) return 'EMPTY';
  return before.size === 1 && exclusive && [...before.values()][0] === uid
    ? 'OWNED' : 'FOREIGN';
}

export function classifyRecord(record, leader, group, listener, projectRoot = root, uid = runtimeMetroUid()) {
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
      leader.session !== record.pid || leader.uid !== uid ||
      (streamed && leader.attestedPort !== (record.port ?? 8081))) {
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

export function inspectManagedMetro(record, projectRoot = root, managedPath = recordPath) {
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
  const state = classifyRecord(record, leader, group, listener, projectRoot);
  if (state === 'OWNED_METRO') requireRunningMetroCustody(record, managedPath);
  else requireSettledMetroCustody(record, managedPath, true);
  return { state, listener, group };
}

export function managedListener(record, projectRoot = root) {
  const current = inspectManagedMetro(record, projectRoot);
  if (current.state !== 'OWNED_METRO') throw Error('METRO_EXITED: Managed Metro exited before listener verification.');
  return current.listener;
}

export function currentBootId() {
  return readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim();
}

// Shared recovery policy: a namespace/init restart is not proof that
// descendants on the same kernel have gone away.
export function kernelBootChanged(previous, current = currentBootId()) {
  if (typeof previous !== 'string' || typeof current !== 'string' ||
      !CUSTODY_UUID.test(previous) || !CUSTODY_UUID.test(current)) {
    throw Error('ACTIVE_BOOT_DENIED');
  }
  return previous !== current;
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
          (record.bootId !== undefined && !/^[0-9a-f-]{36}$/.test(record.bootId)) ||
          (record.custodyId !== undefined && (typeof record.custodyId !== 'string' ||
            !CUSTODY_UUID.test(record.custodyId) || !record.bootId))) {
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

export const METRO_CUSTODY_FILE = 'metro-custody.jsonl';
const CUSTODY_UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const custodyPid = value => Number.isSafeInteger(value) && value > 1;
const custodyTicks = value => typeof value === 'string' && /^[0-9]+$/.test(value);

// Immutable reservation plus append-only launch/settlement receipts. A
// missing, unsafe or partial receipt is uncertainty, not an empty port.
export function readMetroCustodySnapshot(managedPath = recordPath) {
  const path = join(dirname(managedPath), METRO_CUSTODY_FILE);
  const initial = lstatSync(path, { bigint: true, throwIfNoEntry: false });
  if (!initial) return null;
  const safe = stat => stat?.isFile() && stat.uid === BigInt(process.getuid()) &&
    (stat.mode & 0o077n) === 0n && stat.nlink === 1n && stat.size <= 4096n;
  if (!safe(initial)) throw Error('ACTIVE_METRO_CUSTODY_UNSAFE');
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const before = fstatSync(fd, { bigint: true });
    if (!safe(before)) throw Error('ACTIVE_METRO_CUSTODY_UNSAFE');
    const stamp = recordStamp(before);
    const raw = readFileSync(fd, 'utf8');
    const after = lstatSync(path, { bigint: true, throwIfNoEntry: false });
    if (!safe(after) || recordStamp(initial) !== stamp || recordStamp(after) !== stamp ||
        recordStamp(fstatSync(fd, { bigint: true })) !== stamp) throw race();
    let header, launch, settled;
    try {
      if (!raw.endsWith('\n')) throw Error('partial');
      const lines = raw.trimEnd().split('\n');
      if (lines.length > 3) throw Error('extra');
      [header, launch, settled] = lines.map(line => JSON.parse(line));
    } catch { throw Error('ACTIVE_METRO_CUSTODY_INVALID'); }
    if (!header || header.version !== 1 || typeof header.id !== 'string' || !CUSTODY_UUID.test(header.id) ||
        typeof header.bootId !== 'string' || !CUSTODY_UUID.test(header.bootId) || !custodyTicks(header.initTicks) ||
        !Number.isSafeInteger(header.port) || header.port < 8081 || header.port > 8085 ||
        (launch !== undefined && (!launch || launch.kind !== 'launch' || launch.id !== header.id ||
          !custodyPid(launch.supervisorPid) || !custodyTicks(launch.supervisorTicks) ||
          !custodyPid(launch.pid) || !custodyTicks(launch.startTicks) || launch.pid === launch.supervisorPid)) ||
        (settled !== undefined && (!settled || !launch || settled.kind !== 'settled' ||
          settled.id !== header.id || settled.supervisorPid !== launch.supervisorPid ||
          settled.supervisorTicks !== launch.supervisorTicks || settled.pid !== launch.pid ||
          settled.startTicks !== launch.startTicks || typeof settled.adopted !== 'boolean' ||
          !Number.isInteger(settled.status) || settled.status < -64 || settled.status > 255))) {
      throw Error('ACTIVE_METRO_CUSTODY_INVALID');
    }
    return { header, launch, settled, stamp, raw };
  } finally { closeSync(fd); }
}

function linkedCustody(record, managedPath) {
  const journal = readMetroCustodySnapshot(managedPath);
  if (!journal) {
    if (record?.custodyId) throw Error('ACTIVE_METRO_CUSTODY_LOST');
    return null;
  }
  if (record && (record.custodyId !== journal.header.id || record.bootId !== journal.header.bootId ||
      record.port !== journal.header.port || !journal.launch || record.pid !== journal.launch.pid ||
      record.startTicks !== journal.launch.startTicks)) throw Error('ACTIVE_METRO_CUSTODY_MISMATCH');
  return journal;
}

// A legacy PID record is not a persistent supervisor admission. Keep
// legacy/manual operation supported, but deny the event-only path.
export function requireSupervisedMetroIdentity(record) {
  if (!record || typeof record.custodyId !== 'string' || !CUSTODY_UUID.test(record.custodyId) ||
      typeof record.bootId !== 'string' || !CUSTODY_UUID.test(record.bootId) ||
      !custodyPid(record.pid) || !custodyTicks(record.startTicks)) {
    throw Error('ACTIVE_SUPERVISED_METRO_REQUIRED');
  }
  return record;
}

export function requireRunningMetroCustody(record, managedPath = recordPath) {
  const journal = linkedCustody(record, managedPath);
  if (!journal) return null; // pre-existing manual/legacy Metro
  const { header, launch, settled } = journal;
  if (!launch || settled || header.bootId !== currentBootId() ||
      header.initTicks !== processStat(1)?.startTicks) throw Error('ACTIVE_METRO_CUSTODY_LOST');
  const supervisor = processStat(launch.supervisorPid);
  const child = processStat(launch.pid);
  if (!live(supervisor) || supervisor.startTicks !== launch.supervisorTicks ||
      supervisor.group !== launch.supervisorPid || supervisor.session !== launch.supervisorPid ||
      !live(child) || child.startTicks !== launch.startTicks || child.parent !== launch.supervisorPid) {
    throw Error('ACTIVE_METRO_CUSTODY_LOST');
  }
  try {
    if (lstatSync('/proc/' + launch.supervisorPid).uid !== process.getuid()) {
      throw Error('ACTIVE_METRO_CUSTODY_LOST');
    }
  } catch { throw Error('ACTIVE_METRO_CUSTODY_LOST'); }
  const again = processStat(launch.supervisorPid), leader = processStat(launch.pid);
  if (!live(again) || again.startTicks !== launch.supervisorTicks ||
      again.group !== launch.supervisorPid || again.session !== launch.supervisorPid ||
      !live(leader) || leader.startTicks !== launch.startTicks || leader.parent !== launch.supervisorPid) {
    throw Error('ACTIVE_METRO_CUSTODY_LOST');
  }
  // The legacy Metro UID/cwd/command/listener predicates still apply.
  // These extra identities are evidence, not protection against same UID.
  return journal;
}

export function requireSettledMetroCustody(record, managedPath = recordPath, allowNewBoot = false) {
  const journal = linkedCustody(record, managedPath);
  if (!journal) return null;
  const { header, launch, settled } = journal;
  const newBoot = kernelBootChanged(header.bootId);
  if (newBoot && !allowNewBoot) throw Error('ACTIVE_METRO_CUSTODY_BOOT_CHANGED');
  // Do not treat a changed init PID/start time as a kernel reboot. On the
  // same kernel require positive supervisor settlement evidence.
  if (!newBoot) {
    if (!launch) throw Error('ACTIVE_METRO_CUSTODY_LOST');
    const supervisor = processStat(launch.supervisorPid);
    if (live(supervisor) && supervisor.startTicks === launch.supervisorTicks) throw race();
    if (!settled || (supervisor && supervisor.startTicks !== launch.supervisorTicks)) {
      throw Error('ACTIVE_METRO_CUSTODY_LOST');
    }
  }
  if (launch && (live(processStat(launch.pid)) || live(processStat(launch.supervisorPid)) ||
      commandSessionHasLiveMember(launch.pid) || commandSessionHasLiveMember(launch.supervisorPid))) {
    throw Error('ACTIVE_METRO_CUSTODY_UNSETTLED');
  }
  return journal;
}

export function readManagedRecord(recordPath) {
  return readManagedRecordSnapshot(recordPath)?.record ?? null;
}

function exactPreviewIdentity(record, expected) {
  const { pid, startTicks, bootId, port = 8081, custodyId } = record;
  if (expected && (expected.pid !== pid || expected.startTicks !== startTicks ||
      expected.bootId !== bootId || expected.port !== port || expected.custodyId !== custodyId)) {
    throw Error('Managed Metro instance changed during source verification.');
  }
  return { pid, startTicks, bootId, port, ...(custodyId ? { custodyId } : {}) };
}

export async function requirePreviewListener(expected, checkpoint) {
  if (checkpoint) await checkpoint();
  const record = readManagedRecord(recordPath);
  if (!record || await retryOwnership(() => managedListener(record), { checkpoint }) !== 'OWNED') {
    throw Error('Metro listener ownership is uncertain.');
  }
  return exactPreviewIdentity(record, expected);
}

// Final event publication uses a fresh synchronous sample, not the result
// of an earlier async ownership retry. A transient race is uncertainty at
// this boundary: do not yield/retry or publish a different Metro identity.
export function requirePreviewListenerNow(expected, managedPath = recordPath, projectRoot = root) {
  if (!expected) throw Error('ACTIVE_METRO_PUBLICATION_DENIED');
  const snapshot = readManagedRecordSnapshot(managedPath);
  if (!snapshot) throw Error('ACTIVE_METRO_PUBLICATION_DENIED');
  const identity = exactPreviewIdentity(snapshot.record, expected);
  const { state, listener } = inspectManagedMetro(snapshot.record, projectRoot, managedPath);
  if (state !== 'OWNED_METRO' || listener !== 'OWNED') throw Error('ACTIVE_METRO_PUBLICATION_DENIED');
  const current = readManagedRecordSnapshot(managedPath);
  if (!current || current.stamp !== snapshot.stamp || current.raw !== snapshot.raw) {
    throw Error('ACTIVE_METRO_PUBLICATION_DENIED');
  }
  return identity;
}

// Event admission and publication both require the actual linked journal,
// not merely a syntactically valid custody ID supplied by a caller.
export function requireSupervisedPreviewListenerNow(expected, managedPath = recordPath, projectRoot = root) {
  requireSupervisedMetroIdentity(expected);
  return requirePreviewListenerNow(expected, managedPath, projectRoot);
}

async function main() {
  runtimeMetroUid();
  const manual = process.argv.includes('--manual') || process.argv.includes('--manual-supervised');
  const record = readManagedRecord(recordPath);
  if (!record) {
    if (streamed) requireWorkerQuiescent();
    const journal = readMetroCustodySnapshot(recordPath);
    if (journal) {
      if (!manual) throw Error('ACTIVE_METRO_CUSTODY_PENDING');
      const settled = await retryOwnership(() => requireSettledMetroCustody(null, recordPath, true));
      if (!settled || settled.header.id !== journal.header.id) throw Error('ACTIVE_METRO_CUSTODY_CHANGED');
      if (!await freePort(settled.header.port) || listeners(settled.header.port).size) {
        throw Error('ACTIVE_METRO_CUSTODY_UNSETTLED');
      }
      console.log('STALE_RECORD');
      return;
    }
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
