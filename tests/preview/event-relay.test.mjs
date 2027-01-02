import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, webcrypto } from 'node:crypto';
import { AUDIENCE, REPO, REPO_ID, MAX_BODY, MAX_HINTS, base64url, canonicalClaims,
  verifyAdmission, verifyWebhook, parseHint, nextHint } from '../../.github/scripts/codespaces/event-relay/protocol.mjs';
import { relayFetch, entryFetch, socketEnded } from '../../.github/scripts/codespaces/event-relay/relay.mjs';
import { createManualIssuer } from '../../.github/scripts/codespaces/event-relay/issuer.mjs';
import { fenceRelayStop, postRelayControl, reserveRelayAdmission } from '../../.github/scripts/codespaces/event-relay/control-client.mjs';

const now = Date.parse('2026-12-10T12:00:00Z');
const first = '11111111-1111-4111-8111-111111111111';
const second = '22222222-2222-4222-8222-222222222222';
const a = 'a'.repeat(40), b = 'b'.repeat(40), c = 'c'.repeat(40);
const secret = 'f'.repeat(64); // Synthetic fixture only.
const { publicKey, privateKey } = await webcrypto.subtle.generateKey('Ed25519', true, ['sign','verify']);
const pub = base64url(new Uint8Array(await webcrypto.subtle.exportKey('raw', publicKey)));
const env = { RELAY_ENABLED: 'true', WEBHOOK_SECRET: secret, ADMISSION_PUBLIC_KEY: pub };
const claims = { aud: AUDIENCE, repo: REPO_ID, generation: first, pr: 31,
  branch: 'feat/finance-domain-foundation', head: a, base: b, mergeBase: c,
  codespace: 'fixture-preview', codespaceId: 123, iat: now - 1000, exp: now + 1000 };
const enc = new TextEncoder();
async function ticket(overrides = {}, signingKey = privateKey) {
  const payload = base64url(enc.encode(JSON.stringify(canonicalClaims({ ...claims, ...overrides }))));
  const text = 'v1.' + payload;
  const signature = await webcrypto.subtle.sign('Ed25519', signingKey, enc.encode(text));
  return 'Bearer ' + text + '.' + base64url(new Uint8Array(signature));
}
const repository = { id: REPO_ID, full_name: REPO, owner: { id: 271889561 } };
function event({ head = b, before = a, action = 'synchronize', number = 31, ...rest } = {}) {
  return { action, number, repository, before, after: head, pull_request: {
    number, state: action === 'closed' ? 'closed' : 'open', merged: false,
    user: { login: 'im-tnyx', id: 271889561 }, base: { ref: 'main', repo: repository },
    head: { ref: claims.branch, sha: head, repo: repository },
    updated_at: new Date(now).toISOString().replace('.000',''),
    closed_at: action === 'closed' ? new Date(now).toISOString().replace('.000','') : null,
  }, ...rest };
}
function retarget(number = 31, from = 'main', to = 'release') {
  const body = event({ action: 'edited', number });
  body.changes = { base: { ref: { from } } };
  body.pull_request.base.ref = to;
  return body;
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


const dispatch = { GITHUB_REPOSITORY_ID: '1475367706', GITHUB_REPOSITORY_OWNER_ID: '271889561', GITHUB_ACTOR_ID: '271889561',
  GITHUB_REPOSITORY: REPO, GITHUB_REF: 'refs/heads/main',
  GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_RUN_ATTEMPT: '1',
  GITHUB_ACTOR: 'im-tnyx', TRIGGERING_ACTOR: 'im-tnyx',
  GITHUB_WORKFLOW_REF: REPO + '/.github/workflows/expo-pr-preview.yml@refs/heads/main',
  GITHUB_SHA: a, PREVIEW_OPERATION: 'codespaces_live' };
const issuer = createManualIssuer({ dispatch, privateKey, now: () => now });
const stopIssuer = createManualIssuer({ dispatch: { ...dispatch, PREVIEW_OPERATION: 'codespaces_stop' },
  privateKey, now: () => now });
const control = authorization => new Request('https://relay.invalid/control', {
  method: 'POST', headers: { authorization },
});
async function inspect(f) {
  const result = await f.fetch(control(await issuer.inspect()));
  assert.equal(result.status, 200);
  return result.json();
}
async function prepare(f, overrides = {}) {
  const state = await inspect(f);
  const c = { ...claims, ...overrides };
  const proposal = await issuer.reserve(state.revision, c, c);
  const result = await f.fetch(control(proposal.authorization));
  assert.equal(result.status, 200);
  return proposal.release(await result.json());
}
async function stop(f, revision) {
  return f.fetch(control(await stopIssuer.stop(revision ?? (await inspect(f)).revision)));
}

test('relay ticket requires real Ed25519 signature, exact claims, lifetime and repo', async () => {
  assert.equal((await verifyAdmission(await ticket(), pub, now)).generation, first);
  const bad = await webcrypto.subtle.generateKey('Ed25519', true, ['sign','verify']);
  for (const t of [await ticket({}, bad.privateKey), await ticket({ exp: now }),
    await ticket({ iat: now + 1, exp: now + 1000 }), await ticket({ exp: now + 60_000 }),
    await ticket({ repo: 1 }), await ticket({ branch: 'main' }),
    await ticket({ branch: 'release+qa' }), await ticket({ generation: 'bad' })]) {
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
  assert.equal((await f.fetch(connect(await prepare(f)))).status, 101);
  assert.deepEqual(f.sockets[0].sent, []);
});

test('admission is serialized, single-use and does not replace a running generation', async () => {
  const f = fixture(), t = await prepare(f);
  const statuses = (await Promise.all([f.fetch(connect(t)), f.fetch(connect(t))])).map(r => r.status).sort();
  assert.deepEqual(statuses, [101, 409]);
  assert.equal((await f.fetch(connect(await ticket({ generation: second, iat: now - 500 })))).status, 409);
  await socketEnded(f.ctx, f.sockets[0]);
  assert.equal((await f.fetch(connect(t))).status, 409);
  assert.equal((await f.fetch(connect(await ticket({ generation: first, iat: now - 500 })))).status, 409);
});

test('signed hints reconcile repeated SHA, rollbacks and reordered deliveries; invalid scope is ignored', async () => {
  const f = fixture();
  await f.fetch(connect(await prepare(f)));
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
    { v: 1, kind: 'refresh', generation: first, pr: 31, head: b },
    { v: 1, kind: 'refresh', generation: first, pr: 31, head: c },
    { v: 1, kind: 'refresh', generation: first, pr: 31, head: b },
  ]);
});

test('A -> B -> A -> B rollbacks remain actionable, including delayed signed hints', async () => {
  const f = fixture();
  await f.fetch(connect(await prepare(f)));
  const transitions = [event(), event({ head: a, before: b }), event({ head: b, before: a })];
  for (const change of transitions) assert.equal((await f.fetch(webhook(change))).status, 204);
  assert.equal((await f.fetch(webhook(transitions[0]))).status, 204);
  assert.deepEqual(f.sockets[0].sent.map(x => x.head), [b, a, b, b]);
  assert.deepEqual(f.existing.get('admission-v1').active.seen, [a, b]);
});

test('signed base retarget is terminal; unrelated, malformed and unsigned edits cannot revoke', async () => {
  const f = fixture(), t = await prepare(f);
  await f.fetch(connect(t));
  const invalid = [retarget(99), retarget(31, 'release', 'main'),
    retarget(31, 'release', 'other'), retarget(31, 'main', 'main')];
  const mismatched = retarget(); mismatched.pull_request.base.repo = { id: 1, full_name: REPO };
  invalid.push(mismatched);
  for (const edit of invalid) assert.equal((await f.fetch(webhook(edit))).status, 204);
  assert.equal((await f.fetch(webhook(retarget(), {
    'x-hub-signature-256': 'sha256=' + '0'.repeat(64) }))).status, 403);
  assert.equal(f.sockets[0].readyState, 1);
  assert.equal((await f.fetch(webhook(retarget()))).status, 204);
  assert.deepEqual(f.sockets[0].sent, [{ v: 1, kind: 'revoke', generation: first,
    pr: 31, reason: 'base-retarget' }]);
  assert.equal(f.sockets[0].readyState, 3);
  const revision = (await inspect(f)).revision;
  assert.equal((await f.fetch(webhook(event()))).status, 204);
  assert.equal((await f.fetch(webhook(retarget(31, 'release', 'main')))).status, 204);
  assert.equal((await inspect(f)).revision, revision);
  assert.equal((await f.fetch(connect(t))).status, 409);
});

test('signed retarget to valid Git bases outside source grammar revokes active and pending generations', async () => {
  for (const base of ['release+qa', 'feature@team', 'release=qa', 'release;qa', 'feature🪙']) {
    for (const active of [false, true]) {
      const f = fixture(), admission = await prepare(f);
      if (active) await f.fetch(connect(admission));
      assert.equal((await f.fetch(webhook(retarget(31, 'main', base)))).status, 204);
      assert.equal((await inspect(f)).state, 'idle');
      assert.equal((await f.fetch(connect(admission))).status, 409);
      if (active) {
        assert.deepEqual(f.sockets[0].sent.at(-1), { v: 1, kind: 'revoke',
          generation: first, pr: 31, reason: 'base-retarget' });
        assert.equal(f.sockets[0].readyState, 3);
      }
      const revision = (await inspect(f)).revision;
      for (const stale of [event(), retarget(31, base, 'main')])
        assert.equal((await f.fetch(webhook(stale))).status, 204);
      assert.equal((await inspect(f)).revision, revision);
    }
  }
});

test('malformed destination bases and unrelated signed edits cannot revoke', async () => {
  const f = fixture(), admission = await prepare(f);
  await f.fetch(connect(admission));
  for (const base of ['', 'main', '@', '-release', 'release..qa', 'release//qa',
    'release@{qa', 'release.lock', 'release space', 'release~qa', 'release\\qa', null, 42])
    assert.equal((await f.fetch(webhook(retarget(31, 'main', base)))).status, 204);
  assert.equal((await f.fetch(webhook(retarget(99, 'main', 'release+qa')))).status, 204);
  assert.equal(f.sockets[0].readyState, 1);
});

test('retarget and close fence pending reservation; stale events cannot undo Stop', async () => {
  for (const terminal of [retarget(), event({ action: 'closed' })]) {
    const f = fixture(), t = await prepare(f);
    assert.equal((await f.fetch(webhook(terminal))).status, 204);
    assert.equal((await inspect(f)).state, 'idle');
    assert.equal((await f.fetch(connect(t))).status, 409);
  }
  const f = fixture();
  await f.fetch(connect(await prepare(f)));
  assert.equal((await stop(f)).status, 200);
  const revision = (await inspect(f)).revision;
  for (const change of [event(), retarget(), event({ action: 'closed' })])
    assert.equal((await f.fetch(webhook(change))).status, 204);
  assert.equal((await inspect(f)).revision, revision);
  assert.equal(f.sockets[0].sent.at(-1).reason, 'stop');
});

test('Stop and signed base edit or closure serialize to one terminal generation', async () => {
  for (const terminal of [retarget(), event({ action: 'closed' })]) {
    for (const stopFirst of [true, false]) {
      const f = fixture(), t = await prepare(f);
      await f.fetch(connect(t));
      const stopped = control(await stopIssuer.stop((await inspect(f)).revision));
      const requests = stopFirst ? [stopped, webhook(terminal)] : [webhook(terminal), stopped];
      const results = await Promise.all(requests.map(request => f.fetch(request)));
      assert.equal(results[stopFirst ? 1 : 0].status, 204);
      assert.ok([200, 409].includes(results[stopFirst ? 0 : 1].status));
      assert.equal((await inspect(f)).state, 'idle');
      assert.equal(f.sockets[0].readyState, 3);
      assert.equal((await f.fetch(connect(t))).status, 409);
      assert.equal((await f.fetch(webhook(event()))).status, 204);
      assert.equal(f.sockets[0].sent.filter(x => x.kind === 'refresh').length, 0);
    }
  }
});

test('terminal closure revokes even without a head repository, late hints cannot rearm', async () => {
  const f = fixture(), t = await prepare(f);
  await f.fetch(connect(t));
  const closed = event({ action: 'closed', head: a });
  closed.pull_request.head.repo = null;
  assert.equal((await f.fetch(webhook(closed))).status, 204);
  assert.deepEqual(f.sockets[0].sent, [{ v: 1, kind: 'revoke', generation: first, pr: 31, reason: 'closed' }]);
  assert.equal(f.sockets[0].readyState, 3);
  assert.equal((await f.fetch(webhook())).status, 204);
  assert.equal((await f.fetch(connect(t))).status, 409);
});

test('state survives adapter reconstruction; old close cannot kill new session', async () => {
  const f = fixture();
  await f.fetch(connect(await prepare(f)));
  await f.fetch(webhook());
  const restarted = fixture(f.existing, f.sockets);
  await restarted.fetch(webhook());
  assert.equal(f.sockets[0].sent.length, 2);
  await socketEnded(restarted.ctx, f.sockets[0]);
  assert.equal((await restarted.fetch(connect(await prepare(restarted, { generation: second, iat: now - 500 })))).status, 101);
  await socketEnded(restarted.ctx, f.sockets[0]);
  await restarted.fetch(webhook(event({ head: c })));
  assert.equal(f.sockets[1].sent[0].head, c);
});

test('transport failure revokes, consumes ticket and never queues offline events', async () => {
  const f = fixture(), t = await prepare(f);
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
  const t = await prepare(f);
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
  const t = await prepare(f);
  assert.equal((await f.fetch(connect(t))).status, 101);
  assert.equal((await f.fetch(webhook())).status, 204);
  // Model a complete DO process/socket loss, not hibernation or a
  // resumable attachment: SQLite survives, but the socket registry is empty.
  const restarted = fixture(f.existing, []);
  assert.equal((await restarted.fetch(webhook(event({ head: c })))).status, 204);
  assert.equal(restarted.existing.get('admission-v1').active, null);
  assert.equal((await restarted.fetch(connect(t))).status, 409);
  assert.equal((await restarted.fetch(connect(await prepare(restarted, { generation: second, iat: now - 500 })))).status, 101);
  assert.deepEqual(restarted.sockets[0].sent, []);
  await socketEnded(restarted.ctx, f.sockets[0]);
  assert.equal((await restarted.fetch(webhook(event({ head: c })))).status, 204);
  assert.deepEqual(restarted.sockets[0].sent, [
    { v: 1, kind: 'refresh', generation: second, pr: 31, head: c },
  ]);
});

test('issuer denies untrusted dispatch and Stop cannot mint admission', async () => {
  for (const overrides of [{ GITHUB_REF: 'refs/heads/feature' },
    { GITHUB_EVENT_NAME: 'push' }, { GITHUB_RUN_ATTEMPT: '2' },
    { TRIGGERING_ACTOR: 'foreign' }, { GITHUB_WORKFLOW_REF: 'foreign' }]) {
    assert.throws(() => createManualIssuer({ dispatch: { ...dispatch, ...overrides }, privateKey }));
  }
  await assert.rejects(stopIssuer.reserve(0, claims, claims));
  const proposal = await issuer.reserve(0, claims, claims);
  await assert.rejects(proposal.release({ revision: 1, generation: second, state: 'reserved', highWater: claims.iat }));
});

test('unreserved admission, cross-domain authorization and mutated ticket fail closed', async () => {
  const f = fixture(), unreserved = await ticket();
  assert.equal((await f.fetch(connect(unreserved))).status, 409);
  assert.equal((await f.fetch(control(unreserved))).status, 403);
  const proposal = await issuer.reserve(0, claims, claims);
  assert.equal((await f.fetch(connect(proposal.authorization))).status, 403);
  const res = await f.fetch(control(proposal.authorization));
  assert.equal(res.status, 200);
  const admitted = await proposal.release(await res.json());
  await assert.rejects(proposal.release({ revision: 1, generation: first, state: 'reserved', highWater: claims.iat }));
  assert.equal((await f.fetch(connect(await ticket({ codespaceId: 456 })))).status, 409);
  assert.equal((await f.fetch(connect(admitted))).status, 101);
});

test('Stop fences delayed reserve, unused ticket and stale commands across restart', async () => {
  const f = fixture();
  const delayed = await issuer.reserve(0, claims, claims);
  const oldStop = await stopIssuer.stop(0);
  assert.equal((await f.fetch(control(oldStop))).status, 200);
  assert.equal((await f.fetch(control(delayed.authorization))).status, 409);
  const unused = await prepare(f);
  assert.equal((await inspect(f)).state, 'reserved');
  assert.equal((await f.fetch(control(oldStop))).status, 409);
  assert.equal((await stop(f)).status, 200);
  const restarted = fixture(f.existing, []);
  assert.equal((await restarted.fetch(connect(unused))).status, 409);
  assert.equal((await restarted.fetch(control(delayed.authorization))).status, 409);
  const fresh = await prepare(restarted, { generation: second, iat: now - 500 });
  assert.equal((await restarted.fetch(connect(fresh))).status, 101);
});

test('Stop and admission race serializes to revoked state in either ordering', async () => {
  for (const stopFirst of [true, false]) {
    const f = fixture(), header = await prepare(f);
    const fence = await stopIssuer.stop((await inspect(f)).revision);
    const calls = stopFirst ? [f.fetch(control(fence)), f.fetch(connect(header))] :
      [f.fetch(connect(header)), f.fetch(control(fence))];
    const responses = await Promise.all(calls);
    assert.equal(responses[stopFirst ? 0 : 1].status, 200);
    assert.ok([101, 409].includes(responses[stopFirst ? 1 : 0].status));
    assert.equal((await inspect(f)).state, 'idle');
    assert.equal((await f.fetch(connect(header))).status, 409);
    assert.ok(f.sockets.every(ws => ws.readyState === 3));
    await f.fetch(webhook());
    assert.ok(f.sockets.every(ws => ws.sent.every(h => h.kind !== 'refresh')));
  }
});

test('signed terminal event invalidates pending reservation without opening a socket', async () => {
  const f = fixture(), header = await prepare(f);
  assert.equal((await f.fetch(webhook(event({ action: 'closed' })))).status, 204);
  assert.equal((await inspect(f)).state, 'idle');
  assert.equal((await f.fetch(connect(header))).status, 409);
  assert.equal(f.sockets.length, 0);
});

test('Stop persists fence before terminal notification and rejects late Stop', async () => {
  const f = fixture(), header = await prepare(f);
  assert.equal((await f.fetch(connect(header))).status, 101);
  const previous = await inspect(f), fence = await stopIssuer.stop(previous.revision);
  let flushed = false;
  f.ctx.storage.sync = async () => {
    const r = f.existing.get('admission-v1');
    assert.equal(r.active, null);
    assert.equal(r.pending, null);
    assert.equal(r.revision, previous.revision + 1);
    flushed = true;
  };
  const ws = f.sockets[0], send = ws.send.bind(ws);
  ws.send = value => { assert.ok(flushed); send(value); };
  assert.equal((await f.fetch(control(fence))).status, 200);
  assert.deepEqual(ws.sent, [{ v: 1, kind: 'revoke', generation: first, pr: 31, reason: 'stop' }]);
  assert.equal(ws.readyState, 3);
  f.ctx.storage.sync = async () => {};
  const fresh = await prepare(f, { generation: second, iat: now - 500 });
  assert.equal((await f.fetch(connect(fresh))).status, 101);
  assert.equal((await f.fetch(control(fence))).status, 409);
  assert.equal(f.sockets[1].readyState, 1);
});

test('control accepts zero bytes, rejects nonempty bodies without mutating fence', async () => {
  const f = fixture(), header = await stopIssuer.stop(0);
  const req = body => new Request('https://relay.invalid/control', {
    method: 'POST', headers: { authorization: header }, body,
  });
  assert.equal((await f.fetch(req('x'))).status, 403);
  assert.equal((await inspect(f)).revision, 0);
  assert.equal((await f.fetch(req(new Uint8Array(0)))).status, 200);
  assert.equal((await inspect(f)).revision, 1);
});

test('relay control client reserves and fences merged PR webhook revocation cleanly', async () => {
  const f = fixture();
  const res = await reserveRelayAdmission({
    relayOrigin: 'https://relay.invalid',
    privateKey,
    dispatch,
    tuple: { pr: claims.pr, branch: claims.branch, head: claims.head, base: claims.base,
      mergeBase: claims.mergeBase, codespace: claims.codespace, codespaceId: claims.codespaceId },
    now: () => now,
    request: async (url, opts) => f.fetch(new Request(url, opts)),
  });
  assert.equal(res.revision, 1);
  assert.equal((await f.fetch(connect(res.admission))).status, 101);
  const ws = f.sockets[0];
  // Merged PR arrives as pull_request closed with merged: true.
  const mergedBody = event({ action: 'closed', head: b });
  mergedBody.pull_request.merged = true;
  assert.equal((await f.fetch(webhook(mergedBody))).status, 204);
  assert.deepEqual(ws.sent, [{ v: 1, kind: 'revoke', generation: res.claims.generation, pr: 31, reason: 'closed' }]);
  assert.equal(ws.readyState, 3);
  const stopResult = await fenceRelayStop({
    relayOrigin: 'https://relay.invalid',
    privateKey,
    dispatch: { ...dispatch, PREVIEW_OPERATION: 'codespaces_stop' },
    now: () => now,
    request: async (url, opts) => f.fetch(new Request(url, opts)),
  });
  assert.deepEqual(stopResult, { fenced: true, revision: 3, state: 'idle' });
});

test('postRelayControl enforces streaming MAX_RESPONSE limit, timeout, and malformed JSON', async () => {
  const encUtf8 = new TextEncoder();
  const makeChunked = (chunks, contentLength) => {
    let pulled = 0, cancelled = false;
    const body = new ReadableStream({
      pull(controller) {
        if (pulled >= chunks.length) { controller.close(); return; }
        controller.enqueue(encUtf8.encode(chunks[pulled++]));
      },
      cancel() { cancelled = true; },
    }, { highWaterMark: 0 });
    const headers = contentLength !== undefined ? { 'content-length': contentLength } : {};
    return { response: new Response(body, { status: 200, headers }), state: () => ({ pulled, cancelled }) };
  };

  // Oversized chunked response without Content-Length stops reading and cancels stream.
  const chunked = makeChunked(['a'.repeat(3000), 'b'.repeat(2000), 'c'.repeat(5000)]);
  await assert.rejects(postRelayControl('https://relay.invalid', 'Bearer tok', {
    request: async () => chunked.response,
  }), /RELAY_RESPONSE_TOO_LARGE/);
  assert.equal(chunked.state().cancelled, true);
  assert.equal(chunked.state().pulled, 2);

  // Oversized and malformed declared Content-Length cancel body immediately before reading.
  for (const badLen of ['4097', 'not-a-number', '-5']) {
    const declared = makeChunked(['small'], badLen);
    await assert.rejects(postRelayControl('https://relay.invalid', 'Bearer tok', {
      request: async () => declared.response,
    }), /RELAY_RESPONSE_TOO_LARGE/);
    assert.equal(declared.state().cancelled, true);
    assert.equal(declared.state().pulled, 0);
  }

  // Stalled stream aborts cleanly on timeoutMs.
  let stalledCancelled = false;
  const stalled = new Response(new ReadableStream({
    pull() { return new Promise(() => {}); },
    cancel() { stalledCancelled = true; },
  }), { status: 200 });
  await assert.rejects(postRelayControl('https://relay.invalid', 'Bearer tok', {
    timeoutMs: 80,
    request: async () => stalled,
  }), /RELAY_TIMEOUT/);
  assert.equal(stalledCancelled, true);

  // Malformed JSON fails closed.
  await assert.rejects(postRelayControl('https://relay.invalid', 'Bearer tok', {
    request: async () => new Response('{not-json', { status: 200 }),
  }), /RELAY_RESPONSE_INVALID/);

  // fenceRelayStop absorbs oversized response so unconditional Codespace Stop can proceed.
  const oversized = makeChunked(['x'.repeat(5000)]);
  const fenced = await fenceRelayStop({
    relayOrigin: 'https://relay.invalid',
    privateKey,
    dispatch: { ...dispatch, PREVIEW_OPERATION: 'codespaces_stop' },
    now: () => now,
    request: async () => oversized.response,
  });
  assert.deepEqual(fenced, { fenced: false, reason: 'RELAY_UNAVAILABLE' });
  assert.equal(oversized.state().cancelled, true);

  // Hanging cancel() on oversized declared/chunked bodies must never delay Stop.
  for (const [chunks, headerLen] of [[['small'], '4097'], [['z'.repeat(5000)], undefined]]) {
    let cancelCalled = false;
    const body = new ReadableStream({
      pull(controller) { controller.enqueue(encUtf8.encode(chunks[0])); },
      cancel() { cancelCalled = true; return new Promise(() => {}); },
    }, { highWaterMark: 0 });
    const headers = headerLen ? { 'content-length': headerLen } : {};
    const started = Date.now();
    await assert.rejects(postRelayControl('https://relay.invalid', 'Bearer tok', {
      timeoutMs: 2000,
      request: async () => new Response(body, { status: 200, headers }),
    }), /RELAY_RESPONSE_TOO_LARGE/);
    assert.equal(cancelCalled, true);
    assert.ok(Date.now() - started < 500, 'hanging cancel() must not block RELAY_RESPONSE_TOO_LARGE');
  }
});
