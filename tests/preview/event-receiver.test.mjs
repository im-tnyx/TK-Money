import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { setImmediate as tick } from 'node:timers/promises';
import { AUDIENCE, REPO_ID, base64url, canonicalClaims } from '../../.github/scripts/codespaces/event-relay/protocol.mjs';
import { bindEventReceiver, openEventReceiver, parseReceiverHint } from '../../.github/scripts/codespaces/event-relay/receiver.mjs';

const a = 'a'.repeat(40), b = 'b'.repeat(40), c = 'c'.repeat(40), d = 'd'.repeat(40);
const target = { generation: '11111111-1111-4111-8111-111111111111', pr: 31,
  branch: 'feat/finance-domain-foundation', head: a, base: b, mergeBase: c,
  codespace: 'fixture-preview', codespaceId: 123 };
const refresh = (head, overrides = {}) => JSON.stringify({
  v: 1, kind: 'refresh', generation: target.generation, pr: target.pr, head, ...overrides,
});
const terminal = reason => JSON.stringify({
  v: 1, kind: 'revoke', generation: target.generation, pr: target.pr, reason,
});
function defer() { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; }

class Socket extends EventTarget {
  readyState = 0;
  closed = 0;
  open() { this.readyState = 1; this.dispatchEvent(new Event('open')); }
  message(data) { this.dispatchEvent(new MessageEvent('message', { data })); }
  close() {
    this.closed++;
    this.readyState = 3;
    this.dispatchEvent(new Event('close'));
  }
}
function fixture(reconcile = async () => 'unchanged', revoke = async () => {}) {
  const socket = new Socket(), signal = new AbortController(), deadline = new AbortController();
  const cycles = [], ends = [];
  const options = { signal: signal.signal, handshakeSignal: deadline.signal,
    async reconcile(ctx) { cycles.push(ctx); return reconcile(ctx); },
    async revoke(ctx) { ends.push(ctx); return revoke(ctx); },
  };
  const receiver = bindEventReceiver(socket, target, options);
  return { socket, signal, deadline, cycles, ends, receiver };
}

test('receiver reconciles repeated SHA hints; the controller makes duplicate deliveries idempotent', async () => {
  const f = fixture();
  f.socket.open();
  assert.deepEqual(await f.receiver.ready, { status: 'ready' });
  await tick();
  assert.equal(f.cycles.length, 1);
  f.deadline.abort(); // handshake deadline cannot refresh or stop an open socket
  f.socket.message(refresh(a));
  await tick();
  assert.equal(f.cycles.length, 2);
  f.socket.message(refresh(b));
  f.socket.message(refresh(b));
  await tick();
  assert.deepEqual(f.cycles.map(x => x.trigger), ['activation', 'commit', 'commit', 'commit']);
  assert.deepEqual(Object.keys(f.cycles[2]).sort(), ['generation','pr','signal','trigger']);
  f.receiver.stop();
  assert.deepEqual(await f.receiver.done, { reason: 'local-stop', cleanup: 'complete' });
  assert.equal(f.ends.length, 1);
});

test('receiver serializes cycles and coalesces distinct hints during in-flight work', async () => {
  const gate = defer();
  let count = 0, active = 0, maximum = 0;
  const f = fixture(async ctx => {
    count++; active++; maximum = Math.max(maximum, active);
    if (ctx.trigger === 'commit' && count === 2) await gate.promise;
    active--;
    return 'refreshed';
  });
  f.socket.open(); await f.receiver.ready;
  f.socket.message(refresh(b)); await tick();
  f.socket.message(refresh(c)); f.socket.message(refresh(d)); f.socket.message(refresh(c));
  assert.equal(count, 2);
  gate.resolve(); await tick();
  assert.equal(count, 3); assert.equal(maximum, 1);
  f.receiver.stop(); await f.receiver.done;
});

test('receiver handles A -> B -> A -> B and cancels an in-flight rollback on base retarget', async () => {
  const gate = defer();
  const f = fixture(async ctx => {
    if (ctx.trigger === 'commit' && f.cycles.length === 3) await gate.promise;
    return 'updated';
  });
  f.socket.open(); await f.receiver.ready;
  f.socket.message(refresh(b)); await tick();
  f.socket.message(refresh(a)); await tick();
  assert.deepEqual(f.cycles.map(x => x.trigger), ['activation', 'commit', 'commit']);
  f.socket.message(refresh(b));
  f.socket.message(terminal('base-retarget'));
  assert.equal(f.cycles[2].signal.aborted, true);
  gate.resolve();
  assert.deepEqual(await f.receiver.done, { reason: 'base-retarget', cleanup: 'complete' });
  assert.equal(f.cycles.length, 3);
  assert.deepEqual(f.ends, [{ generation: target.generation, pr: 31, reason: 'base-retarget' }]);
});

test('receiver accepts repeated rollbacks without a new socket or timer', async () => {
  const f = fixture();
  f.socket.open(); await f.receiver.ready;
  for (const head of [b, a, b, a]) { f.socket.message(refresh(head)); await tick(); }
  assert.equal(f.cycles.length, 5);
  assert.equal(f.socket.closed, 0);
  f.receiver.stop(); await f.receiver.done;
});

test('Stop aborts current cycle synchronously, drops queued hints, and waits for cleanup', async () => {
  const gate = defer();
  const f = fixture(async ctx => { if (ctx.trigger === 'commit') await gate.promise; return 'refreshed'; });
  f.socket.open(); await f.receiver.ready;
  f.socket.message(refresh(b)); await tick();
  f.socket.message(refresh(c));
  f.socket.message(terminal('stop'));
  assert.equal(f.cycles[1].signal.aborted, true);
  assert.equal(f.ends.length, 0);
  f.socket.message(refresh(d));
  gate.resolve();
  assert.deepEqual(await f.receiver.done, { reason: 'stop', cleanup: 'complete' });
  assert.equal(f.cycles.length, 2); assert.equal(f.ends.length, 1);
  assert.deepEqual(f.ends[0], { generation: target.generation, pr: target.pr, reason: 'stop' });
});

test('terminal event during activation prevents ready acknowledgement and cancels work', async () => {
  const gate = defer();
  const f = fixture(async () => { await gate.promise; return 'refreshed'; });
  f.socket.open();
  f.socket.message(terminal('closed'));
  assert.equal(f.cycles[0].signal.aborted, true);
  assert.deepEqual(await f.receiver.ready, { status: 'stopped', reason: 'closed' });
  gate.resolve(); await f.receiver.done;
  assert.equal(f.ends.length, 1);
});

test('disconnect, socket error and local abort never reopen or replay work', async () => {
  for (const reason of ['disconnected', 'transport-error', 'local-stop']) {
    const f = fixture(); f.socket.open(); await f.receiver.ready;
    if (reason === 'disconnected') f.socket.close();
    if (reason === 'transport-error') f.socket.dispatchEvent(new Event('error'));
    if (reason === 'local-stop') f.signal.abort();
    f.socket.message(refresh(b));
    assert.deepEqual(await f.receiver.done, { reason, cleanup: 'complete' });
    assert.equal(f.cycles.length, 1); assert.equal(f.ends.length, 1);
  }
});

test('handshake deadline and pre-open Stop do not run activation', async () => {
  for (const reason of ['connect-timeout', 'local-stop']) {
    const f = fixture();
    if (reason === 'connect-timeout') f.deadline.abort();
    else f.signal.abort();
    assert.deepEqual(await f.receiver.ready, { status: 'stopped', reason });
    f.socket.open(); // simulate a late callback after local close
    await f.receiver.done;
    assert.equal(f.cycles.length, 0); assert.equal(f.socket.readyState, 3);
  }
});

test('strict receiver frames reject foreign generation, unrelated PR, unknown fields and binary or oversized input', async () => {
  const invalid = [refresh(b, { pr: 99 }), refresh(b, { generation: 'other' }),
    refresh(b, { command: 'fixture-denied' }), refresh('x'),
    refresh(b).replace('"v":1', '"v":1,"v":1'), '{"kind":"unknown"}',
    new Uint8Array(1), 'x'.repeat(513)];
  for (const raw of invalid) {
    assert.equal(parseReceiverHint(raw, target), null);
    const f = fixture(); f.socket.open(); await f.receiver.ready;
    f.socket.message(raw);
    assert.deepEqual(await f.receiver.done, { reason: 'protocol-error', cleanup: 'complete' });
    assert.equal(f.cycles.length, 1);
  }
});

test('incomplete controller result cannot schedule an autonomous retry', async () => {
  for (const outcome of ['retry', 'superseded']) {
    const f = fixture(async ctx => ctx.trigger === 'activation' ? 'unchanged' : outcome);
    f.socket.open(); await f.receiver.ready;
    f.socket.message(refresh(b));
    assert.deepEqual(await f.receiver.done, { reason: 'reconcile-incomplete', cleanup: 'complete' });
    assert.equal(f.cycles.length, 2);
  }
});

test('incomplete cycle may continue only with an already-queued distinct hint', async () => {
  const gate = defer(); let count = 0;
  const f = fixture(async () => { count++; if (count === 2) { await gate.promise; return 'superseded'; } return 'unchanged'; });
  f.socket.open(); await f.receiver.ready;
  f.socket.message(refresh(b)); await tick(); f.socket.message(refresh(c));
  gate.resolve(); await tick();
  assert.equal(count, 3);
  f.receiver.stop(); await f.receiver.done;
});

test('controller failure and cleanup failure are fixed dispositions, not raw exception output', async () => {
  const f = fixture(async () => { throw Error('fixture-sensitive-error'); },
    async () => { throw Error('fixture-sensitive-cleanup'); });
  f.socket.open();
  assert.deepEqual(await f.receiver.ready, { status: 'stopped', reason: 'reconcile-failed' });
  assert.deepEqual(await f.receiver.done, { reason: 'reconcile-failed', cleanup: 'failed' });
});

test('WSS opener verifies signed target tuple and never connects invalid inputs', async () => {
  const { publicKey, privateKey } = await webcrypto.subtle.generateKey('Ed25519', true, ['sign','verify']);
  const pub = base64url(new Uint8Array(await webcrypto.subtle.exportKey('raw', publicKey)));
  const iat = Date.now() - 10;
  const claims = canonicalClaims({ ...target, aud: AUDIENCE, repo: REPO_ID, iat, exp: iat + 30_000 });
  const enc = new TextEncoder();
  const prefix = 'v1.' + base64url(enc.encode(JSON.stringify(claims)));
  const admission = 'Bearer ' + prefix + '.' + base64url(new Uint8Array(
    await webcrypto.subtle.sign('Ed25519', privateKey, enc.encode(prefix))));
  const signal = new AbortController(), deadline = new AbortController();
  const args = { relayOrigin: 'https://relay.invalid', admission, publicKey: pub, expected: target,
    signal: signal.signal, handshakeSignal: deadline.signal, reconcile: async () => 'unchanged', revoke: async () => {} };
  const socket = new Socket(); let attempts = 0;
  const factory = (url, header) => {
    attempts++; assert.equal(url.href, 'wss://relay.invalid/connect'); assert.equal(header, admission); return socket;
  };
  for (const overrides of [{ relayOrigin: 'http://relay.invalid' }, { relayOrigin: 'https://relay.invalid/?ticket=x' },
    { relayOrigin: 'https://user@relay.invalid' }, { admission: 'Bearer invalid' },
    { expected: { ...target, codespaceId: 124 } }, { expected: { ...target, base: d } }]) {
    await assert.rejects(openEventReceiver({ ...args, ...overrides }, factory), /EVENT_RECEIVER_INPUT_DENIED/);
  }
  assert.equal(attempts, 0);
  const receiver = await openEventReceiver(args, factory);
  socket.open(); await receiver.ready; receiver.stop(); await receiver.done;
  assert.equal(attempts, 1);
});
