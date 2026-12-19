// Explicit opt-in fixture: synthetic files, process and existing nobody UID.
// No actual provider file, account session, Codespace lifecycle or Live action.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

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
      assert.equal(run(ticks).status, 0);
      await closed;
    } finally {
      if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      if (closed) await closed.catch(() => {});
      rmSync(base, { recursive: true, force: true });
    }
  });
