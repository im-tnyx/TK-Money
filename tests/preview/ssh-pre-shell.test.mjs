import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync, chmodSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const policy = join(root, '.devcontainer/ssh-pre-shell.conf');
const dockerfile = readFileSync(join(root, '.devcontainer/Dockerfile'), 'utf8');

test('image prepares a root-owned SSH pre-shell policy and per-node Match denial', () => {
  assert.match(dockerfile, /install -o root -g root -m 0644 .*ssh-pre-shell\.conf/);
  assert.match(dockerfile, /! grep -Eq .*Match\[\[:space:\]\]/);
  assert.match(dockerfile, /Match User node\\n    PermitUserRC no/);
  assert.match(readFileSync(policy, 'utf8'), /^PermitUserRC no\nPermitUserEnvironment no\n/m);
});

test('synthetic OpenSSH effective config denies user rc and authorized-key environment',
  { skip: process.platform !== 'linux' || !existsSync('/usr/sbin/sshd') || !existsSync('/usr/bin/ssh-keygen') }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'tk-preview-sshd-'));
    try {
      const key = join(dir, 'synthetic-host');
      const generated = spawnSync('/usr/bin/ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-f', key],
        { encoding: 'utf8', timeout: 5000 });
      assert.equal(generated.status, 0, generated.stderr);
      chmodSync(key, 0o600);
      const config = join(dir, 'sshd_config');
      writeFileSync(config, [
        `Include ${policy}`, `HostKey ${key}`,
        'Match User node', '    PermitUserRC no',
        // A later matching stanza must not restore user-controlled startup.
        'Match User node', '    PermitUserRC yes', '',
      ].join('\n'));
      const result = spawnSync('/usr/sbin/sshd', ['-T', '-f', config,
        '-C', 'user=node,host=localhost,addr=127.0.0.1'],
      { encoding: 'utf8', timeout: 5000 });
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /^permituserrc no$/m);
      assert.match(result.stdout, /^permituserenvironment no$/m);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
