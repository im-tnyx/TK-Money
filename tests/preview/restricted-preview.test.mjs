// Explicit opt-in fixture: synthetic files, process and existing nobody UID.
// No actual provider file, account session, Codespace lifecycle or Live action.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { classifyRecord, currentBootId, kernelGroupListener, listenerDetails, metroGroup,
  processStat, processUid, readLaunchAttestation, validateLaunchAttestation, workerGroupExclusive } from
  '../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs';

const exec = promisify(execFile);
const source = resolve(fileURLToPath(import.meta.url), '../../../scripts/codespaces');

test('root-owned SSH shell candidate ignores writable Bash hooks and inherited token', async () => {
  if (process.platform !== 'linux' || process.getuid() !== 1000) return;
  const base = mkdtempSync('/tmp/tk-preview-shell-');
  try {
    const binary = join(base, 'shell');
    const hook = join(base, 'hook');
    const marker = join(base, 'executed');
    writeFileSync(hook, `touch ${marker}\n`);
    await exec('/usr/bin/cc', ['-O2', '-Wall', '-Wextra', '-Werror', '-o', binary,
      join(source, 'trusted-ssh-shell.c')]);
    const { stdout } = await exec(binary, ['-c',
      'printf "%s:%s:%s\\n" "${BASH_ENV-unset}" "${GITHUB_TOKEN-unset}" "${CODESPACE_NAME-unset}"'], {
      env: { PATH: '/usr/bin:/bin', HOME: base, BASH_ENV: hook, ENV: hook,
        GITHUB_TOKEN: 'synthetic-token', CODESPACE_NAME: 'synthetic-name' },
    });
    assert.equal(stdout, 'unset:unset:unset\n');
    assert.equal(existsSync(marker), false);
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('restricted UID candidate denies synthetic provider, controller, process and sudo',
  { skip: process.platform !== 'linux' || process.env.TK_PREVIEW_SYNTHETIC !== '1' }, async () => {
    const base = mkdtempSync('/tmp/tk-preview-boundary-');
    const root = join(base, 'source');
    const scratch = join(root, 'scratch');
    const expo = join(root, 'expo');
    const state = join(base, 'state');
    const binary = join(base, 'worker');
    const probe = join(root, 'probe.py');
    let child;
    let closed;
    try {
      chmodSync(base, 0o711);
      for (const path of [root, scratch, expo]) {
        mkdirSync(path, { mode: 0o777 });
        chmodSync(path, 0o777);
      }
      mkdirSync(state, { mode: 0o700 });
      writeFileSync(join(base, 'provider'), 'synthetic-provider\n', { mode: 0o646 });
      writeFileSync(join(state, 'record'), 'synthetic-controller\n', { mode: 0o600 });
      writeFileSync(join(expo, 'state.json'), 'synthetic-expo\n', { mode: 0o644 });
      child = spawn('/usr/bin/python3', ['-I', '-S', '-c',
        'import sys; print("READY",flush=True); sys.stdin.read(1)'], {
        env: { PATH: '/usr/bin:/bin', SYNTHETIC_ONLY: '1' },
        stdio: ['pipe', 'pipe', 'ignore'],
      });
      closed = once(child, 'close');
      await once(child.stdout, 'data');
      const code = `import json, os, subprocess\n`
        + `base=${JSON.stringify(base)}\nroot=${JSON.stringify(root)}\n`
        + `expo=${JSON.stringify(expo)}\npid=${child.pid}\n`
        + `def denied(path):\n`
        + `  try:\n    open(path,'rb').read(1)\n    return False\n`
        + `  except OSError:\n    return True\n`
        + `def signal_denied():\n`
        + `  try:\n    os.kill(pid,0)\n    return False\n`
        + `  except PermissionError:\n    return True\n`
        + `with open(root+'/written','w') as file: file.write('synthetic')\n`
        + `status=open('/proc/self/status').read()\n`
        + `print(json.dumps(dict(uid=os.getuid(),gid=os.getgid(),`
        + `env_clean='GITHUB_TOKEN' not in os.environ,`
        + `provider_denied=denied(base+'/provider'),state_denied=denied(base+'/state/record'),`
        + `process_env_denied=denied('/proc/'+str(pid)+'/environ'),`
        + `signal_denied=signal_denied(),source_write=os.path.exists(root+'/written'),`
        + `expo_read=open(expo+'/state.json').read()=='synthetic-expo\\n',`
        + `no_new_privs='NoNewPrivs:\\t1' in status,`
        + `no_caps='CapEff:\\t0000000000000000' in status,`
        + `sudo_denied=subprocess.run(['/usr/bin/sudo','-n','true'],`
        + `stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,`
        + `stderr=subprocess.DEVNULL).returncode!=0)))\n`;
      writeFileSync(probe, code);
      await exec('/usr/bin/cc', ['-O2', '-Wall', '-Wextra', '-Werror', '-DTK_PREVIEW_FIXTURE',
        '-o', binary, join(source, 'restricted-preview.c')]);
      const { stdout } = await exec('/usr/bin/sudo', ['-n', '--', binary, 'fixture',
        '65534', '65534', root, scratch, expo, probe], {
        env: { PATH: '/usr/bin:/bin' }, timeout: 15000, maxBuffer: 8192,
      });
      assert.deepEqual(JSON.parse(stdout), {
        uid: 65534, gid: 65534, env_clean: true, provider_denied: true,
        state_denied: true, process_env_denied: true, signal_denied: true,
        source_write: true, expo_read: true, no_new_privs: true,
        no_caps: true, sudo_denied: true,
      });
      const readonlyProbe = join(root, 'readonly.py');
      mkdirSync(join(root, 'node_modules'), { mode: 0o777 });
      chmodSync(join(root, 'node_modules'), 0o777);
      writeFileSync(readonlyProbe, `import json,os\nroot=${JSON.stringify(root)}\n`
        + `scratch=${JSON.stringify(scratch)}\n`
        + `def denied(path):\n  try:\n    open(path,'w').write('x')\n    return False\n`
        + `  except OSError:\n    return True\n`
        + `open(scratch+'/allowed','w').write('x')\n`
        + `print(json.dumps(dict(source_denied=denied(root+'/denied'),`
        + `deps_denied=denied(root+'/node_modules/tampered'),`
        + `scratch_write=os.path.exists(scratch+'/allowed'),`
        + `home=os.environ.get('HOME'),tmp=os.environ.get('TMPDIR'),`
        + `npm_cache=os.environ.get('npm_config_cache'),xdg=os.environ.get('XDG_CACHE_HOME'))))\n`);
      const readonly = await exec('/usr/bin/sudo', ['-n', '--', binary, 'fixture-readonly',
        '65534', '65534', root, scratch, join(root, 'missing-expo-session'), readonlyProbe], {
        env: { PATH: '/usr/bin:/bin' }, timeout: 15000, maxBuffer: 8192,
      });
      assert.deepEqual(JSON.parse(readonly.stdout), { source_denied: true, deps_denied: true,
        scratch_write: true,
        home: scratch, tmp: scratch, npm_cache: scratch, xdg: scratch });
    } finally {
      if (child) {
        child.stdin.on('error', () => {});
        child.stdin.end('x');
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
        await closed.catch(() => {});
      }
      rmSync(base, { recursive: true, force: true });
    }
  });
test('PIDFD sender rejects a stale tuple before signaling the disposable worker',
  { skip: process.platform !== 'linux' || process.env.TK_PREVIEW_SYNTHETIC !== '1' }, async () => {
    const base = mkdtempSync('/tmp/tk-preview-signal-');
    let child;
    let closed;
    try {
      const script = join(base, 'signal.py');
      const original = readFileSync(join(source, 'signal-owned-metro.py'), 'utf8');
      assert.equal(original.split('"tkpreview"').length, 2);
      writeFileSync(script, original.replace('"tkpreview"', '"nobody"'));
      child = spawn('/usr/bin/sudo', ['-n', '--', '/usr/bin/setpriv',
        '--reuid=65534', '--regid=65534', '--clear-groups', '--no-new-privs',
        '/usr/bin/python3', '-I', '-S', '-c',
        'import os,time; os.setsid(); print(os.getpid(),flush=True); time.sleep(30)'], {
        env: { PATH: '/usr/bin:/bin' }, stdio: ['ignore', 'pipe', 'ignore'],
      });
      closed = once(child, 'close');
      const [output] = await once(child.stdout, 'data');
      const pid = Number(output.toString().trim());
      assert.ok(Number.isSafeInteger(pid) && pid > 1);
      const stat = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ').at(-1).split(' ');
      assert.equal(Number(stat[2]), pid);
      assert.equal(Number(stat[3]), pid);
      const ticks = stat[19];
      const run = expected => spawnSync('/usr/bin/sudo', ['-n', '--', '/usr/bin/python3',
        '-I', '-S', script, String(pid), 'SIGTERM'], {
        env: { PATH: '/usr/bin:/bin' }, input: JSON.stringify([[pid, expected]]),
        timeout: 5000, encoding: 'utf8',
      });
      assert.equal(run(String(Number(ticks) + 1)).status, 3);
      assert.equal(existsSync(`/proc/${pid}`), true);
      const controllerTicks = readFileSync(`/proc/${process.pid}/stat`, 'utf8').split(') ').at(-1).split(' ')[19];
      const unauthorized = spawnSync('/usr/bin/sudo', ['-n', '--', '/usr/bin/python3',
        '-I', '-S', script, String(pid), 'SIGTERM'], {
        env: { PATH: '/usr/bin:/bin' }, input: JSON.stringify([[process.pid, controllerTicks]]),
        timeout: 5000, encoding: 'utf8',
      });
      assert.equal(unauthorized.status, 3);
      assert.equal(run(ticks).status, 0);
      await closed;
      assert.equal(run(ticks).status, 0);
    } finally {
      if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      if (closed) await closed.catch(() => {});
      rmSync(base, { recursive: true, force: true });
    }
  });

test('kernel UID plus exclusive group verifies a non-dumpable cross-UID listener',
  { skip: process.platform !== 'linux' || process.env.TK_PREVIEW_SYNTHETIC !== '1' }, async () => {
    const port = [8085, 8084, 8083, 8082, 8081].find(candidate => listenerDetails(candidate).size === 0);
    if (!port) return;
    const code = `import ctypes,os,socket,time\n`
      + `s=socket.socket(); s.bind(('127.0.0.1',${port})); s.listen(1)\n`
      + `os.setsid(); ctypes.CDLL(None).prctl(4,0,0,0,0)\n`
      + `print(os.getpid(),flush=True); time.sleep(30)\n`;
    let child, closed, pid, foreignWorker, foreignClosed, foreignPid;
    try {
      child = spawn('/usr/bin/sudo', ['-n', '--', '/usr/bin/setpriv',
        '--reuid=65534', '--regid=65534', '--clear-groups', '--no-new-privs',
        '/usr/bin/python3', '-I', '-S', '-c', code], {
        env: { PATH: '/usr/bin:/bin' }, stdio: ['ignore', 'pipe', 'ignore'],
      });
      closed = once(child, 'close');
      const [raw] = await once(child.stdout, 'data');
      pid = Number(raw.toString().trim());
      assert.equal(processUid(pid), 65534);
      const stat = processStat(pid);
      assert.equal(stat.group, pid);
      assert.equal(stat.session, pid);
      const group = metroGroup(pid);
      assert.equal(group.get(pid), stat.startTicks);
      assert.equal(workerGroupExclusive(group, pid, 65534), true);
      assert.equal([...listenerDetails(port).values()][0], 65534);
      assert.equal(kernelGroupListener(port, group, pid, 65534), 'OWNED');
      assert.equal(kernelGroupListener(port, new Map([[pid, String(Number(stat.startTicks) + 1)]]), pid, 65534), 'FOREIGN');
      foreignWorker = spawn('/usr/bin/sudo', ['-n', '--', '/usr/bin/setpriv',
        '--reuid=65534', '--regid=65534', '--clear-groups', '--no-new-privs',
        '/usr/bin/python3', '-I', '-S', '-c',
        'import ctypes,os,time; os.setsid(); ctypes.CDLL(None).prctl(4,0,0,0,0); print(os.getpid(),flush=True); time.sleep(30)'], {
        env: { PATH: '/usr/bin:/bin' }, stdio: ['ignore', 'pipe', 'ignore'],
      });
      foreignClosed = once(foreignWorker, 'close');
      const [foreignRaw] = await once(foreignWorker.stdout, 'data');
      foreignPid = Number(foreignRaw.toString().trim());
      assert.equal(workerGroupExclusive(group, pid, 65534), false);
      assert.equal(kernelGroupListener(port, group, pid, 65534), 'FOREIGN');
      spawnSync('/usr/bin/sudo', ['-n', '--', '/bin/kill', '-KILL', String(foreignPid)],
        { stdio: 'ignore', timeout: 5000 });
      await foreignClosed;
      foreignPid = undefined;
      const foreign = createServer();
      const foreignPort = [8085, 8084, 8083, 8082, 8081]
        .find(candidate => candidate !== port && listenerDetails(candidate).size === 0);
      if (foreignPort) {
        await new Promise((ok, fail) => foreign.once('error', fail)
          .listen(foreignPort, '127.0.0.1', ok));
        try { assert.equal(kernelGroupListener(foreignPort, group, pid, 65534), 'FOREIGN'); }
        finally { await new Promise(done => foreign.close(done)); }
      }
      const bootId = currentBootId();
      const attested = { pid, startTicks: stat.startTicks, bootId, uid: 65534,
        port, root: '/synthetic/checkout' };
      assert.deepEqual(validateLaunchAttestation(attested, pid, stat.startTicks,
        65534, bootId, '/synthetic/checkout'), attested);
      for (const forged of [
        { ...attested, startTicks: String(Number(stat.startTicks) + 1) },
        { ...attested, uid: 1000 }, { ...attested, root: '/wrong' },
        { ...attested, port: 8080 }, { ...attested, bootId: 'wrong' },
      ]) assert.throws(() => validateLaunchAttestation(forged, pid, stat.startTicks,
        65534, bootId, '/synthetic/checkout'), /ATTESTATION_MISMATCH/);
      assert.throws(() => classifyRecord({ pid, startTicks: '1', port },
        { ...stat, pid, uid: 65534, cwd: '/synthetic/checkout', command: 'npm run mobile' },
        group, 'OWNED', '/synthetic/checkout', 65534), /PID_REUSED/);
    } finally {
      if (foreignPid) spawnSync('/usr/bin/sudo', ['-n', '--', '/bin/kill', '-KILL', String(foreignPid)],
        { stdio: 'ignore', timeout: 5000 });
      if (foreignWorker && foreignWorker.exitCode === null && foreignWorker.signalCode === null)
        foreignWorker.kill('SIGKILL');
      if (foreignClosed) await foreignClosed.catch(() => {});
      if (pid) spawnSync('/usr/bin/sudo', ['-n', '--', '/bin/kill', '-KILL', String(pid)],
        { stdio: 'ignore', timeout: 5000 });
      if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      if (closed) await closed.catch(() => {});
    }
    assert.equal(listenerDetails(port).size, 0);
  });

test('root-owned synthetic launcher attestation is required and rejects forged records',
  { skip: process.platform !== 'linux' || process.env.TK_PREVIEW_SYNTHETIC !== '1' }, () => {
    const base = mkdtempSync('/tmp/tk-preview-attest-');
    const dir = join(base, 'root-owned');
    const sourceFile = join(base, 'record.json');
    const pid = 34567, ticks = '987654321', bootId = currentBootId();
    const record = { pid, startTicks: ticks, bootId, uid: process.getuid(),
      port: 8085, root: '/var/lib/tk-money-preview/checkout' };
    const file = join(dir, `${pid}-${ticks}.json`);
    const sudo = args => {
      const result = spawnSync('/usr/bin/sudo', ['-n', '--', ...args], { stdio: 'ignore', timeout: 5000 });
      assert.equal(result.status, 0);
    };
    try {
      sudo(['/usr/bin/install', '-d', '-o', 'root', '-m', '0755', dir]);
      writeFileSync(sourceFile, JSON.stringify(record));
      sudo(['/usr/bin/install', '-o', 'root', '-m', '0644', sourceFile, file]);
      assert.deepEqual(readLaunchAttestation(pid, ticks, dir), record);
      for (const forged of [{ ...record, uid: 65534 }, { ...record, root: '/wrong' },
        { ...record, bootId: 'wrong' }]) {
        writeFileSync(sourceFile, JSON.stringify(forged));
        sudo(['/usr/bin/install', '-o', 'root', '-m', '0644', sourceFile, file]);
        assert.throws(() => readLaunchAttestation(pid, ticks, dir), /ATTESTATION_MISMATCH/);
      }
      sudo(['/usr/bin/chmod', '0666', file]);
      assert.throws(() => readLaunchAttestation(pid, ticks, dir), /ATTESTATION_UNSAFE/);
    } finally {
      spawnSync('/usr/bin/sudo', ['-n', '--', '/bin/rm', '-rf', '--', dir], { stdio: 'ignore', timeout: 5000 });
      rmSync(base, { recursive: true, force: true });
    }
  });

test('compiled trusted launcher writes an actual root-owned synthetic process attestation',
  { skip: process.platform !== 'linux' || process.env.TK_PREVIEW_SYNTHETIC !== '1' }, async () => {
    const base = mkdtempSync('/tmp/tk-preview-attest-c-');
    const dir = join(base, 'root-owned');
    const fixture = join(base, 'fixture.c');
    const binary = join(base, 'fixture');
    try {
      const install = spawnSync('/usr/bin/sudo', ['-n', '--', '/usr/bin/install',
        '-d', '-o', 'root', '-m', '0755', dir], { stdio: 'ignore', timeout: 5000 });
      assert.equal(install.status, 0);
      writeFileSync(fixture, `#define TK_PREVIEW_ATTEST_DIR ${JSON.stringify(dir)}\n`
        + `#define main restricted_preview_main\n`
        + `#include ${JSON.stringify(join(source, 'restricted-preview.c'))}\n`
        + `#undef main\n`
        + `int main(void) { attest_metro("8085", (uid_t)${process.getuid()}); return 0; }\n`);
      await exec('/usr/bin/cc', ['-O2', '-Wall', '-Wextra', '-Werror', '-o', binary, fixture]);
      const run = spawnSync('/usr/bin/sudo', ['-n', '--', binary], { stdio: 'ignore', timeout: 5000 });
      assert.equal(run.status, 0);
      const names = readdirSync(dir);
      assert.equal(names.length, 1);
      const match = /^([1-9][0-9]*)-([0-9]+)\.json$/.exec(names[0]);
      assert.ok(match);
      const record = readLaunchAttestation(Number(match[1]), match[2], dir);
      assert.equal(record.root, '/var/lib/tk-money-preview/checkout');
      assert.equal(record.port, 8085);
      const activeTicks = readFileSync(`/proc/${process.pid}/stat`, 'utf8').split(') ').at(-1).split(' ')[19];
      const activeName = `${process.pid}-${activeTicks}.json`;
      const activeSource = join(base, 'active.json');
      writeFileSync(activeSource, JSON.stringify({ active: true }));
      assert.equal(spawnSync('/usr/bin/sudo', ['-n', '--', '/usr/bin/install', '-o', 'root',
        '-m', '0644', activeSource, join(dir, activeName)], { stdio: 'ignore', timeout: 5000 }).status, 0);
      assert.equal(spawnSync('/usr/bin/sudo', ['-n', '--', binary],
        { stdio: 'ignore', timeout: 5000 }).status, 0);
      const after = readdirSync(dir);
      assert.equal(after.includes(names[0]), false, 'exited launcher attestation must be removed');
      assert.equal(after.includes(activeName), true, 'live process evidence must be preserved');
      assert.equal(after.length, 2);
    } finally {
      spawnSync('/usr/bin/sudo', ['-n', '--', '/bin/rm', '-rf', '--', dir], { stdio: 'ignore', timeout: 5000 });
      rmSync(base, { recursive: true, force: true });
    }
  });

test('root attestation cleanup stops at its bounded scan limit',
  { skip: process.platform !== 'linux' || process.env.TK_PREVIEW_SYNTHETIC !== '1' }, async () => {
    const base = mkdtempSync('/tmp/tk-preview-attest-limit-');
    const dir = join(base, 'root-owned');
    const staging = join(base, 'staging');
    const fixture = join(base, 'fixture.c');
    const binary = join(base, 'fixture');
    try {
      mkdirSync(staging);
      for (let i = 0; i < 257; i++) writeFileSync(join(staging, `${2147000000 + i}-1.json`), '{}');
      assert.equal(spawnSync('/usr/bin/sudo', ['-n', '--', '/usr/bin/install', '-d',
        '-o', 'root', '-m', '0755', dir], { stdio: 'ignore', timeout: 5000 }).status, 0);
      assert.equal(spawnSync('/usr/bin/sudo', ['-n', '--', '/bin/cp', '-a', `${staging}/.`, dir],
        { stdio: 'ignore', timeout: 5000 }).status, 0);
      assert.equal(spawnSync('/usr/bin/sudo', ['-n', '--', '/bin/chown', '-R', 'root:root', dir],
        { stdio: 'ignore', timeout: 5000 }).status, 0);
      assert.equal(spawnSync('/usr/bin/sudo', ['-n', '--', '/bin/chmod', '0755', dir],
        { stdio: 'ignore', timeout: 5000 }).status, 0);
      assert.equal(spawnSync('/usr/bin/sudo', ['-n', '--', '/bin/chmod', '-R', 'go-w', dir],
        { stdio: 'ignore', timeout: 5000 }).status, 0);
      writeFileSync(fixture, `#define TK_PREVIEW_ATTEST_DIR ${JSON.stringify(dir)}\n`
        + `#define main restricted_preview_main\n`
        + `#include ${JSON.stringify(join(source, 'restricted-preview.c'))}\n`
        + `#undef main\n`
        + `int main(void) { attest_metro("8085", (uid_t)${process.getuid()}); return 0; }\n`);
      await exec('/usr/bin/cc', ['-O2', '-Wall', '-Wextra', '-Werror', '-o', binary, fixture]);
      const run = spawnSync('/usr/bin/sudo', ['-n', '--', binary],
        { encoding: 'utf8', timeout: 5000 });
      assert.equal(run.status, 1);
      assert.match(run.stderr, /attestation cleanup bound exceeded/);
      assert.equal(readdirSync(dir).some(name => name.startsWith(`${process.pid}-`)), false);
    } finally {
      spawnSync('/usr/bin/sudo', ['-n', '--', '/bin/rm', '-rf', '--', dir], { stdio: 'ignore', timeout: 5000 });
      rmSync(base, { recursive: true, force: true });
    }
  });
