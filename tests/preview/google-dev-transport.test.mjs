import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, linkSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../scripts/native/google-dev-transport.py', import.meta.url));
function withFixture(work) {
  const root = mkdtempSync(join(tmpdir(), 'tanik-google-transport-test-'));
  try { work(root); } finally { rmSync(root, { recursive: true, force: true }); }
}
function command(mode, source, output, env = {}) {
  return spawnSync('python3', [script, mode, source, output], {
    env: { ...process.env, ...env }, encoding: 'utf8', timeout: 10000,
  });
}
test('only four bounded input entries can be packed and extracted', () => withFixture(root => {
  const input = join(root, 'input'); mkdirSync(input);
  for (const name of ['Tanik-debug.apk', 'build-info.json', 'debug-dependencies.log', 'release-dependencies.log'])
    writeFileSync(join(input, name), 'synthetic-only');
  const archive = join(root, 'input.zip'), output = join(root, 'output');
  assert.equal(command('pack', input, archive).status, 0);
  assert.equal(command('unpack', archive, output).status, 0);
  assert.equal(readdirSync(output).length, 4);
  assert.notEqual(command('unpack', archive, output).status, 0);
  assert.notEqual(command('pack', input, archive).status, 0);
  assert.equal(readFileSync(join(output,'Tanik-debug.apk'),'utf8'), 'synthetic-only');
  const extra = join(root,'other.apk');
  linkSync(join(input,'Tanik-debug.apk'),extra);
  assert.notEqual(command('pack', input, join(root,'linked.zip')).status, 0);
  rmSync(extra);
  const alias=join(root,'alias');
  symlinkSync(input,alias,'dir');
  assert.notEqual(command('pack', alias, join(root,'alias.zip')).status, 0);
  const corrupt=join(root,'corrupt.zip');
  writeFileSync(corrupt,'synthetic invalid archive');
  const partial=join(root,'partial');
  assert.notEqual(command('unpack',corrupt,partial).status,0);
  assert.equal(existsSync(partial),false);
  writeFileSync(join(input, 'unexpected-secret'), 'synthetic-only');
  assert.notEqual(command('pack', input, join(root, 'denied.zip')).status, 0);
}));
test('recipient certificate fingerprint is pinned; wrong recipient is denied', () => withFixture(root => {
  const cert = join(root, 'recipient.pem'), key = join(root, 'private.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:3072', '-nodes', '-days', '1',
    '-subj', '/CN=synthetic-transport-test', '-keyout', key, '-out', cert], { stdio: 'ignore', timeout: 10000 });
  const pem = readFileSync(cert, 'utf8');
  const der = Buffer.from(pem.replace(/-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\s/g, ''), 'base64');
  const digest = createHash('sha256').update(der).digest('hex');
  const env = { TANIK_TRANSPORT_CERT_PEM: pem, TANIK_TRANSPORT_CERT_SHA256: digest,
    TANIK_TRANSPORT_PRIVATE_KEY_PEM: readFileSync(key, 'utf8') };
  const input = join(root, 'synthetic.txt'), encrypted = join(root, 'synthetic.cms'), recovered = join(root, 'recovered.txt');
  writeFileSync(input, 'synthetic-only');
  assert.equal(command('encrypt', input, encrypted, env).status, 0);
  assert.equal(command('decrypt', encrypted, recovered, env).status, 0);
  assert.notEqual(command('decrypt', encrypted, recovered, env).status, 0);
  assert.notEqual(command('encrypt', input, encrypted, env).status, 0);
  assert.equal(readFileSync(recovered, 'utf8'), 'synthetic-only');
  assert.notEqual(command('encrypt', input, join(root, 'denied.cms'),
    { ...env, TANIK_TRANSPORT_CERT_SHA256: 'f'.repeat(64) }).status, 0);
  const wrongCert = join(root, 'wrong.pem'), wrongKey = join(root, 'wrong-key.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:3072', '-nodes', '-days', '1',
    '-subj', '/CN=synthetic-wrong-recipient', '-keyout', wrongKey, '-out', wrongCert], { stdio: 'ignore', timeout: 10000 });
  assert.notEqual(command('decrypt', encrypted, join(root, 'wrong-output.txt'),
    { ...env, TANIK_TRANSPORT_PRIVATE_KEY_PEM: readFileSync(wrongKey, 'utf8') }).status, 0);
  assert.equal(existsSync(join(root,'wrong-output.txt')),false);
  assert.deepEqual(readdirSync(root).filter(name=>name.startsWith('tanik-google-transport-')),[]);
  const altered = Buffer.from(readFileSync(encrypted));
  altered[Math.floor(altered.length / 2)] ^= 1;
  writeFileSync(join(root, 'tampered.cms'), altered);
  assert.notEqual(createHash('sha256').update(altered).digest('hex'),
    createHash('sha256').update(readFileSync(encrypted)).digest('hex'));
  const workflow = readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml', import.meta.url), 'utf8');
  assert.match(workflow, /test "\$\(sha256sum "\$input\/prebuilt\.cms" \| cut -d ' ' -f1\)" = "\$EXPECTED_CIPHER_SHA256"/);
}));
