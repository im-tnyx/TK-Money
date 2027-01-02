import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync, chmodSync, rmSync, existsSync,
  mkdirSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const feature = join(root, '.devcontainer/features/preview-ssh-guard');
const policy = join(root, '.devcontainer/ssh-pre-shell.conf');
const dockerfile = readFileSync(join(root, '.devcontainer/Dockerfile'), 'utf8');
const devcontainer = JSON.parse(readFileSync(join(root, '.devcontainer/devcontainer.json'), 'utf8'));

test('sshd guard installs after the pinned feature; Dockerfile does not create an early config', () => {
  assert.deepEqual(JSON.parse(readFileSync(join(feature, 'devcontainer-feature.json'), 'utf8')).installsAfter,
    ['ghcr.io/devcontainers/features/sshd']);
  assert.ok(devcontainer.features['ghcr.io/devcontainers/features/sshd:1.1.0']);
  assert.ok(devcontainer.features['./features/preview-ssh-guard']);
  assert.doesNotMatch(dockerfile, /\/etc\/ssh\/sshd_config/);
  assert.match(dockerfile, /\/usr\/local\/share\/tk-money-preview\/ssh-pre-shell\.conf/);
  assert.match(readFileSync(join(feature, 'install.sh'), 'utf8'), /--config \/etc\/ssh\/sshd_config/);
  assert.equal(readFileSync(policy, 'utf8').trim().split(/\r?\n/).slice(-2).join('\n'),
    'PermitUserRC no\nPermitUserEnvironment no');
});

const enabled = process.platform === 'linux' && existsSync('/usr/sbin/sshd') &&
  existsSync('/usr/bin/ssh-keygen') && existsSync('/usr/bin/python3');

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'tk-preview-sshd-'));
  chmodSync(dir, 0o700);
  const include = join(dir, 'included');
  mkdirSync(include, { mode: 0o700 });
  const key = join(dir, 'hostkey');
  const generated = spawnSync('/usr/bin/ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-f', key],
    { encoding: 'utf8', timeout: 5000 });
  assert.equal(generated.status, 0, generated.stderr);
  chmodSync(key, 0o600);
  const config = join(dir, 'sshd_config');
  writeFileSync(config, 'Include ' + include + '/*.conf\nHostKey ' + key + '\nUsePAM no\n');
  chmodSync(config, 0o644);
  const shell = join(dir, 'trusted-shell');
  writeFileSync(shell, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const sshd = join(dir, 'sshd');
  copyFileSync('/usr/sbin/sshd', sshd);
  chmodSync(sshd, 0o755);
  const source = join(dir, 'policy');
  writeFileSync(source, readFileSync(policy), { mode: 0o644 });
  chmodSync(source, 0o644);
  const systemRc = join(dir, 'sshrc');
  const run = () => spawnSync('/usr/bin/python3', [join(feature, 'configure.py'),
    '--config', config, '--include-dir', include, '--policy', source,
    '--trusted-shell', shell, '--sshd', sshd, '--system-rc', systemRc,
    '--expected-uid', String(process.getuid()), '--trust-root', dir],
  { encoding: 'utf8', timeout: 15000 });
  return { dir, include, config, shell, systemRc, run, close: () => rmSync(dir, { recursive: true, force: true }) };
}

test('synthetic OpenSSH effective node config denies rc and authorized-key environment',
  { skip: !enabled }, () => {
    const f = fixture();
    try {
      const result = f.run();
      const diagnostic = result.status === 0 ? '' : spawnSync(join(f.dir, 'sshd'),
        ['-T', '-f', f.config, '-C', 'user=node,host=localhost,addr=127.0.0.1'],
        { encoding: 'utf8' }).stderr;
      assert.equal(result.status, 0, result.stderr + diagnostic);
      assert.match(readFileSync(f.config, 'utf8'), /Match User node\n    PermitUserRC no\n$/);
      assert.equal(readFileSync(join(f.include, '000-tk-money-preview.conf'), 'utf8'),
        'PermitUserRC no\nPermitUserEnvironment no\n');
    } finally { f.close(); }
  });

for (const [name, change] of [
  ['missing config', f => rmSync(f.config)],
  ['unreadable config', f => chmodSync(f.config, 0o000)],
  ['conflicting directive', f => writeFileSync(f.config,
    readFileSync(f.config, 'utf8') + 'PermitUserRC yes\n')],
  ['conflicting environment directive', f => writeFileSync(f.config,
    readFileSync(f.config, 'utf8') + 'PermitUserEnvironment yes\n')],
  ['Include after another directive', f => writeFileSync(f.config,
    'Port 2222\n' + readFileSync(f.config, 'utf8'))],
  ['unexpected included Match', f => writeFileSync(join(f.include, '10-override.conf'),
    'Match User node\n    PermitUserRC yes\n')],
  ['unexpected main Match', f => writeFileSync(f.config,
    readFileSync(f.config, 'utf8') + 'Match User node\n    PermitUserRC yes\n')],
  ['earlier included directive', f => writeFileSync(join(f.include, '00-override.conf'),
    'PermitUserEnvironment yes\n')],
  ['unsafe system rc', f => { writeFileSync(f.systemRc, 'exit 0\n'); chmodSync(f.systemRc, 0o666); }],
  ['writable configuration ancestor', f => chmodSync(f.include, 0o777)],
  ['unsafe trusted shell', f => chmodSync(f.shell, 0o777)],
]) {
  test('SSH guard fails closed on ' + name, { skip: !enabled }, () => {
    const f = fixture();
    try {
      change(f);
      const result = f.run();
      assert.notEqual(result.status, 0, name);
      assert.match(result.stderr, /SSH_STARTUP_GUARD_DENIED:/);
    } finally { f.close(); }
  });
}
