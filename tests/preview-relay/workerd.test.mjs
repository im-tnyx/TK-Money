// GitHub-hosted, disposable actual workerd integration; not part of the
// mobile unit-test glob. No production credentials or external service.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID, webcrypto } from 'node:crypto';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { AUDIENCE, REPO_ID, REPO, base64url, canonicalClaims } from '../../.github/scripts/codespaces/event-relay/protocol.mjs';

import { createManualIssuer } from '../../.github/scripts/codespaces/event-relay/issuer.mjs';
import { fenceRelayStop, reserveRelayAdmission } from '../../.github/scripts/codespaces/event-relay/control-client.mjs';
import { bindEventReceiver } from '../../.github/scripts/codespaces/event-relay/receiver.mjs';
import { openControllerEventLifecycle } from '../../.github/scripts/codespaces/event-relay/lifecycle.mjs';
import { readSession, writeSession, readPendingRefresh, beginPendingRefresh, retargetPendingRefresh,
  finishPendingRefresh } from '../../.github/scripts/codespaces/active-preview-session.mjs';
import { withStartupLock } from '../../scripts/codespaces/start-codespace-expo.mjs';

const toolchain = process.env.RELAY_TEST_TOOLCHAIN;
if (!toolchain || !isAbsolute(toolchain)) throw Error('ISOLATED_RELAY_TOOLCHAIN_REQUIRED');
const require = createRequire(join(toolchain, 'package.json'));
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');
const relayDir = fileURLToPath(new URL('../../.github/scripts/codespaces/event-relay/', import.meta.url));
const config = JSON.parse(await readFile(join(relayDir, 'wrangler.json'), 'utf8'));
assert.equal(config.vars.RELAY_ENABLED, 'false');
assert.equal(config.workers_dev, false);
assert.equal(config.preview_urls, false);
const { publicKey, privateKey } = await webcrypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
const pub = base64url(new Uint8Array(await webcrypto.subtle.exportKey('raw', publicKey)));
const secret = 'd'.repeat(64); // Only a synthetic HMAC fixture.
const enc = new TextEncoder();
const a = 'a'.repeat(40), b = 'b'.repeat(40), c = 'c'.repeat(40);
const branch = 'feat/finance-domain-foundation';
const repo = { id: REPO_ID, full_name: REPO, owner: { id: 271889561 } };
const origin = 'http://localhost';
const dispatch = { GITHUB_REPOSITORY_ID: '1475367706', GITHUB_REPOSITORY_OWNER_ID: '271889561', GITHUB_ACTOR_ID: '271889561',
  GITHUB_REPOSITORY: REPO, GITHUB_REF: 'refs/heads/main',
  GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_RUN_ATTEMPT: '1',
  GITHUB_ACTOR: 'im-tnyx', TRIGGERING_ACTOR: 'im-tnyx',
  GITHUB_WORKFLOW_REF: REPO + '/.github/workflows/expo-pr-preview.yml@refs/heads/main',
  GITHUB_SHA: a, PREVIEW_OPERATION: 'codespaces_live' };
const issuer = createManualIssuer({ dispatch, privateKey });
const stopIssuer = createManualIssuer({ dispatch: { ...dispatch, PREVIEW_OPERATION: 'codespaces_stop' }, privateKey });
const tuple = { pr: 31, branch, head: a, base: b, mergeBase: c, codespace: 'fixture-preview', codespaceId: 123 };
async function control(mf, authorization) {
  return mf.dispatchFetch(origin + '/control', { method: 'POST', headers: { authorization } });
}
async function inspect(mf) {
  const response = await control(mf, await issuer.inspect());
  assert.equal(response.status, 200);
  return response.json();
}
async function prepare(mf, overrides = {}) {
  const state = await inspect(mf);
  const iat = overrides.iat ?? Date.now() - 1;
  const proposal = await issuer.reserve(state.revision, tuple, {
    iat, exp: iat + 55_000, ...overrides,
  });
  const response = await control(mf, proposal.authorization);
  assert.equal(response.status, 200);
  return { claims: proposal.claims, header: await proposal.release(await response.json()) };
}
async function stop(mf, revision) {
  return control(mf, await stopIssuer.stop(revision ?? (await inspect(mf)).revision));
}
// Miniflare v5 requires the config-manifest workers array. Use its
// supported v4 converter and explicitly enumerate the actual module graph.
const workerModules = [config.main, 'relay.mjs', 'protocol.mjs'].map(path => ({
  type: 'ESModule', path: join(relayDir, path),
}));
function createRuntime(options) {
  return new Miniflare({ ...convertV4MiniflareOptions(options), enableDevRegistry: false });
}

async function ticket(overrides = {}) {
  const iat = Date.now() - 10;
  const claims = canonicalClaims({ aud: AUDIENCE, repo: REPO_ID,
    generation: randomUUID(), ...tuple, iat, exp: iat + 55_000, ...overrides });
  const payload = base64url(enc.encode(JSON.stringify(claims)));
  const text = 'v1.' + payload;
  const signature = await webcrypto.subtle.sign('Ed25519', privateKey, enc.encode(text));
  return { claims, header: 'Bearer ' + text + '.' + base64url(new Uint8Array(signature)) };
}
function event({ head = b, before = a, action = 'synchronize', number = 31 } = {}) {
  const at = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  return { action, number, repository: repo, before, after: head, pull_request: {
    number, state: action === 'closed' ? 'closed' : 'open', merged: false,
    user: { login: 'im-tnyx', id: 271889561 }, base: { ref: 'main', repo },
    head: { ref: branch, sha: head, repo }, updated_at: at,
    closed_at: action === 'closed' ? at : null,
  } };
}
function retarget(number = 31, from = 'main', to = 'release') {
  const body = event({ action: 'edited', number });
  body.changes = { base: { ref: { from } } };
  body.pull_request.base.ref = to;
  return body;
}
async function webhook(mf, body, overrides = {}) {
  const raw = JSON.stringify(body);
  const response = await mf.dispatchFetch(origin + '/webhook', {
    method: 'POST', body: raw, headers: { 'content-type': 'application/json',
      'x-github-event': 'pull_request',
      'x-hub-signature-256': 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex'),
      ...overrides },
  });
  return response.status;
}
function connect(mf, header) {
  return mf.dispatchFetch(origin + '/connect', { headers: { upgrade: 'websocket', authorization: header } });
}
function waitEvent(ws, type) {
  // Test assertion deadline only. Production Worker has no refresh timer.
  return new Promise((resolve, reject) => {
    const deadline = AbortSignal.timeout(8000);
    const cleanup = () => { ws.removeEventListener(type, onEvent); deadline.removeEventListener('abort', onAbort); };
    function onEvent(event) { cleanup(); resolve(event); }
    function onAbort() { cleanup(); reject(Error('WORKERD_EXPECTED_' + type.toUpperCase())); }
    ws.addEventListener(type, onEvent, { once: true });
    deadline.addEventListener('abort', onAbort, { once: true });
  });
}
function accept(response) {
  assert.equal(response.status, 101);
  const ws = response.webSocket;
  assert.ok(ws);
  const messages = [];
  ws.addEventListener('message', e => messages.push(JSON.parse(e.data)));
  ws.accept();
  return { ws, messages };
}
// Exercise the real loopback HTTP upgrade and native Node WebSocket for the
// failing terminal-close case, independently of dispatchFetch's response
// WebSocket bridge. Keep all original terminal assertions.
async function acceptWire(mf, header) {
  const url = new URL(await mf.ready);
  assert.equal(url.protocol, 'http:');
  assert.equal(url.hostname, '127.0.0.1');
  assert.ok(url.port);
  url.protocol = 'ws:';
  url.pathname = '/connect';
  const ws = new WebSocket(url, { headers: { authorization: header } });
  const messages = [];
  ws.addEventListener('message', e => messages.push(JSON.parse(e.data)));
  await waitEvent(ws, 'open');
  assert.equal(ws.readyState, WebSocket.OPEN);
  return { ws, messages };
}
async function setup(t, { enabled = true, persist } = {}) {
  // Match the candidate compatibility date and SQLite migration. This
  // exercises the real Worker entrypoint + standard WebSocket methods.
  let outboundAttempts = 0;
  const mf = createRuntime({
    modules: workerModules, modulesRoot: relayDir,
    compatibilityDate: config.compatibility_date, host: '127.0.0.1', port: 0,
    cf: false,
    durableObjects: { RELAY: { className: 'PreviewRelay', useSQLite: true } },
    ...(persist ? { resourcePersistencePath: persist } : {}),
    bindings: { ...config.vars, RELAY_ENABLED: enabled ? 'true' : 'false',
      WEBHOOK_SECRET: secret, ADMISSION_PUBLIC_KEY: pub },
    outboundService: () => { outboundAttempts++; throw Error('RELAY_OUTBOUND_DENIED'); },
  });
  t.after(async () => { await mf.dispose(); assert.equal(outboundAttempts, 0); });
  await mf.ready;
  return mf;
}

test('workerd: default-disabled relay denies signed requests', { timeout: 45_000 }, async t => {
  const mf = await setup(t, { enabled: false });
  assert.equal((await connect(mf, (await ticket()).header)).status, 404);
  assert.equal(await webhook(mf, event()), 404);
});

test('workerd: authenticated upgrade, signed hints, no offline replay and terminal revoke', { timeout: 45_000 }, async t => {
  const mf = await setup(t);
  assert.equal(await webhook(mf, event()), 204);
  assert.equal((await connect(mf, 'Bearer invalid')).status, 403);
  const admission = await prepare(mf);
  const { ws, messages } = await acceptWire(mf, admission.header);
  assert.equal((await connect(mf, admission.header)).status, 409);
  assert.equal(await webhook(mf, event(), { 'x-hub-signature-256': 'sha256=' + '0'.repeat(64) }), 403);
  assert.equal(await webhook(mf, event({ number: 9 })), 204);
  assert.equal(await webhook(mf, event({ head: a })), 204);
  const first = waitEvent(ws, 'message');
  assert.equal(await webhook(mf, event()), 204);
  await first;
  assert.deepEqual(messages, [{ v: 1, kind: 'refresh', generation: admission.claims.generation, pr: 31, head: b }]);
  const duplicate = waitEvent(ws, 'message');
  assert.equal(await webhook(mf, event(), { 'x-github-delivery': 'different-unsigned-header' }), 204);
  await duplicate;
  assert.equal(messages.length, 2);
  const second = waitEvent(ws, 'message');
  assert.equal(await webhook(mf, event({ head: c })), 204);
  await second;
  const terminal = waitEvent(ws, 'message'), closed = waitEvent(ws, 'close');
  const end = event({ action: 'closed', head: c });
  end.pull_request.merged = true;
  end.pull_request.head.repo = null;
  assert.equal(await webhook(mf, end), 204);
  // Separate the two observations so a close timeout cannot hide whether
  // the authenticated terminal hint itself arrived.
  const terminalEvent = await terminal;
  assert.deepEqual(JSON.parse(terminalEvent.data), {
    v: 1, kind: 'revoke', generation: admission.claims.generation, pr: 31, reason: 'closed',
  });
  const closeEvent = await closed;
  assert.equal(closeEvent.code, 1008);
  assert.equal(ws.readyState, WebSocket.CLOSED);
  assert.equal(closeEvent.wasClean, true);
  assert.deepEqual(messages, [
    { v: 1, kind: 'refresh', generation: admission.claims.generation, pr: 31, head: b },
    { v: 1, kind: 'refresh', generation: admission.claims.generation, pr: 31, head: b },
    { v: 1, kind: 'refresh', generation: admission.claims.generation, pr: 31, head: c },
    { v: 1, kind: 'revoke', generation: admission.claims.generation, pr: 31, reason: 'closed' },
  ]);
  assert.equal(await webhook(mf, event()), 204);
  assert.equal((await connect(mf, admission.header)).status, 409);
});

test('workerd: signed base retarget durably revokes selected generation and blocks reactivation',
  { timeout: 45_000 }, async t => {
    const mf = await setup(t), admission = await prepare(mf);
    const { ws, messages } = await acceptWire(mf, admission.header);
    assert.equal(await webhook(mf, retarget(99)), 204);
    assert.equal(await webhook(mf, retarget(), {
      'x-hub-signature-256': 'sha256=' + '0'.repeat(64) }), 403);
    const terminal = waitEvent(ws, 'message'), closed = waitEvent(ws, 'close');
    assert.equal(await webhook(mf, retarget(31, 'main', 'release+qa')), 204);
    assert.deepEqual(JSON.parse((await terminal).data), { v: 1, kind: 'revoke',
      generation: admission.claims.generation, pr: 31, reason: 'base-retarget' });
    const peer = await closed;
    assert.equal(peer.code, 1008);
    assert.equal(peer.wasClean, true);
    assert.equal(ws.readyState, WebSocket.CLOSED);
    assert.equal((await inspect(mf)).state, 'idle');
    assert.equal(await webhook(mf, event()), 204);
    assert.equal(await webhook(mf, retarget(31, 'release', 'main')), 204);
    assert.equal((await connect(mf, admission.header)).status, 409);
    assert.deepEqual(messages, [{ v: 1, kind: 'revoke',
      generation: admission.claims.generation, pr: 31, reason: 'base-retarget' }]);
  });

test('workerd: concurrent admission cannot replace a connected generation', { timeout: 45_000 }, async t => {
  const mf = await setup(t);
  const admission = await prepare(mf);
  const responses = await Promise.all([connect(mf, admission.header), connect(mf, admission.header)]);
  assert.deepEqual(responses.map(r => r.status).sort(), [101, 409]);
  const { ws } = accept(responses.find(r => r.status === 101));
  assert.equal((await connect(mf, (await ticket()).header)).status, 409);
  // Actual standard WebSocket message handler rejects client commands.
  const closed = waitEvent(ws, 'close');
  ws.send('fixture command denied');
  await closed;
  assert.equal((await connect(mf, admission.header)).status, 409);
});

test('workerd: peer disconnect does not allow an old ticket or queued hint to rearm', { timeout: 45_000 }, async t => {
  const mf = await setup(t);
  const admission = await prepare(mf);
  const { ws } = accept(await connect(mf, admission.header));
  const closed = waitEvent(ws, 'close');
  ws.close(1000, 'fixture stop');
  await closed;
  assert.equal(await webhook(mf, event()), 204);
  assert.equal((await connect(mf, admission.header)).status, 409);
});

test('workerd: consumed admission survives full runtime restart with persisted SQLite state', { timeout: 60_000 }, async t => {
  const persist = await mkdtemp(join(tmpdir(), 'tanik-relay-state-'));
  let first, second;
  let admission;
  try {
    // Use the same real entrypoint and persistence path across two runtimes.
    const options = {
      modules: workerModules, modulesRoot: relayDir,
      compatibilityDate: config.compatibility_date, host: '127.0.0.1', port: 0,
      cf: false, resourcePersistencePath: persist,
      durableObjects: { RELAY: { className: 'PreviewRelay', useSQLite: true } },
      bindings: { RELAY_ENABLED: 'true', WEBHOOK_SECRET: secret, ADMISSION_PUBLIC_KEY: pub },
      outboundService: () => { throw Error('RELAY_OUTBOUND_DENIED'); },
    };
    first = createRuntime(options);
    await first.ready;
    admission = await prepare(first);
    const { ws } = accept(await connect(first, admission.header));
    const closed = waitEvent(ws, 'close');
    ws.close(1000, 'fixture restart');
    await closed;
    await first.dispose(); first = null;
    second = createRuntime(options);
    await second.ready;
    // Not merely expiry: a still-valid signed ticket is denied by stored high-water.
    assert.ok(Date.now() < admission.claims.exp, 'ticket must remain valid during restart');
    assert.equal((await connect(second, admission.header)).status, 409);
    assert.equal(await webhook(second, event()), 204);
    const fresh = await prepare(second, { iat: admission.claims.iat + 1, exp: admission.claims.exp });
    const socket = accept(await connect(second, fresh.header));
    const msg = waitEvent(socket.ws, 'message');
    assert.equal(await webhook(second, event({ head: c })), 204);
    await msg;
    assert.deepEqual(socket.messages, [{ v: 1, kind: 'refresh', generation: fresh.claims.generation, pr: 31, head: c }]);
  } finally {
    if (first) await first.dispose();
    if (second) await second.dispose();
    await rm(persist, { recursive: true, force: true });
  }
});

// Discriminating reproduction: use the same pinned actual workerd, but
// remove all production authentication, dedup, metadata and relay policy.
// The fixture is reachable only in this ephemeral local test runtime.
test('workerd: minimal server-initiated close comparison', { timeout: 75_000 }, async t => {
  const probeDir = fileURLToPath(new URL('./fixtures/', import.meta.url));
  let outboundAttempts = 0;
  const mf = createRuntime({
    modules: [{ type: 'ESModule', path: join(probeDir, 'close-probe.mjs') }],
    modulesRoot: probeDir, compatibilityDate: config.compatibility_date,
    host: '127.0.0.1', port: 0, cf: false,
    durableObjects: { PROBE: { className: 'CloseProbe', useSQLite: true } },
    outboundService: () => { outboundAttempts++; throw Error('PROBE_OUTBOUND_DENIED'); },
  });
  t.after(async () => { await mf.dispose(); assert.equal(outboundAttempts, 0); });
  const url = new URL(await mf.ready);
  assert.equal(url.protocol, 'http:');
  assert.equal(url.hostname, '127.0.0.1');
  // The selected standard transport remains gated by the real probe.
  // Preserve the entire failing hibernation matrix as explicit diagnostics;
  // it is not a passing acceptance check for the now-unused API.
  const modes = process.env.RELAY_CLOSE_PROBE_MATRIX === '1'
    ? ['regular', 'hibernate-close', 'hibernate-send',
      'hibernate-lock', 'hibernate-locked-callback', 'hibernate-after-lock']
    : ['regular'];
  for (const mode of modes) {
    await t.test(mode, { timeout: 12_000 }, async () => {
      const socketURL = new URL('/connect/' + mode, url);
      socketURL.protocol = 'ws:';
      const ws = new WebSocket(socketURL);
      const messages = [];
      ws.addEventListener('message', e => messages.push(e.data));
      try {
        await waitEvent(ws, 'open');
        const closed = waitEvent(ws, 'close').then(event => ({ event }), error => ({ error }));
        // Separate real network requests; record the immediate state on
        // both sides rather than guessing whether the close was queued.
        const response = await fetch(new URL('/finish/' + mode, url), {
          method: 'POST', signal: AbortSignal.timeout(8000),
        });
        assert.equal(response.status, 200);
        const server = await response.json();
        const result = await closed;
        console.log('CLOSE_PROBE_RESULT', JSON.stringify({
          mode, server, clientState: ws.readyState,
          messages: messages.length, code: result.event?.code ?? null,
          clean: result.event?.wasClean ?? null,
          error: result.error?.message ?? null,
        }));
        assert.equal(server.before, 1);
        assert.equal(server.after, 2);
        if (result.error) throw result.error;
        assert.deepEqual(messages, mode === 'hibernate-close' ? [] : ['probe-terminal']);
        assert.equal(result.event.code, 1008);
        assert.equal(result.event.wasClean, true);
        assert.equal(ws.readyState, WebSocket.CLOSED);
      } finally {
        // Cleanup only after observing the independent server-initiated
        // result. Never use a client close to satisfy an assertion.
        if (ws.readyState === WebSocket.OPEN) ws.close();
      }
    });
  }
});

test('workerd: manual Stop durably fences unused and attached admission, rejects stale reserve', { timeout: 45_000 }, async t => {
  const mf = await setup(t);
  const delayed = await issuer.reserve(0, tuple);
  assert.equal((await connect(mf, (await ticket()).header)).status, 409);
  assert.equal((await stop(mf, 0)).status, 200);
  assert.equal((await control(mf, delayed.authorization)).status, 409);
  const unused = await prepare(mf);
  const oldFence = await stopIssuer.stop((await inspect(mf)).revision);
  assert.equal((await control(mf, oldFence)).status, 200);
  assert.equal((await connect(mf, unused.header)).status, 409);
  const fresh = await prepare(mf);
  const { ws, messages } = await acceptWire(mf, fresh.header);
  assert.equal((await control(mf, oldFence)).status, 409);
  const terminal = waitEvent(ws, 'message'), closed = waitEvent(ws, 'close');
  assert.equal((await stop(mf)).status, 200);
  const hint = await terminal;
  assert.deepEqual(JSON.parse(hint.data), { v: 1, kind: 'revoke',
    generation: fresh.claims.generation, pr: 31, reason: 'stop' });
  const end = await closed;
  assert.equal(end.code, 1008);
  assert.equal(end.wasClean, true);
  assert.equal(ws.readyState, WebSocket.CLOSED);
  assert.equal((await inspect(mf)).state, 'idle');
  assert.equal((await connect(mf, fresh.header)).status, 409);
  assert.equal(await webhook(mf, event()), 204);
  assert.deepEqual(messages, [{ v: 1, kind: 'revoke',
    generation: fresh.claims.generation, pr: 31, reason: 'stop' }]);
});

test('workerd: signed control rejects nonempty body and accepts empty stream', { timeout: 45_000 }, async t => {
  const mf = await setup(t);
  const authorization = await stopIssuer.stop(0);
  const send = body => mf.dispatchFetch(origin + '/control', {
    method: 'POST', headers: { authorization }, body,
  });
  assert.equal((await send('x')).status, 403);
  assert.equal((await inspect(mf)).revision, 0);
  assert.equal((await send(new Uint8Array(0))).status, 200);
  assert.equal((await inspect(mf)).revision, 1);
});

// Native Node receiver against the real Worker/SQLite DO, with an explicitly
// synthetic reconciliation callback. This is not a Codespace or Git sync.
test('workerd: receiver activates once, handles commit hint, aborts in-flight cycle on signed Stop', { timeout: 45_000 }, async t => {
  const mf = await setup(t);
  const admission = await prepare(mf);
  const url = new URL(await mf.ready);
  assert.equal(url.hostname, '127.0.0.1');
  url.protocol = 'ws:'; url.pathname = '/connect';
  const ws = new WebSocket(url, { headers: { authorization: admission.header } });
  const controlSignal = new AbortController(), cycles = [], revocations = [];
  let commitStarted;
  const started = new Promise(r => { commitStarted = r; });
  const receiver = bindEventReceiver(ws, admission.claims, {
    signal: controlSignal.signal,
    async reconcile(ctx) {
      cycles.push(ctx);
      if (ctx.trigger === 'activation') return 'unchanged';
      commitStarted(ctx);
      await new Promise(resolve => {
        if (ctx.signal.aborted) resolve();
        else ctx.signal.addEventListener('abort', resolve, { once: true });
      });
      return 'inactive';
    },
    async revoke(ctx) { revocations.push(ctx); },
  });
  t.after(() => receiver.stop());
  assert.deepEqual(await receiver.ready, { status: 'ready' });
  assert.equal(cycles.length, 1);
  assert.equal(await webhook(mf, event({ number: 99 })), 204);
  assert.equal(await webhook(mf, event({ head: a })), 204);
  assert.equal(await webhook(mf, event()), 204);
  const current = await started;
  assert.equal(current.trigger, 'commit');
  assert.deepEqual(Object.keys(current).sort(), ['generation','pr','signal','trigger']);
  assert.equal(await webhook(mf, event()), 204);
  assert.equal(await webhook(mf, event({ head: c })), 204);
  assert.equal((await stop(mf)).status, 200);
  assert.deepEqual(await receiver.done, { reason: 'stop', cleanup: 'complete' });
  assert.equal(current.signal.aborted, true);
  assert.equal(cycles.length, 2);
  assert.deepEqual(revocations, [{ generation: admission.claims.generation, pr: 31, reason: 'stop' }]);
  assert.equal(await webhook(mf, event()), 204);
  assert.equal((await connect(mf, admission.header)).status, 409);
});

test('workerd: receiver disconnect is terminal and cannot reactivate consumed ticket', { timeout: 45_000 }, async t => {
  const mf = await setup(t);
  const admission = await prepare(mf);
  const url = new URL(await mf.ready);
  assert.equal(url.hostname, '127.0.0.1');
  url.protocol = 'ws:'; url.pathname = '/connect';
  const ws = new WebSocket(url, { headers: { authorization: admission.header } });
  const signal = new AbortController(); let cycles = 0, revoked = 0;
  const receiver = bindEventReceiver(ws, admission.claims, {
    signal: signal.signal, async reconcile() { cycles++; return 'unchanged'; },
    async revoke() { revoked++; },
  });
  t.after(() => receiver.stop());
  assert.deepEqual(await receiver.ready, { status: 'ready' });
  ws.close(1000, 'fixture disconnect');
  assert.deepEqual(await receiver.done, { reason: 'disconnected', cleanup: 'complete' });
  assert.equal(await webhook(mf, event()), 204);
  assert.equal((await connect(mf, admission.header)).status, 409);
  assert.equal(cycles, 1); assert.equal(revoked, 1);
});


// Real signed reservation + Worker + SQLite DO + native receiver + actual
// controller cycle + durable private records and real Linux flock. Only
// GitHub metadata/source/Metro operations and identities are synthetic.
test('workerd: integrated controller reselects authoritative source and preserves interrupted marker on Stop',
  { timeout: 60_000 }, async t => {
    const mf = await setup(t), admission = await prepare(mf);
    const state = await mkdtemp(join(tmpdir(), 'tk-integrated-receiver-'));
    const path = join(state, 'active-preview.json'), pendingPath = join(state, 'active-refresh-pending.json');
    const boot = '22222222-2222-4222-8222-222222222222:10';
    const metro = { pid: 1234, startTicks: '42', bootId: boot.split(':')[0], port: 8081,
      custodyId: '66666666-6666-4666-8666-666666666666' };
    const initial = { generation: admission.claims.generation, boot, name: tuple.codespace,
      id: String(tuple.codespaceId), pr: tuple.pr, branch, platform: 'all', head: a, base: b,
      mergeBase: c, workerPid: 1235, workerTicks: '43', metro };
    const identity = { pid: initial.workerPid, ticks: initial.workerTicks, boot };
    writeSession(path, initial);
    const io = {
      read: () => readSession(path), pending: () => readPendingRefresh(pendingPath),
      write: value => writeSession(path, value), revoke: () => rmSync(path),
      begin: (active, selected) => beginPendingRefresh(pendingPath, active, selected),
      retarget: (pending, selected) => retargetPendingRefresh(pendingPath, pending, selected),
      finish: pending => finishPendingRefresh(pendingPath, pending),
    };
    let authoritative = a, local = a, writes = 0, admissions = 0, reads = 0;
    let blocked = false, enteredResolve, release;
    const entered = new Promise(resolve => { enteredResolve = resolve; });
    const held = new Promise(resolve => { release = resolve; });
    const syncs = [];
    const ops = {
      requireEventAdmission(candidate) {
        assert.equal(candidate.head, local); admissions++; return true;
      },
      requirePublicationCustody(candidate) { assert.equal(candidate.head, local); return true; },
      async requireLocal(candidate) { assert.equal(candidate.head, local); },
      async read(route) {
        assert.equal(route, 'pulls/31'); reads++;
        return { number: 31, state: 'open', changed_files: 1,
          user: { id: 271889561, login: 'im-tnyx' },
          head: { repo, ref: branch, sha: authoritative }, base: { repo, ref: 'main', sha: b } };
      },
      async select(captured) { return { number: 31, head: captured.head.sha, base: b, mergeBase: c }; },
      async prepare() {},
      async sync(before, target, ctx) {
        assert.equal(before, local);
        assert.equal(target, authoritative);
        assert.equal(readPendingRefresh(pendingPath).target, target);
        syncs.push(target);
        local = target;
        if (blocked) { enteredResolve(ctx); await held; }
        await ctx.checkpoint();
      },
      async verify() { return metro; },
    };
    const originalWrite = io.write;
    io.write = value => { writes++; originalWrite(value); };
    const signal = new AbortController();
    const url = new URL(await mf.ready);
    assert.equal(url.hostname, '127.0.0.1');
    url.protocol = 'ws:'; url.pathname = '/connect';
    let receiver, sockets = 0;
    const waitFor = async predicate => {
      const deadline = Date.now()+8000;
      while (!predicate()) {
        if (Date.now()>deadline) throw Error('INTEGRATED_FIXTURE_TIMEOUT');
        await new Promise(resolve => setTimeout(resolve, 20));
      }
    };
    try {
      receiver = await openControllerEventLifecycle({ session: initial, identity, io, ops,
        lock: (task, abort) => withStartupLock(state, task, 10, abort),
        signal: signal.signal, relayOrigin: 'https://relay.invalid',
        admission: admission.header, publicKey: pub,
      }, (endpoint, header) => {
        sockets++; assert.equal(endpoint.href, 'wss://relay.invalid/connect');
        assert.equal(header, admission.header);
        return new WebSocket(url, { headers: { authorization: header } });
      });
      assert.deepEqual(await receiver.ready, { status: 'ready' });
      assert.equal(reads, 1); assert.equal(admissions, 2);
      assert.equal(io.pending(), null);
      // Hint B is not the authoritative source: current metadata says C.
      authoritative = c;
      assert.equal(await webhook(mf, event({ number: 99 })), 204);
      assert.equal(await webhook(mf, event({ head: b })), 204);
      await waitFor(() => io.read()?.head === c && io.pending() === null);
      assert.deepEqual(syncs, [c]); assert.equal(writes, 1);
      let beforeRead = reads;
      assert.equal(await webhook(mf, event({ head: b })), 204);
      await waitFor(() => reads > beforeRead);
      assert.deepEqual(syncs, [c]); assert.equal(writes, 1);
      // Historical SHA values remain actionable; each cycle reselects
      // current GitHub metadata. A delayed old hint causes no sync.
      authoritative = a;
      assert.equal(await webhook(mf, event({ head: a, before: c })), 204);
      await waitFor(() => io.read()?.head === a && io.pending() === null);
      beforeRead = reads;
      assert.equal(await webhook(mf, event({ head: c, before: a })), 204);
      await waitFor(() => reads > beforeRead);
      assert.deepEqual(syncs, [c, a]); assert.equal(writes, 2);
      authoritative = c;
      assert.equal(await webhook(mf, event({ head: c, before: a })), 204);
      await waitFor(() => io.read()?.head === c && io.pending() === null);
      assert.deepEqual(syncs, [c, a, c]); assert.equal(writes, 3);
      blocked = true; authoritative = 'e'.repeat(40);
      assert.equal(await webhook(mf, event({ head: 'd'.repeat(40) })), 204);
      const ctx = await entered;
      assert.equal(ctx.trigger, 'commit');
      assert.equal(await webhook(mf, event({ head: 'f'.repeat(40) })), 204);
      assert.equal((await stop(mf)).status, 200);
      await waitFor(() => ctx.signal.aborted);
      assert.equal(io.read().head, c);
      assert.equal(io.pending().target, authoritative);
      assert.equal(spawnSync('/usr/bin/flock', ['-n','-E','75',join(state,'startup.flock'),'/bin/true']).status, 75);
      release();
      assert.deepEqual(await receiver.done, { reason: 'stop', cleanup: 'complete' });
      assert.equal(io.read(), null);
      assert.equal(io.pending().before, c);
      assert.equal(io.pending().target, authoritative);
      assert.deepEqual(syncs, [c, a, c, authoritative]); assert.equal(writes, 3);
      assert.equal(sockets, 1);
      assert.equal((await connect(mf, admission.header)).status, 409);
    } finally {
      release();
      if (receiver) { receiver.stop(); await receiver.done; }
      await rm(state, { recursive: true, force: true });
    }
  });

test('actual workerd verifies control-client reservation, merged-PR revocation and relay stop fence', { timeout: 45_000 }, async t => {
  const mf = await setup(t);
  const res = await reserveRelayAdmission({
    relayOrigin: 'http://localhost',
    privateKey,
    dispatch,
    tuple: { pr: 31, branch, head: a, base: b, mergeBase: c, codespace: 'fixture-preview', codespaceId: 123 },
    request: (url, opts) => mf.dispatchFetch(url, opts),
    allowLoopback: true,
  });
  assert.equal(res.revision, 1);
  assert.equal(res.claims.pr, 31);
  assert.equal(res.claims.head, a);
  const { ws, messages } = await acceptWire(mf, res.admission);
  const terminal = waitEvent(ws, 'message'), closed = waitEvent(ws, 'close');
  const merged = event({ action: 'closed', head: b });
  merged.pull_request.merged = true;
  assert.equal(await webhook(mf, merged), 204);
  const terminalEvent = await terminal;
  const expectedRevoke = { v: 1, kind: 'revoke', generation: res.claims.generation, pr: 31, reason: 'closed' };
  assert.deepEqual(JSON.parse(terminalEvent.data), expectedRevoke);
  assert.deepEqual(messages, [expectedRevoke]);
  const closeEvent = await closed;
  assert.equal(closeEvent.code, 1008);
  assert.equal(closeEvent.wasClean, true);
  assert.equal(ws.readyState, WebSocket.CLOSED);
  const fenced = await fenceRelayStop({
    relayOrigin: 'http://localhost',
    privateKey,
    dispatch: { ...dispatch, PREVIEW_OPERATION: 'codespaces_stop' },
    request: (url, opts) => mf.dispatchFetch(url, opts),
    allowLoopback: true,
  });
  assert.deepEqual(fenced, { fenced: true, revision: 3, state: 'idle' });
});
