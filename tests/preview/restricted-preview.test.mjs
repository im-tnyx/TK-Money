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
import projectConfig from '../../config/expo-project.cjs';
import { launchPersistentMetro, restrictedRuntimeCommand } from '../../scripts/codespaces/start-codespace-expo.mjs';
import { classifyRecord, currentBootId, kernelGroupListener, listenerDetails, metroGroup,
  processStat, processUid, readLaunchAttestation, readMetroCustodySnapshot, requireRunningMetroCustody,
  requireSettledMetroCustody, validateLaunchAttestation, workerGroupExclusive } from
  '../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs';

const { resolveExpoProject } = projectConfig;
const exec = promisify(execFile);
const source = resolve(fileURLToPath(import.meta.url), '../../../scripts/codespaces');

test('root-owned SSH shell candidate ignores writable Bash hooks and inherited token', async (t) => {
  if (process.platform !== 'linux' || process.getuid() !== 1000) {
    t.skip('Requires Linux running under UID 1000');
    return;
  }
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
  { skip: process.platform !== 'linux' || process.env.TK_PREVIEW_SYNTHETIC !== '1' }, async (t) => {
    const freePorts = [8085, 8084, 8083, 8082, 8081]
      .filter(candidate => listenerDetails(candidate).size === 0);
    const [port, foreignPort] = freePorts;
    if (!port || !foreignPort) {
      t.skip('Requires two free candidate Metro ports in 8081-8085');
      return;
    }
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
      assert.equal(listenerDetails(foreignPort).size, 0);
      await new Promise((ok, fail) => foreign.once('error', fail)
        .listen(foreignPort, '127.0.0.1', ok));
      try { assert.equal(kernelGroupListener(foreignPort, group, pid, 65534), 'FOREIGN'); }
      finally { await new Promise(done => foreign.close(done)); }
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

test('restricted Expo slug and owner validators match shared 100-char resolver boundaries',
  { skip: process.platform !== 'linux' }, async () => {
    const base = mkdtempSync('/tmp/tk-preview-ident-');
    const fixture = join(base, 'ident.c');
    const binary = join(base, 'ident');
    try {
      writeFileSync(fixture, `#define main restricted_preview_main\n`
        + `#include ${JSON.stringify(join(source, 'restricted-preview.c'))}\n`
        + `#undef main\n`
        + `int main(int argc, char **argv) {\n`
        + `  if (argc != 3) return 2;\n`
        + `  return (owner_ok(argv[1]) && slug_ok(argv[2])) ? 0 : 1;\n`
        + `}\n`);
      await exec('/usr/bin/cc', ['-O2', '-Wall', '-Wextra', '-Werror', '-o', binary, fixture]);
      const projectId = '11111111-1111-4111-8111-111111111111';
      for (const length of [64, 65, 100]) {
        const slug = `${'-_'}${'a'.repeat(length - 2)}`;
        const owner = `o${'b'.repeat(length - 1)}`;
        assert.equal(slug.length, length);
        assert.equal(owner.length, length);
        const resolved = resolveExpoProject({ EXPO_OWNER: owner, EXPO_SLUG: slug, EAS_PROJECT_ID: projectId });
        assert.equal(resolved.slug, slug);
        assert.equal(resolved.owner, owner);
        assert.deepEqual(restrictedRuntimeCommand('metro', resolved, 8081),
          ['/usr/local/libexec/tk-money-preview/restricted-preview', ['metro', owner, slug, projectId, '8081']]);
        const ok = spawnSync(binary, [owner, slug], { encoding: 'utf8', timeout: 5000 });
        assert.equal(ok.status, 0, `expected ${length}-char slug and owner to pass`);
      }
      const slug101 = 'a'.repeat(101);
      const owner101 = 'o'.repeat(101);
      assert.throws(() => resolveExpoProject({ EXPO_OWNER: 'tnyx-23', EXPO_SLUG: slug101, EAS_PROJECT_ID: projectId }), /EXPO_SLUG/);
      assert.throws(() => resolveExpoProject({ EXPO_OWNER: owner101, EXPO_SLUG: 'tanik', EAS_PROJECT_ID: projectId }), /EXPO_OWNER/);
      assert.equal(spawnSync(binary, ['tnyx-23', slug101], { timeout: 5000 }).status, 1);
      assert.equal(spawnSync(binary, [owner101, 'tanik'], { timeout: 5000 }).status, 1);
      for (const [owner, slug] of [
        ['tnyx-23', ''],
        ['tnyx-23', 'slug.dot'],
        ['tnyx-23', 'slug/slash'],
        ['tnyx-23', 'slug?query'],
        ['-leading-dash', 'tanik'],
        ['owner.dot', 'tanik'],
      ]) {
        assert.throws(() => resolveExpoProject({ EXPO_OWNER: owner, EXPO_SLUG: slug, EAS_PROJECT_ID: projectId }), /EXPO_/);
        assert.equal(spawnSync(binary, [owner, slug], { timeout: 5000 }).status, 1);
      }
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

test('atomic attestation publication never exposes partial JSON, preserves no-replacement, and cleans staging',
  { skip: process.platform !== 'linux' || process.env.TK_PREVIEW_SYNTHETIC !== '1' }, async () => {
    const base = mkdtempSync('/tmp/tk-preview-attest-atomic-');
    const dir = join(base, 'root-owned');
    const raceSource = join(base, 'race.c');
    const raceBinary = join(base, 'race');
    const collisionSource = join(base, 'collision.c');
    const collisionBinary = join(base, 'collision');
    const cleanupSource = join(base, 'cleanup.c');
    const cleanupBinary = join(base, 'cleanup');
    const sudo = args => {
      const result = spawnSync('/usr/bin/sudo', ['-n', '--', ...args], { encoding: 'utf8', timeout: 5000 });
      assert.equal(result.status, 0, result.stderr);
      return result;
    };
    try {
      sudo(['/usr/bin/install', '-d', '-o', 'root', '-m', '0755', dir]);
      writeFileSync(raceSource, `#define _GNU_SOURCE\n`
        + `#define TK_PREVIEW_ATTEST_DIR ${JSON.stringify(dir)}\n`
        + `#define main restricted_preview_main\n`
        + `#include ${JSON.stringify(join(source, 'restricted-preview.c'))}\n`
        + `#undef main\n`
        + `#include <sys/wait.h>\n`
        + `int main(void) {\n`
        + `  int dirfd = open(TK_PREVIEW_ATTEST_DIR, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);\n`
        + `  if (dirfd < 0) return 2;\n`
        + `  pid_t last_pid = 0; char last_ticks[32] = {0}; int observed = 0;\n`
        + `  for (int i = 0; i < 30; i++) {\n`
        + `    int go[2]; if (pipe(go)) return 3;\n`
        + `    pid_t child = fork(); if (child < 0) return 4;\n`
        + `    if (child == 0) {\n`
        + `      close(go[1]); char b; if (read(go[0], &b, 1) != 1) _exit(5);\n`
        + `      close(go[0]); attest_metro("8085", (uid_t)${process.getuid()}); _exit(0);\n`
        + `    }\n`
        + `    close(go[0]);\n`
        + `    char ticks[32], state, name[96];\n`
        + `    if (!proc_ticks(child, ticks, sizeof(ticks), &state)) return 6;\n`
        + `    snprintf(name, sizeof(name), "%ld-%s.json", (long)child, ticks);\n`
        + `    if (write(go[1], "1", 1) != 1) return 7;\n`
        + `    close(go[1]);\n`
        + `    int done = 0, st_code = 0, saw_complete = 0;\n`
        + `    for (;;) {\n`
        + `      int fd = openat(dirfd, name, O_RDONLY | O_NOFOLLOW | O_CLOEXEC);\n`
        + `      if (fd >= 0) {\n`
        + `        struct stat fst; char buf[512]; ssize_t n;\n`
        + `        if (fstat(fd, &fst) || !S_ISREG(fst.st_mode) || fst.st_uid != 0 || (fst.st_mode & 0777) != 0644 || fst.st_size <= 0) { close(fd); return 8; }\n`
        + `        n = read(fd, buf, sizeof(buf) - 1); close(fd);\n`
        + `        if (n <= 0 || n != fst.st_size || buf[0] != '{' || buf[n - 1] != '\\n' || buf[n - 2] != '}') return 9;\n`
        + `        buf[n] = 0;\n`
        + `        if (!strstr(buf, "\\"root\\":\\"/var/lib/tk-money-preview/checkout\\"")) return 10;\n`
        + `        saw_complete = 1;\n`
        + `      } else if (errno != ENOENT) { return 11; }\n`
        + `      if (!done) {\n`
        + `        pid_t w = waitpid(child, &st_code, WNOHANG);\n`
        + `        if (w == child) { done = 1; if (!WIFEXITED(st_code) || WEXITSTATUS(st_code) != 0) return 12; }\n`
        + `        else if (w < 0) return 13;\n`
        + `      } else if (saw_complete) { break; }\n`
        + `    }\n`
        + `    observed++; last_pid = child; strcpy(last_ticks, ticks);\n`
        + `  }\n`
        + `  printf("%ld %s %d\\n", (long)last_pid, last_ticks, observed);\n`
        + `  close(dirfd); return 0;\n`
        + `}\n`);
      await exec('/usr/bin/cc', ['-O2', '-Wall', '-Wextra', '-Werror', '-o', raceBinary, raceSource]);
      const raceRun = sudo([raceBinary]);
      const [lastPidText, lastTicks, observedCount] = raceRun.stdout.trim().split(' ');
      assert.equal(observedCount, '30');
      const finalRecord = readLaunchAttestation(Number(lastPidText), lastTicks, dir);
      assert.equal(finalRecord.port, 8085);
      assert.equal(readdirSync(dir).some(name => name.startsWith('.tmp-')), false);

      writeFileSync(collisionSource, `#define TK_PREVIEW_ATTEST_DIR ${JSON.stringify(dir)}\n`
        + `#define main restricted_preview_main\n`
        + `#include ${JSON.stringify(join(source, 'restricted-preview.c'))}\n`
        + `#undef main\n`
        + `int main(void) {\n`
        + `  char ticks[32], state, file[96];\n`
        + `  if (!proc_ticks(getpid(), ticks, sizeof(ticks), &state)) return 2;\n`
        + `  snprintf(file, sizeof(file), "%ld-%s.json", (long)getpid(), ticks);\n`
        + `  int dirfd = open(TK_PREVIEW_ATTEST_DIR, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);\n`
        + `  if (dirfd < 0) return 3;\n`
        + `  int fd = openat(dirfd, file, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644);\n`
        + `  if (fd < 0) return 4;\n`
        + `  const char *sentinel = "{\\"sentinel\\":true}\\n";\n`
        + `  if (write(fd, sentinel, strlen(sentinel)) != (ssize_t)strlen(sentinel) || close(fd)) return 5;\n`
        + `  close(dirfd);\n`
        + `  printf("%s\\n", file); fflush(stdout);\n`
        + `  attest_metro("8085", (uid_t)${process.getuid()});\n`
        + `  return 0;\n`
        + `}\n`);
      await exec('/usr/bin/cc', ['-O2', '-Wall', '-Wextra', '-Werror', '-o', collisionBinary, collisionSource]);
      const collision = spawnSync('/usr/bin/sudo', ['-n', '--', collisionBinary], { encoding: 'utf8', timeout: 5000 });
      assert.equal(collision.status, 1);
      assert.match(collision.stderr, /attestation collision/);
      const sentinelName = collision.stdout.trim();
      assert.equal(readFileSync(join(dir, sentinelName), 'utf8'), '{"sentinel":true}\n');
      assert.equal(readdirSync(dir).some(name => name.startsWith('.tmp-')), false);

      writeFileSync(cleanupSource, `#define TK_PREVIEW_ATTEST_DIR ${JSON.stringify(dir)}\n`
        + `#define main restricted_preview_main\n`
        + `#include ${JSON.stringify(join(source, 'restricted-preview.c'))}\n`
        + `#undef main\n`
        + `int main(void) { attest_metro("8085", (uid_t)${process.getuid()}); return 0; }\n`);
      await exec('/usr/bin/cc', ['-O2', '-Wall', '-Wextra', '-Werror', '-o', cleanupBinary, cleanupSource]);
      const activeTicks = readFileSync(`/proc/${process.pid}/stat`, 'utf8').split(') ').at(-1).split(' ')[19];
      const liveStage = `.tmp-${process.pid}-${activeTicks}.json`;
      const deadStage = '.tmp-2147000999-1.json';
      const srcStage = join(base, 'stage.json');
      writeFileSync(srcStage, '{"stage":true}\n');
      sudo(['/usr/bin/install', '-o', 'root', '-m', '0600', srcStage, join(dir, liveStage)]);
      sudo(['/usr/bin/install', '-o', 'root', '-m', '0600', srcStage, join(dir, deadStage)]);
      sudo([cleanupBinary]);
      const afterStage = readdirSync(dir);
      assert.equal(afterStage.includes(deadStage), false, 'stale staging file must be cleaned');
      assert.equal(afterStage.includes(liveStage), true, 'live staging file must be preserved');

      sudo(['/usr/bin/install', '-o', 'root', '-m', '0600', srcStage, join(dir, '.tmp-bad')]);
      const badStage = spawnSync('/usr/bin/sudo', ['-n', '--', cleanupBinary], { encoding: 'utf8', timeout: 5000 });
      assert.equal(badStage.status, 1);
      assert.match(badStage.stderr, /attestation filename unsafe/);
    } finally {
      spawnSync('/usr/bin/sudo', ['-n', '--', '/bin/rm', '-rf', '--', dir], { stdio: 'ignore', timeout: 5000 });
      rmSync(base, { recursive: true, force: true });
    }
  });

test('persistent Metro subreaper retains cross-UID custody and reaps orphaned descendant on shutdown',
  { skip: process.platform !== 'linux' || process.env.TK_PREVIEW_SYNTHETIC !== '1', timeout: 15000 }, async (t) => {
    const base = mkdtempSync('/tmp/tk-preview-persist-');
    const logPath = join(base, 'metro.log');
    const ready = join(base, 'ready');
    const release = join(base, 'release');
    const childDone = join(base, 'done');
    const { openSync, closeSync } = await import('node:fs');
    const logFd = openSync(logPath, 'w', 0o600);
    let supervisorPid, childPid;
    try {
      chmodSync(base, 0o777);
      const grandchildScript = join(base, 'grandchild.py');
      const parentScript = join(base, 'parent.py');
      writeFileSync(grandchildScript, [
        'import os, sys, time',
        'os.setsid()',
        'open(sys.argv[1], "w").close()',
        'deadline = time.monotonic() + 10',
        'while not os.path.exists(sys.argv[2]) and time.monotonic() < deadline:',
        '    time.sleep(0.02)',
        'open(sys.argv[3], "w").close()',
      ].join('\n'), { mode: 0o644 });
      writeFileSync(parentScript, [
        'import ctypes, subprocess, sys, time',
        'child_py, ready_p, release_p, done_p = sys.argv[1:]',
        'ctypes.CDLL(None).prctl(4, 0, 0, 0, 0)',
        'subprocess.Popen([sys.executable, "-I", "-S", child_py, ready_p, release_p, done_p], close_fds=True)',
        'time.sleep(15)',
      ].join('\n'), { mode: 0o644 });
      const command = ['/usr/bin/sudo', '-n', '--', '/usr/bin/setpriv',
        '--reuid=65534', '--regid=65534', '--clear-groups', '--no-new-privs',
        '/usr/bin/python3', '-I', '-S', parentScript, grandchildScript, ready, release, childDone];
      const { header } = launchPersistentMetro(8085, logFd, {
        cwd: base, stateDir: base, envSource: { PATH: '/usr/bin:/bin' }, command,
      });
      closeSync(logFd);
      const recordPath = join(base, 'metro.json');
      let launch;
      for (let i = 0; i < 60; i++) {
        const snap = readMetroCustodySnapshot(recordPath);
        if (snap?.launch) { launch = snap.launch; break; }
        await new Promise(r => setTimeout(r, 50));
      }
      assert.ok(launch);
      supervisorPid = launch.supervisorPid;
      childPid = launch.pid;
      assert.equal(launch.id, header.id);
      for (let i = 0; i < 60 && !existsSync(ready); i++) await new Promise(r => setTimeout(r, 50));
      assert.equal(existsSync(ready), true);
      const runningRecord = { pid: childPid, startTicks: launch.startTicks,
        bootId: header.bootId, port: 8085, custodyId: header.id };
      assert.ok(requireRunningMetroCustody(runningRecord, recordPath));
      spawnSync('/usr/bin/sudo', ['-n', '--', '/bin/kill', '-TERM', String(childPid)], { stdio: 'ignore', timeout: 5000 });
      await new Promise(r => setTimeout(r, 150));
      assert.throws(() => requireSettledMetroCustody(runningRecord, recordPath, false),
        /ACTIVE_METRO_CUSTODY_UNSETTLED|OWNERSHIP_RACE|ACTIVE_METRO_CUSTODY_LOST/);
      writeFileSync(release, 'go');
      let settled;
      for (let i = 0; i < 60; i++) {
        try { settled = requireSettledMetroCustody(runningRecord, recordPath, false); break; }
        catch (err) {
          if (!['OWNERSHIP_RACE', 'ACTIVE_METRO_CUSTODY_UNSETTLED', 'ACTIVE_METRO_CUSTODY_LOST'].includes(err?.code || err?.message)) throw err;
        }
        await new Promise(r => setTimeout(r, 50));
      }
      assert.ok(settled?.settled);
      assert.equal(settled.settled.adopted, true);
      assert.equal(existsSync(childDone), true);
      void t;
    } finally {
      writeFileSync(release, 'go');
      if (childPid) spawnSync('/usr/bin/sudo', ['-n', '--', '/bin/kill', '-KILL', String(childPid)], { stdio: 'ignore', timeout: 5000 });
      if (supervisorPid) spawnSync('/usr/bin/sudo', ['-n', '--', '/bin/kill', '-KILL', String(supervisorPid)], { stdio: 'ignore', timeout: 5000 });
      rmSync(base, { recursive: true, force: true });
    }
  });

test('signal-owned-metro validates 64-bit start ticks separately from PID bounds', () => {
  const script = [
    'import importlib.util, sys',
    `spec = importlib.util.spec_from_file_location("sig", ${JSON.stringify(join(source, 'signal-owned-metro.py'))})`,
    'mod = importlib.util.module_from_spec(spec)',
    'spec.loader.exec_module(mod)',
    'for ok in ("1", "2147483648", "9007199254740993", "18446744073709551615"):',
    '    assert mod.start_ticks(ok) == int(ok), ok',
    'for bad in ("", "0", "-1", "0123", "1.5", "18446744073709551616", "abc", 123):',
    '    try:',
    '        mod.start_ticks(bad)',
    '        raise AssertionError(f"accepted bad tick {bad!r}")',
    '    except SystemExit as e:',
    '        assert e.code == 3',
    'for bad_pid in ("0", "2147483648", "-5", "abc"):',
    '    try:',
    '        mod.positive(bad_pid)',
    '        raise AssertionError(f"accepted bad pid {bad_pid!r}")',
    '    except SystemExit as e:',
    '        assert e.code == 3',
    'print("TICKS_OK")',
  ].join('\n');
  const res = spawnSync('/usr/bin/python3', ['-B', '-I', '-S', '-c', script], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stdout.trim(), 'TICKS_OK');
});

test('streamed event Metro TERM and cross-UID command custody route through restricted launcher', () => {
  const starter = readFileSync(join(source, 'start-codespace-expo.mjs'), 'utf8');
  assert.match(starter, /export async function signalEventMetroGroup\(pid, group, name, checkpoint, useRestricted = streamed\)/);
  assert.match(starter, /const file = useRestricted \? RESTRICTED_LAUNCHER : '\/usr\/bin\/python3'/);
  assert.match(starter, /const args = useRestricted \? \['signal', String\(pid\), name\]/);
  const preflight = readFileSync(resolve(source, '../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs'), 'utf8');
  assert.match(preflight, /def deliver_term\(\):/);
  assert.match(preflight, /if requested and not delivered:\s+deliver_term\(\)/);
  assert.match(preflight, /except PermissionError:/);
  assert.match(preflight, /\[RESTRICTED_LAUNCHER, "signal", str\(child_pid\), "SIGTERM"\]/);
  assert.match(preflight, /input=json\.dumps\(\[\[child_pid, child_ticks\]\]\)\.encode\("ascii"\)/);
  const sigHandler = preflight.slice(preflight.indexOf('def request_term'), preflight.indexOf('def deliver_term'));
  assert.equal(sigHandler.includes('subprocess.run'), false, 'signal handler must stay async-signal-safe');
});

test('production installer source policy uses dedicated scratch HOME outside Expo auth HOME', () => {
  const launcher = readFileSync(join(source, 'restricted-preview.c'), 'utf8');
  const dockerfile = readFileSync(resolve(source, '../../.devcontainer/Dockerfile'), 'utf8');
  const startup = readFileSync(join(source, 'start-codespace-expo.mjs'), 'utf8');
  const commandAdapter = readFileSync(resolve(source, '../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs'), 'utf8');
  assert.match(launcher, /#define INSTALL_SCRATCH "\/var\/lib\/tk-money-preview\/install-runtime"/);
  assert.match(launcher, /#define SCRATCH "\/var\/lib\/tk-money-preview\/runtime"/);
  assert.doesNotMatch(launcher, /#define INSTALL_SCRATCH "\/var\/lib\/tk-money-preview\/runtime\//);
  assert.match(launcher, /const char \*scratch = install \? INSTALL_SCRATCH : SCRATCH;/);
  assert.match(launcher, /const char \*home = install \? INSTALL_SCRATCH : EXPO_RUNTIME_HOME;/);
  assert.match(launcher, /if \(!install\) expo_token = read_expo_token\(\);/);
  assert.match(launcher, /if \(!install\) \{[\s\S]*?setenv\("EXPO_NO_DOTENV", "1", 1\)[\s\S]*?setenv\("EXPO_TOKEN", expo_token, 1\)/);
  assert.match(launcher, /#define EXPO_TOKEN_DIR "\/etc\/tk-money-preview"/);
  assert.match(launcher, /O_RDONLY \| O_NOFOLLOW \| O_NONBLOCK \| O_CLOEXEC/);
  assert.match(launcher, /confine\(PREVIEW_ROOT, scratch, home, worker->pw_dir, false, install\);/);
  assert.match(launcher, /environment\(scratch, home, argv\[2\], argv\[3\], argv\[4\]\);/);
  assert.match(launcher, /confine\(PREVIEW_ROOT, scratch, home, worker->pw_dir, false, install\);[\s\S]*?drop\(uid, gid\);[\s\S]*?close_fds\(\);[\s\S]*?if \(install\)/);
  assert.match(dockerfile, /install -d -o tkpreview -g tkpreview -m 0700 \/var\/lib\/tk-money-preview\/install-runtime/);
  assert.match(startup, /stdio: streamed \? \['ignore', 'inherit', 'inherit'\] : 'inherit'/);
  assert.match(commandAdapter, /stdio: \[stdinFd \?\? 'ignore', capture \? 'pipe' : 'ignore'/);
});

test('real cross-UID signal-owned-metro helper terminates verified nobody session leader and rejects wrong ticks',
  { skip: process.platform !== 'linux' || process.env.TK_PREVIEW_SYNTHETIC !== '1' }, async () => {
    const code = 'import os, time; os.setsid(); print(os.getpid(), flush=True); time.sleep(30)';
    const child = spawn('/usr/bin/sudo', ['-n', '--', '/usr/bin/setpriv',
      '--reuid=65534', '--regid=65534', '--clear-groups', '--no-new-privs',
      '/usr/bin/python3', '-I', '-S', '-c', code], {
      env: { PATH: '/usr/bin:/bin' }, stdio: ['ignore', 'pipe', 'ignore'],
    });
    const closed = once(child, 'close');
    let pid;
    try {
      const [raw] = await once(child.stdout, 'data');
      pid = Number(raw.toString().trim());
      assert.equal(processUid(pid), 65534);
      const stat = processStat(pid);
      assert.ok(stat && stat.group === pid && stat.session === pid);
      const runHelper = (targetTicks) => spawnSync('/usr/bin/sudo', ['-n', '--',
        '/usr/bin/python3', '-B', '-I', '-S', '-c', [
          'import importlib.util, pwd, sys',
          `spec = importlib.util.spec_from_file_location("sig", ${JSON.stringify(join(source, 'signal-owned-metro.py'))})`,
          'mod = importlib.util.module_from_spec(spec)',
          'spec.loader.exec_module(mod)',
          'orig = pwd.getpwnam',
          'pwd.getpwnam = lambda name: orig("nobody") if name == "tkpreview" else orig(name)',
          'mod.main()',
        ].join('\n'), String(pid), 'SIGTERM'], {
        input: JSON.stringify([[pid, targetTicks]]),
        encoding: 'utf8', timeout: 5000,
      });
      // Wrong ticks denied with exit 3; child remains alive.
      assert.equal(runHelper('999999999999').status, 3);
      assert.ok(processStat(pid) && !['Z', 'X'].includes(processStat(pid).state));
      // Matching ticks terminates cross-UID session leader cleanly via pidfd.
      assert.equal(runHelper(stat.startTicks).status, 0);
      await closed;
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      await closed.catch(() => {});
    }
  });
