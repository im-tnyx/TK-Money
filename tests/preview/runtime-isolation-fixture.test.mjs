// F1 synthetic feasibility only. Never invoke this from a live preview runner.
// The real UID fixture runs exclusively in the existing GitHub-hosted Linux
// test job. No Codespace, persistent account, provider credential or Expo key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createConnection, createServer } from 'node:net';
import { join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const LIMIT = 256;
const TIMEOUT = 2500;
const GENERATION = '00000000-0000-4000-8000-000000000001';
const ENV = Object.freeze({
  PATH: '/usr/bin:/bin', HOME: '/nonexistent', LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8',
});
const hostedLinux = process.platform === 'linux' &&
  process.env.GITHUB_ACTIONS === 'true' &&
  process.env.RUNNER_ENVIRONMENT === 'github-hosted' &&
  process.env.RUNNER_OS === 'Linux' &&
  !process.env.CODESPACES && !process.env.CODESPACE_NAME;

function requestBytes(generation, platform, asset) {
  return Buffer.from(JSON.stringify({ generation, op: 'read-preview', platform, asset }));
}

// Deliberately fixture-only protocol: canonical bounded bytes, fixed verbs,
// platform/asset enumeration, generation binding. No commands, arbitrary
// paths, actual signing, credential operations, or production API.
function parseFixtureRequest(bytes, generation) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 1 || bytes.length > LIMIT) return null;
  try {
    const value = JSON.parse(bytes.toString('utf8'));
    if (!value || value.generation !== generation || value.op !== 'read-preview' ||
        !['android', 'ios'].includes(value.platform) || !['bundle', 'map'].includes(value.asset) ||
        !bytes.equals(requestBytes(generation, value.platform, value.asset))) return null;
    return { platform: value.platform, asset: value.asset };
  } catch {
    return null;
  }
}

test('F1 fixture protocol accepts only canonical current-generation platform and asset requests', () => {
  for (const platform of ['android', 'ios']) {
    for (const asset of ['bundle', 'map']) {
      assert.deepEqual(parseFixtureRequest(requestBytes(GENERATION, platform, asset), GENERATION),
        { platform, asset });
    }
  }
});

test('F1 fixture protocol denies stale, oversized, ambiguous, command and path requests', () => {
  const valid = requestBytes(GENERATION, 'ios', 'bundle').toString('utf8');
  for (const raw of [
    '', '{', 'null', '[]', 'x'.repeat(LIMIT + 1), valid + '\n',
    valid.replace(GENERATION, randomUUID()),
    valid.replace('read-preview', 'exec'),
    valid.replace('read-preview', 'sign'),
    valid.replace('bundle', '../private'),
    valid.replace('bundle', '/etc/passwd'),
    valid.replace('ios', 'web'),
    valid.replace('"platform":"ios"', '"platform":"android","platform":"ios"'),
    valid.replace('"asset":"bundle"', '"asset":"bundle","command":"synthetic"'),
    valid.replace('"asset":"bundle"', '"asset":"bundle","__proto__":{}'),
  ]) assert.equal(parseFixtureRequest(Buffer.from(raw), GENERATION), null);
  assert.equal(parseFixtureRequest(valid, GENERATION), null);
});

async function fixtureSocket(path, generation, mode) {
  const connections = new Set();
  const counts = { accepted: 0, denied: 0 };
  const server = createServer({ allowHalfOpen: true }, socket => {
    connections.add(socket);
    let size = 0;
    let answered = false;
    const chunks = [];
    const reply = allowed => {
      if (answered) return;
      answered = true;
      counts[allowed ? 'accepted' : 'denied']++;
      socket.end(allowed ? 'OK\n' : 'DENIED\n');
    };
    socket.setTimeout(TIMEOUT, () => socket.destroy());
    socket.on('error', () => socket.destroy());
    socket.on('close', () => connections.delete(socket));
    socket.on('data', chunk => {
      if (answered) return;
      size += chunk.length;
      if (size > LIMIT) {
        reply(false);
        return;
      }
      chunks.push(chunk);
    });
    socket.on('end', () => reply(Boolean(parseFixtureRequest(Buffer.concat(chunks), generation))));
  });
  try {
    server.listen(path);
    await once(server, 'listening');
    chmodSync(path, mode);
  } catch (error) {
    server.close();
    throw error;
  }
  return {
    counts,
    async close() {
      for (const socket of connections) socket.destroy();
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    },
  };
}

function trustedRequest(path, bytes) {
  return new Promise((resolve, reject) => {
    const socket = createConnection(path);
    let answer = '';
    socket.setTimeout(TIMEOUT, () => socket.destroy(Error('F1 trusted IPC timeout')));
    socket.once('error', reject);
    socket.once('connect', () => socket.end(bytes));
    socket.on('data', chunk => {
      answer += chunk.toString('utf8');
      if (answer.length > 32) socket.destroy(Error('F1 oversized IPC reply'));
    });
    socket.once('end', () => resolve(answer));
  });
}

function waitReady(child) {
  return new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => finish(Error('F1 synthetic process readiness timeout')), TIMEOUT);
    function finish(error) {
      clearTimeout(timer);
      child.stdout.off('data', data);
      child.off('error', failed);
      child.off('exit', exited);
      if (error) reject(error);
      else resolve();
    }
    function data(chunk) {
      output += chunk.toString('utf8');
      if (output === 'READY\n') finish();
      else if (!'READY\n'.startsWith(output)) finish(Error('F1 invalid synthetic readiness'));
    }
    function failed() { finish(Error('F1 synthetic process spawn failed')); }
    function exited() { finish(Error('F1 synthetic process exited prematurely')); }
    child.stdout.on('data', data);
    child.once('error', failed);
    child.once('exit', exited);
  });
}

const PROBE = String.raw`
import json, os, socket, sys

root, pid, generation = sys.argv[1:]
pid = int(pid)
with open("/proc/self/status", encoding="ascii") as f:
    status = dict(line.split(":", 1) for line in f if ":" in line)
capability_keys = ("CapInh", "CapPrm", "CapEff", "CapBnd", "CapAmb")
identity = (
    os.getresuid() == (65534, 65534, 65534)
    and os.getresgid() == (65534, 65534, 65534)
    and os.getgroups() == []
    and status["NoNewPrivs"].strip() == "1"
    and all(int(status[key].strip(), 16) == 0 for key in capability_keys)
)
if not identity:
    raise SystemExit("F1_RESTRICTED_IDENTITY_DENIED")

def denied(operation):
    try:
        operation()
    except PermissionError:
        return True
    return False

def open_and_close(path, mode):
    fd = os.open(path, mode)
    os.close(fd)

def exchange(path, message):
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as client:
        client.settimeout(2)
        client.connect(path)
        client.sendall(message)
        client.shutdown(socket.SHUT_WR)
        reply = b""
        while len(reply) <= 32:
            part = client.recv(32)
            if not part:
                return reply
            reply += part
        raise RuntimeError("F1_OVERSIZED_RESPONSE")

def request(gen, asset):
    return json.dumps(
        {"generation": gen, "op": "read-preview", "platform": "ios", "asset": asset},
        separators=(",", ":")
    ).encode("ascii")

# No signal is delivered: kill(pid, 0) tests only permission/existence.
# Opening the synthetic process memory file does not read any memory bytes.
with open(root + "/source/bundle", "rb") as f:
    public_read = f.read(32) == b"synthetic-bundle\n"

report = {
    "restrictedIdentity": identity,
    "cleanEnvironment": dict(os.environ) == {
        "PATH": "/usr/bin:/bin", "HOME": "/nonexistent",
        "LANG": "C.UTF-8", "LC_ALL": "C.UTF-8"
    },
    "publicReadAllowed": public_read,
    "sourceWriteDenied": denied(lambda: open_and_close(root + "/source/bundle", os.O_WRONLY)),
    "privateReadDenied": denied(lambda: open_and_close(root + "/private", os.O_RDONLY)),
    "privateWriteDenied": denied(lambda: open_and_close(root + "/private", os.O_WRONLY)),
    "trustedStateDenied": denied(lambda: open_and_close(root + "/state/record", os.O_RDONLY)),
    "processEnvDenied": denied(lambda: open_and_close("/proc/%d/environ" % pid, os.O_RDONLY)),
    "processMemoryDenied": denied(lambda: open_and_close("/proc/%d/mem" % pid, os.O_RDONLY)),
    "processSignalDenied": denied(lambda: os.kill(pid, 0)),
    "privateIpcDenied": denied(lambda: exchange(root + "/private.sock", request(generation, "bundle"))),
    "publicIpcAllowed": exchange(root + "/public.sock", request(generation, "bundle")) == b"OK\n",
    "staleIpcDenied": exchange(root + "/public.sock", request("stale", "bundle")) == b"DENIED\n",
    "pathIpcDenied": exchange(root + "/public.sock", request(generation, "../private")) == b"DENIED\n",
    "rootUidDenied": denied(lambda: os.setuid(0)),
}
print(json.dumps(report, separators=(",", ":")))
`;

test('F1 real hosted Linux cross-UID synthetic file, process, IPC and privilege boundary', {
  skip: !hostedLinux && 'requires disposable GitHub-hosted Linux CI, never a local Codespace',
  timeout: 20000,
}, async () => {
  assert.notEqual(process.getuid(), 0, 'trusted test parent must be a non-root runner');
  assert.notEqual(process.getuid(), 65534, 'test parent must differ from fixture UID');
  const root = mkdtempSync('/tmp/tk-f1-');
  const generation = randomUUID();
  const servers = [];
  let child;
  let closed;
  try {
    // All state and process contents below are synthetic and disposable.
    chmodSync(root, 0o711);
    writeFileSync(join(root, 'private'), 'synthetic-private\n', { mode: 0o600 });
    mkdirSync(join(root, 'state'), { mode: 0o700 });
    writeFileSync(join(root, 'state', 'record'), 'synthetic-state\n', { mode: 0o600 });
    mkdirSync(join(root, 'source'), { mode: 0o755 });
    writeFileSync(join(root, 'source', 'bundle'), 'synthetic-bundle\n', { mode: 0o444 });
    chmodSync(join(root, 'source'), 0o555);

    child = spawn('/usr/bin/python3', ['-I', '-S', '-c',
      'import sys; print("READY", flush=True); sys.stdin.buffer.read(1)'], {
      cwd: root,
      env: { ...ENV, TK_F1_SENTINEL: 'synthetic-only' },
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    closed = new Promise(resolve => child.once('close', resolve));
    // Cleanup must also work if process creation or readiness fails.
    child.on('error', () => {});
    await waitReady(child);
    assert.ok(readFileSync('/proc/' + child.pid + '/environ')
      .includes(Buffer.from('TK_F1_SENTINEL=synthetic-only\0')),
    'trusted parent must positively observe the synthetic target');
    process.kill(child.pid, 0);

    const privateSocket = await fixtureSocket(join(root, 'private.sock'), generation, 0o600);
    servers.push(privateSocket);
    const publicSocket = await fixtureSocket(join(root, 'public.sock'), generation, 0o666);
    servers.push(publicSocket);
    assert.equal(await trustedRequest(join(root, 'private.sock'),
      requestBytes(generation, 'ios', 'bundle')), 'OK\n');

    // Fixed privilege-drop program in disposable CI only. No shell, privileged
    // repository script, real credential, new user, or configuration change.
    const result = await exec('/usr/bin/sudo', [
      '-n', '--', '/usr/bin/setpriv',
      '--reuid=65534', '--regid=65534', '--clear-groups',
      '--inh-caps=-all', '--ambient-caps=-all', '--bounding-set=-all',
      '--no-new-privs', '/usr/bin/env', '-i',
      ...Object.entries(ENV).map(([key, value]) => key + '=' + value),
      '/usr/bin/python3', '-I', '-S', '-c', PROBE, root, String(child.pid), generation,
    ], { cwd: root, env: ENV, timeout: 12000, maxBuffer: 16384 });
    assert.deepEqual(JSON.parse(result.stdout), {
      restrictedIdentity: true, cleanEnvironment: true,
      publicReadAllowed: true, sourceWriteDenied: true,
      privateReadDenied: true, privateWriteDenied: true, trustedStateDenied: true,
      processEnvDenied: true, processMemoryDenied: true, processSignalDenied: true,
      privateIpcDenied: true, publicIpcAllowed: true, staleIpcDenied: true,
      pathIpcDenied: true, rootUidDenied: true,
    });
    assert.deepEqual(privateSocket.counts, { accepted: 1, denied: 0 });
    assert.deepEqual(publicSocket.counts, { accepted: 1, denied: 2 });
    process.kill(child.pid, 0);
    assert.equal(readFileSync(join(root, 'private'), 'utf8'), 'synthetic-private\n');
    assert.equal(readFileSync(join(root, 'source', 'bundle'), 'utf8'), 'synthetic-bundle\n');
  } finally {
    try {
      if (child) {
        child.stdin.destroy();
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
        await closed;
      }
      await Promise.all(servers.map(server => server.close()));
    } finally {
      // The source directory was intentionally made read-only to the probe.
      try { chmodSync(join(root, 'source'), 0o755); } catch {}
      rmSync(root, { recursive: true, force: true });
    }
  }
});
