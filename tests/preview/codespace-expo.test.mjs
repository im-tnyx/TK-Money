import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';
import { test } from 'node:test';
import {
  isMobileCommand, metroChildEnvironment, metroReady, parseStartTicks, recordMatches, previewAction,
  tunnelReady, validExpoGoTunnel, validWhoami, restrictedRuntimeCommand,
} from '../../scripts/codespaces/start-codespace-expo.mjs';
import { runtimeMetroUid } from '../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs';

test('manual worker launcher accepts only fixed Expo operations and a restricted UID', () => {
  const identity = { owner: 'synthetic-owner', slug: 'synthetic-app',
    projectId: '11111111-1111-4111-8111-111111111111' };
  const launcher = '/usr/local/libexec/tk-money-preview/restricted-preview';
  assert.deepEqual(restrictedRuntimeCommand('install', identity),
    [launcher, ['install', identity.owner, identity.slug, identity.projectId]]);
  assert.deepEqual(restrictedRuntimeCommand('metro', identity, 8083),
    [launcher, ['metro', identity.owner, identity.slug, identity.projectId, '8083']]);
  assert.throws(() => restrictedRuntimeCommand('metro', identity, 8086), /OPERATION_DENIED/);
  assert.throws(() => restrictedRuntimeCommand('exec', identity), /OPERATION_DENIED/);
  assert.equal(runtimeMetroUid(() => 'tkpreview:x:2001:2001::/home/tkpreview:/usr/sbin/nologin\n', true), 2001);
  assert.throws(() => runtimeMetroUid(() => '', true), /WORKER_IDENTITY_DENIED/);
  assert.throws(() => runtimeMetroUid(() => `tkpreview:x:${process.getuid()}:2001::/home/tkpreview:/usr/sbin/nologin\n`, true),
    /WORKER_IDENTITY_DENIED/);
});

async function withServer(handler, check) {
  const server = createServer(handler);
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  try { await check(server.address().port); }
  finally { await new Promise((ok) => server.close(ok)); }
}

test('interactive Metro child process always receives a valid CI boolean string', () => {
  const parent = { CI: '', NODE_ENV: 'development', GITHUB_TOKEN: 'fixture', GH_TOKEN: 'fixture',
    EXPO_TOKEN: 'fixture', CODESPACES_TOKEN: 'fixture', PR_READ_TOKEN: 'fixture' };
  const child = metroChildEnvironment(parent);
  assert.equal(child.CI, 'false');
  assert.equal(child.EXPO_NO_TELEMETRY, '1');
  assert.equal(child.NODE_ENV, 'development');
  for (const key of ['GITHUB_TOKEN', 'GH_TOKEN', 'EXPO_TOKEN', 'CODESPACES_TOKEN', 'PR_READ_TOKEN']) {
    assert.equal(child[key], undefined);
    assert.equal(parent[key], 'fixture');
  }
  assert.equal(parent.CI, '', 'parent process environment must not be mutated');
  assert.equal(metroChildEnvironment({ CI: 'true' }).CI, 'false',
    'Codespaces preview must remain interactive even if inherited CI is true');
});

test('validates Expo Go tunnel instead of trusting an arbitrary deep link', () => {
  assert.equal(validExpoGoTunnel('exp://tunnel.on.expo.app'), true);
  assert.equal(validExpoGoTunnel('exps://abc.exp.direct/path'), true);
  for (const link of ['http://tunnel.on.expo.app', 'exp://127.0.0.1:8081',
    'exp://on.expo.app.evil.example', 'exp://untrusted.example',
    'exp://user:password@tunnel.on.expo.app', null]) {
    assert.equal(validExpoGoTunnel(link), false);
  }
});

test('only the existing TK Money owner account can start a signed Expo tunnel', () => {
  assert.equal(validWhoami({ status: 0, stdout: 'tnyx-23\n' }, 'tnyx-23'), true);
  assert.equal(validWhoami({ status: 0, stdout: 'a'.repeat(100) + '\n' }, 'a'.repeat(100)), true);
  assert.equal(validWhoami({ status: 0, stdout: 'a'.repeat(101) + '\n' }, 'a'.repeat(101)), false);
  assert.equal(validWhoami({ status: 0, stdout: 'owner.dot\n' }, 'owner.dot'), false);
  assert.equal(validWhoami({ status: 0, stdout: '-leading\n' }, '-leading'), false);
  assert.equal(validWhoami({ status: 0, stdout: 'tnyx' }), false);
  assert.equal(validWhoami({ status: 0, stdout: 'another-account' }), false);
  assert.equal(validWhoami({ status: 0, stdout: 'Not logged in\n' }), false);
  assert.equal(validWhoami({ status: 1, stdout: 'tnyx-23' }), false);
  assert.equal(validWhoami({ status: null, error: new Error('timeout') }), false);
});

test('PID reuse, foreign cwd and unrelated Metro command are rejected', () => {
  const rec = { pid: 200, startTicks: '9001' };
  const proc = { startTicks: '9001', cwd: '/workspaces/TK-Money', command: 'npm run mobile' };
  assert.equal(recordMatches(rec, proc, '/workspaces/TK-Money'), true);
  assert.equal(recordMatches(rec, { ...proc, startTicks: '9002' }, '/workspaces/TK-Money'), false);
  assert.equal(recordMatches(rec, { ...proc, cwd: '/wrong' }, '/workspaces/TK-Money'), false);
  assert.equal(recordMatches(rec, { ...proc, command: 'npm run dev' }, '/workspaces/TK-Money'), false);
  assert.equal(isMobileCommand('node /usr/local/bin/npm run mobile'), true);
  // Real Node 22 npm executable resolves to npm-cli.js in /proc/<pid>/cmdline.
  assert.equal(isMobileCommand('node /opt/nvm/versions/node/v22.16.0/lib/node_modules/npm/bin/npm-cli.js run mobile'), true);
  assert.equal(isMobileCommand('npm-cli.js run mobile -- --tunnel'), true);
  assert.equal(isMobileCommand('node /tmp/npm-cli.js run mobile-other'), false);
  assert.equal(isMobileCommand('npm run mobile-other'), false);
});

test('managed process stays unchanged on healthy refresh and recovery requires ownership', () => {
  const record = { pid: 1201, startTicks: '9001' };
  assert.equal(previewAction(record, true, true), 'reuse');
  assert.deepEqual(record, { pid: 1201, startTicks: '9001' });
  assert.equal(previewAction(record, true, false), 'recover');
  assert.equal(previewAction(record, false, true), 'recover');
  assert.equal(previewAction(null, false, false), 'start');
  const starter = readFileSync(new URL('../../scripts/codespaces/start-codespace-expo.mjs', import.meta.url), 'utf8');
  // Both checks must use the selected retry policy; ordinary callers keep
  // strict ownership verification, and only fresh startup opts in.
  const tunnel = starter.slice(starter.indexOf('async function ownedTunnel('),
    starter.indexOf('async function portIsFree('));
  assert.match(tunnel, /async function ownedTunnel\(record, retry = retryOwnership\)/);
  assert.match(tunnel, /if \(!\(await verifyListener\(record, retry\)\) \|\| !\(await metroReady\(port\)\)\) return null;/);
  assert.match(tunnel, /const url = await tunnelUrl\(port\);\s+return await verifyListener\(record, retry\) \? url : null;/);
  assert.match(starter, /async function verifyListener\(record, retry = retryOwnership\)/);
  assert.match(starter, /await retry\(\(\) => inspectManagedMetro\(record, ROOT\)\)/);
  assert.match(starter, /const previousTunnel = managed\s*\? \(checkpoint \? await eventTunnel\(managed\) : await ownedTunnel\(managed\)\) : null;/);
  assert.equal((starter.match(/ownedTunnel\(record, retryStartupOwnership\)/g) ?? []).length, 1);
  assert.match(starter, /await stopManaged\(current\);/);
  assert.match(starter, /if \(action === 'reuse'\)/);
  assert.match(starter, /if \(action === 'recover'\)/);
});

test('Linux /proc start tick parser handles malformed input', () => {
  assert.equal(parseStartTicks('invalid'), null);
  assert.equal(parseStartTicks('1 (npm run mobile) S ' +
    Array.from({ length: 19 }, (_, i) => String(i + 1)).join(' ')), '19');
});

test('Metro requires its exact status marker', async () => {
  await withServer((req, res) => res.end(req.url === '/status'
    ? 'packager-status:running' : ''), async (port) => assert.equal(await metroReady(port), true));
  await withServer((_req, res) => res.end('not Metro'),
    async (port) => assert.equal(await metroReady(port), false));
});

test('Expo deep-link endpoint rejects wrong or unavailable tunnel', async () => {
  await withServer((_req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ url: 'exps://test.on.expo.app' }));
  }, async (port) => assert.equal(await tunnelReady(port), true));
  await withServer((_req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ url: 'exp://127.0.0.1:8081' }));
  }, async (port) => assert.equal(await tunnelReady(port), false));
  await withServer((_req, res) => { res.statusCode = 503; res.end('offline'); },
    async (port) => assert.equal(await tunnelReady(port), false));
});

test('closed port is not Metro or tunnel-ready', async () => {
  assert.equal(await metroReady(1), false);
  assert.equal(await tunnelReady(1), false);
});


function resolvedFixture(identity) {
  const script = `const configure = require('./app.config.js');
    console.log(JSON.stringify(configure({ config: require('./app.json').expo })));`;
  const result = spawnSync(process.execPath, ['-e', script], {
    cwd: new URL('../../', import.meta.url), encoding: 'utf8', timeout: 15000,
    env: { PATH: process.env.PATH, EXPO_OWNER: identity.owner, EXPO_SLUG: identity.slug,
      EAS_PROJECT_ID: identity.projectId },
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('Expo config binds the explicit production fixture identity', () => {
  const expo = resolvedFixture({ owner: 'tnyx-23', slug: 'tanik',
    projectId: '2c9820da-ab05-4bd0-9cf5-f6c646667cc5' });
  assert.equal(expo.name, 'Tanik');
  assert.equal(expo.slug, 'tanik');
  assert.equal(expo.owner, 'tnyx-23');
  assert.equal(expo.extra.eas.projectId, '2c9820da-ab05-4bd0-9cf5-f6c646667cc5');
  assert.equal(expo.updates.url, 'https://u.expo.dev/2c9820da-ab05-4bd0-9cf5-f6c646667cc5');
  assert.deepEqual(expo.runtimeVersion, { policy: 'fingerprint' });
});

test('Expo config independently accepts another valid deployment identity', () => {
  const identity = { owner: 'other-owner', slug: 'other-slug',
    projectId: '11111111-1111-4111-8111-111111111111' };
  const expo = resolvedFixture(identity);
  assert.equal(expo.owner, identity.owner);
  assert.equal(expo.slug, identity.slug);
  assert.equal(expo.extra.eas.projectId, identity.projectId);
  assert.equal(expo.updates.url, `https://u.expo.dev/${identity.projectId}`);
  assert.deepEqual(expo.runtimeVersion, { policy: 'fingerprint' });
});
