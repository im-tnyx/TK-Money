import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomInt } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const sourceScript = readFileSync(new URL('../../.github/scripts/codespaces/sync-pr-codespaces-preview.sh',
  import.meta.url), 'utf8');
const checkScript = readFileSync(new URL('../../.github/scripts/codespaces/check-pr-codespaces-preview.sh',
  import.meta.url), 'utf8');
const environment = home => ({ PATH: process.env.PATH, HOME: home, LANG: 'C', LC_ALL: 'C',
  GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' });

test('first managed checkout admits only an exact bundle and starts from its verified base', () => {
  const fixture = mkdtempSync('/tmp/tk-managed-checkout-');
  const source = join(fixture, 'source');
  const managed = join(fixture, 'managed');
  const env = environment(fixture);
  const git = (cwd, ...args) => execFileSync('git', args, {
    cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  try {
    mkdirSync(source);
    mkdirSync(managed);
    git(source, 'init', '-b', 'main', '--template=');
    git(source, 'config', 'user.name', 'Synthetic Fixture');
    git(source, 'config', 'user.email', 'fixture@example.invalid');
    writeFileSync(join(source, 'README.md'), 'trusted base\n');
    git(source, 'add', '.');
    git(source, 'commit', '-m', 'synthetic base');
    const base = git(source, 'rev-parse', 'HEAD');
    writeFileSync(join(source, 'src.txt'), 'synthetic selected revision\n');
    git(source, 'add', '.');
    git(source, 'commit', '-m', 'synthetic head');
    const head = git(source, 'rev-parse', 'HEAD');
    git(source, 'update-ref', 'refs/tk-preview/base', base);
    git(source, 'update-ref', 'refs/tk-preview/selected', head);
    git(managed, 'init', '--template=');
    git(managed, 'remote', 'add', 'origin', 'https://github.com/im-tnyx/TK-Money');
    const expectedRoot = '/var/lib/tk-money-preview/checkout';
    assert.equal(sourceScript.includes(`readonly project_root="${expectedRoot}"`), true);
    assert.equal(checkScript.includes(`readonly root="${expectedRoot}"`), true);
    const check = checkScript.replace(`readonly root="${expectedRoot}"`, `readonly root="${managed}"`);
    const identity = ['im-tnyx/TK-Money', '1475367706', '271889561'];
    const preflight = spawnSync('bash', ['-s', '--', head, ...identity], { input: check, env, encoding: 'utf8' });
    assert.equal(preflight.status, 0, preflight.stderr);
    assert.match(preflight.stdout, /REFRESH_REQUIRED/);

    const remote = join('/tmp', `tk-money-preview-${head}-${randomInt(1, 1_000_000_000)}`);
    mkdirSync(remote, { mode: 0o700 });
    const bundle = join(remote, 'source.bundle');
    git(source, 'bundle', 'create', bundle, 'refs/tk-preview/base', 'refs/tk-preview/selected');
    chmodSync(bundle, 0o600);
    const hash = createHash('sha256').update(readFileSync(bundle)).digest('hex');
    const script = `run_trusted_source_scope() { printf 'SCOPE:%s:%s:%s\\n' "$1" "$2" "$3"; }\n`
      + `run_trusted_metro_sync() { printf 'SYNC:%s:%s:%s\\n' "$1" "$2" "$3"; }\n`
      + sourceScript.replace(`readonly project_root="${expectedRoot}"`, `readonly project_root="${managed}"`);
    try {
      const deniedHash = hash[0] === '0' ? '1' + hash.slice(1) : '0' + hash.slice(1);
      const rejected = spawnSync('bash', ['-s', '--', head, '26', bundle, deniedHash,
        '--manual', base, base, ...identity], { input: script, env, encoding: 'utf8' });
      assert.notEqual(rejected.status, 0);
      assert.notEqual(spawnSync('git', ['rev-parse', '--verify', 'HEAD^{commit}'],
        { cwd: managed, env }).status, 0);
      const run = spawnSync('bash', ['-s', '--', head, '26', bundle, hash, '--manual', base, base, ...identity], {
        input: script, env, encoding: 'utf8', maxBuffer: 1024 * 1024,
      });
      assert.equal(run.status, 0, run.stderr);
      assert.match(run.stdout, new RegExp(`SCOPE:${base}:${head}:${base}`));
      assert.match(run.stdout, new RegExp(`SYNC:${base}:${head}:--manual`));
      assert.equal(git(managed, 'rev-parse', 'HEAD'), base);
      assert.equal(git(managed, 'rev-parse', 'FETCH_HEAD'), head);
      assert.equal(git(managed, 'status', '--porcelain=v1', '--untracked-files=normal'), '');
    } finally { rmSync(remote, { recursive: true, force: true }); }
  } finally { rmSync(fixture, { recursive: true, force: true }); }
});
