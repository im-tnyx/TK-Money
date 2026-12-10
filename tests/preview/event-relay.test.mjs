import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, webcrypto } from 'node:crypto';
import { AUDIENCE, REPO, REPO_ID, MAX_BODY, MAX_HINTS, base64url, canonicalClaims,
  verifyAdmission, verifyWebhook, parseHint, nextHint } from '../../.github/scripts/codespaces/event-relay/protocol.mjs';
import { relayFetch, entryFetch, socketEnded } from '../../.github/scripts/codespaces/event-relay/relay.mjs';

const now = Date.parse('2026-12-10T12:00:00Z');
const first = '11111111-1111-4111-8111-111111111111';
const second = '22222222-2222-4222-8222-222222222222';
const a = 'a'.repeat(40), b = 'b'.repeat(40), c = 'c'.repeat(40);
const secret = 'f'.repeat(64); // Synthetic fixture only.
const { publicKey, privateKey } = await webcrypto.subtle.generateKey('Ed25519', true, ['sign','verify']);
const pub = base64url(new Uint8Array(await webcrypto.subtle.exportKey('raw', publicKey)));
const env = { RELAY_ENABLED: 'true', WEBHOOK_SECRET: secret, ADMISSION_PUBLIC_KEY: pub };
const claims = { aud: AUDIENCE, repo: REPO_ID, generation: first, pr: 31,
  branch: 'feat/finance-domain-foundation', head: a, iat: now - 1000, exp: now + 1000 };
const enc = new TextEncoder();
async function ticket(overrides = {}, signingKey = privateKey) {
  const payload = base64url(enc.encode(JSON.stringify(canonicalClaims({ ...claims, ...overrides }))));
  const text = 'v1.' + payload;
  const signature = await webcrypto.subtle.sign('Ed25519', signingKey, enc.encode(text));
  return 'Bearer ' + text + '.' + base64url(new Uint8Array(signature));
}
const repository = { id: REPO_ID, full_name: REPO };
function event({ head = b, action = 'synchronize', number = 31, ...rest } = {}) {
  return { action, number, repository, before: a, after: head, pull_request: {
    number, state: action === 'closed' ? 'closed' : 'open', merged: false,
    user: { login: 'im-tnyx' }, base: { ref: 'main', repo: repository },
    head: { ref: claims.branch, sha: head, repo: repository },
    updated_at: new Date(now).toISOString().replace('.000',''),
    closed_at: action === 'closed' ? new Date(now).toISOString().replace('.000','') : null,
  }, ...rest };
}
function webhook(body = event(), overrides = {}) {
  const raw = JSON.stringify(body);
  return new Request('https://relay.invalid/webhook', { method: 'POST', body: raw,
    headers: { 'content-type': 'application/json', 'x-github-event': 'pull_request',
      'x-hub-signature-256': 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex'),
      ...overrides } });
}
function connect(header, path = '/connect', extra = {}) {
  return new Request('https://relay.invalid' + path, {
    headers: { upgrade: 'websocket', authorization: header, ...extra } });
}

// Actual cryptography, Fetch request/response and production state machine.
// This deliberately models the DO storage/socket adapter, not workerd.
function fixture(existing = new Map(), sockets = []) {
  let queue = Promise.resolve();
  const ctx = {
    storage: { get: async k => structuredClone(existing.get(k)),
      put: async (k, v) => { existing.set(k, structuredClone(v)); }, sync: async () => {} },
    getWebSockets: () => sockets.filter(ws => ws.readyState === 1),
    socketGeneration: ws => ws.generation,
    blockConcurrencyWhile(fn) { const p = queue.then(fn); queue = p.catch(() => {}); return p; },
  };
  const makeUpgrade = (_, generation) => {
    const ws = { readyState: 1, sent: [], generation,
      send(s) { if (this.readyState !== 1) throw Error('closed'); this.sent.push(JSON.parse(s)); },
      close() { this.readyState = 3; } };
    sockets.push(ws);
    return { status: 101 };
  };
  return { ctx, existing, sockets,
    fetch: (req, e = env) => relayFetch(ctx, e, req, { now: () => now, makeUpgrade }) };
}

test('relay ticket requires real Ed25519 signature, exact claims, lifetime and repo', async () => {
  assert.equal((await verifyAdmission(await ticket(), pub, now)).generation, first);
  const bad = await webcrypto.subtle.generateKey('Ed25519', true, ['sign','verify']);
  for (const t of [await ticket({}, bad.privateKey), await ticket({ exp: now }),
    await ticket({ iat: now + 1, exp: now + 1000 }), await ticket({ exp: now + 60_000 }),
    await ticket({ repo: 1 }), await ticket({ branch: 'main' }), await ticket({ generation: 'bad' })]) {
    assert.equal(await verifyAdmission(t, pub, now), null);
  }
  const valid = await ticket();
  assert.equal(await verifyAdmission(valid + '.', pub, now), null);
});

test('raw webhook HMAC rejects tampering and incorrect keys', async () => {
  const raw = enc.encode('{"message":"Unicode: नमस्ते"}');
  const header = 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex');
  assert.equal(await verifyWebhook(raw, header, secret), true);
  assert.equal(await verifyWebhook(enc.encode('changed'), header, secret), false);
  assert.equal(await verifyWebhook(raw, header, '0'.repeat(64)), false);
  assert.equal(await verifyWebhook(raw, 'sha1=' + header.slice(7), secret), false);
});

test('disabled relay does not route; no query-ticket or browser-origin connection', async () => {
  const f = fixture(), t = await ticket();
  assert.equal((await f.fetch(connect(t), { ...env, RELAY_ENABLED: 'false' })).status, 404);
  assert.equal((await f.fetch(connect(t, '/connect?ticket=x'))).status, 404);
  assert.equal((await f.fetch(connect(t, '/connect', { origin: 'https://example.invalid' }))).status, 403);
  assert.equal((await f.fetch(connect('Bearer invalid'))).status, 403);
  assert.equal(f.sockets.length, 0);
  assert.equal((await entryFetch(connect(t), { RELAY_ENABLED: 'false' })).status, 404);
});

test('signed offline events do not create admission state or replay on connect', async () => {
  const f = fixture();
  assert.equal((await f.fetch(webhook())).status, 204);
  assert.equal(f.existing.size, 0);
  assert.equal((await f.fetch(connect(await ticket()))).status, 101);
  assert.deepEqual(f.sockets[0].sent, []);
});

test('admission is serialized, single-use and does not replace a running generation', async () => {
  const f = fixture(), t = await ticket();
  const statuses = (await Promise.all([f.fetch(connect(t)), f.fetch(connect(t))])).map(r => r.status).sort();
  assert.deepEqual(statuses, [101, 409]);
  assert.equal((await f.fetch(connect(await ticket({ generation: second, iat: now - 500 })))).status, 409);
  await socketEnded(f.ctx, f.sockets[0]);
  assert.equal((await f.fetch(connect(t))).status, 409);
  assert.equal((await f.fetch(connect(await ticket({ generation: first, iat: now - 500 })))).status, 409);
});

test('only matching signed synchronize hints are sent; same SHA and old hints ignored', async () => {
  const f = fixture();
  await f.fetch(connect(await ticket()));
  const e = event();
  const otherBranch = event();
  otherBranch.pull_request.head.ref = 'feat/foreign';
  const stale = event(); stale.pull_request.updated_at = '2026-12-10T11:50:00Z';
  const fork = event(); fork.pull_request.head.repo = { id: 1, full_name: REPO };
  for (const bad of [event({ number: 9 }), event({ repository: { id: 1, full_name: REPO } }),
    otherBranch, stale, fork, event({ head: a }), event({ action: 'opened' })]) {
    assert.equal((await f.fetch(webhook(bad))).status, 204);
  }
  assert.equal((await f.fetch(webhook(e, { 'x-hub-signature-256': 'sha256=' + '0'.repeat(64) }))).status, 403);
  assert.equal((await f.fetch(webhook(e))).status, 204);
  assert.equal((await f.fetch(webhook(e, { 'x-github-delivery': 'different-unsigned-header' }))).status, 204);
  assert.equal((await f.fetch(webhook(event({ head: c })))).status, 204);
  assert.equal((await f.fetch(webhook(e))).status, 204);
  assert.deepEqual(f.sockets[0].sent, [
    { v: 1, kind: 'refresh', generation: first, pr: 31, head: b },
    { v: 1, kind: 'refresh', generation: first, pr: 31, head: c },
  ]);
});

test('terminal closure revokes even without a head repository, late hints cannot rearm', async () => {
  const f = fixture(), t = await ticket();
  await f.fetch(connect(t));
  const closed = event({ action: 'closed', head: a });
  closed.pull_request.head.repo = null;
  assert.equal((await f.fetch(webhook(closed))).status, 204);
  assert.deepEqual(f.sockets[0].sent, [{ v: 1, kind: 'revoke', generation: first, pr: 31, reason: 'closed' }]);
  assert.equal(f.sockets[0].readyState, 3);
  assert.equal((await f.fetch(webhook())).status, 204);
  assert.equal((await f.fetch(connect(t))).status, 409);
});

test('state and dedup survive adapter reconstruction; old close cannot kill new session', async () => {
  const f = fixture();
  await f.fetch(connect(await ticket()));
  await f.fetch(webhook());
  const restarted = fixture(f.existing, f.sockets);
  await restarted.fetch(webhook());
  assert.equal(f.sockets[0].sent.length, 1);
  await socketEnded(restarted.ctx, f.sockets[0]);
  assert.equal((await restarted.fetch(connect(await ticket({ generation: second, iat: now - 500 })))).status, 101);
  await socketEnded(restarted.ctx, f.sockets[0]);
  await restarted.fetch(webhook(event({ head: c })));
  assert.equal(f.sockets[1].sent[0].head, c);
});

test('transport failure revokes, consumes ticket and never queues offline events', async () => {
  const f = fixture(), t = await ticket();
  await f.fetch(connect(t));
  f.sockets[0].send = () => { throw Error('fixture failure'); };
  assert.equal((await f.fetch(webhook())).status, 503);
  assert.equal(f.sockets[0].readyState, 3);
  assert.equal((await f.fetch(connect(t))).status, 409);
  assert.equal((await f.fetch(webhook(event({ head: c })))).status, 204);
});

test('bounded body and bounded per-generation history fail closed', async () => {
  const f = fixture();
  const huge = 'x'.repeat(MAX_BODY + 1);
  const request = new Request('https://relay.invalid/webhook', { method: 'POST', body: huge,
    headers: { 'content-type': 'application/json', 'x-github-event': 'pull_request',
      'x-hub-signature-256': 'sha256=' + 'f'.repeat(64) } });
  assert.equal((await f.fetch(request)).status, 413);
  const active = { generation: first, iat: now - 1000, pr: 31, branch: claims.branch,
    seen: Array.from({ length: MAX_HINTS }, (_, i) => i.toString(16).padStart(40,'0')) };
  assert.equal(nextHint(active, parseHint(enc.encode(JSON.stringify(event())))).kind, 'capacity');
});

test('disabled/missing binding cannot issue network or fallback commands', async () => {
  let calls = 0;
  const binding = { idFromName(name) { assert.equal(name, String(REPO_ID)); return name; },
    get() { return { fetch: async () => { calls++; return new Response(null, { status: 204 }); } }; } };
  assert.equal((await entryFetch(webhook(), { ...env, RELAY: binding })).status, 204);
  assert.equal((await entryFetch(webhook(), { ...env, RELAY_ENABLED: 'false', RELAY: binding })).status, 404);
  assert.equal((await entryFetch(webhook(), env)).status, 503);
  assert.equal(calls, 1);
});

test('terminal revocation flushes durable state before send and reports close failure', async () => {
  const f = fixture();
  const t = await ticket();
  assert.equal((await f.fetch(connect(t))).status, 101);
  const ws = f.sockets[0];
  let flushed = false, sends = 0;
  f.ctx.storage.sync = async () => {
    assert.equal(f.existing.get('admission-v1').active, null);
    flushed = true;
  };
  const send = ws.send.bind(ws);
  ws.send = s => { assert.equal(flushed, true); sends++; send(s); };
  ws.close = () => { throw Error('synthetic close failure'); };
  assert.equal((await f.fetch(webhook(event({ action: 'closed' })))).status, 503);
  assert.equal(flushed, true);
  assert.equal(f.existing.get('admission-v1').active, null);
  assert.equal(sends, 1);
  assert.equal((await f.fetch(webhook(event({ head: c })))).status, 204);
  assert.equal(sends, 1);
  assert.equal((await f.fetch(connect(t))).status, 409);
});

test('lost volatile socket registry cannot restore a consumed generation or replay offline hints', async () => {
  const f = fixture();
  const t = await ticket();
  assert.equal((await f.fetch(connect(t))).status, 101);
  assert.equal((await f.fetch(webhook())).status, 204);
  // Model a complete DO process/socket loss, not hibernation or a
  // resumable attachment: SQLite survives, but the socket registry is empty.
  const restarted = fixture(f.existing, []);
  assert.equal((await restarted.fetch(webhook(event({ head: c })))).status, 204);
  assert.equal(restarted.existing.get('admission-v1').active, null);
  assert.equal((await restarted.fetch(connect(t))).status, 409);
  assert.equal((await restarted.fetch(connect(await ticket({ generation: second, iat: now - 500 })))).status, 101);
  assert.deepEqual(restarted.sockets[0].sent, []);
  await socketEnded(restarted.ctx, f.sockets[0]);
  assert.equal((await restarted.fetch(webhook(event({ head: c })))).status, 204);
  assert.deepEqual(restarted.sockets[0].sent, [
    { v: 1, kind: 'refresh', generation: second, pr: 31, head: c },
  ]);
});
