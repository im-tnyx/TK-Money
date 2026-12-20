// Isolated receiver candidate. The E4A.3c composition is not a production entrypoint.
// The trusted caller owns endpoint/key provenance, process isolation, local
// generation/boot checks, lifecycle lock and abort-aware Git/Metro operations.
import { MAX_HINTS, verifyAdmission } from './protocol.mjs';

const SHA = /^[a-f0-9]{40}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const SUCCESS = new Set(['unchanged', 'updated', 'refreshed']);
const INCOMPLETE = new Set(['retry', 'superseded']);
const TERMINAL = new Set(['closed', 'base-retarget', 'capacity', 'stop']);
const TUPLE = ['generation', 'pr', 'branch', 'head', 'base', 'mergeBase', 'codespace', 'codespaceId'];
const deny = () => { throw Error('EVENT_RECEIVER_INPUT_DENIED'); };
const deferred = () => {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
};

function scope(target) {
  if (typeof target?.generation !== 'string' || !UUID.test(target.generation) ||
      !Number.isSafeInteger(target.pr) || target.pr <= 0 ||
      typeof target.head !== 'string' || !SHA.test(target.head)) deny();
  return Object.freeze({ generation: target.generation, pr: target.pr, head: target.head });
}

function requireCallbacks(options) {
  if (typeof options?.reconcile !== 'function' || typeof options.revoke !== 'function' ||
      !(options.signal instanceof AbortSignal)) deny();
}

// Only canonical, bounded server messages are accepted. SHA is a hint,
// never a fetch/checkout target. Unknown/mis-scoped frames close
// the receiver rather than authorizing another PR or protocol operation.
export function parseReceiverHint(raw, target) {
  if (typeof raw !== 'string' || raw.length > 512 || Buffer.byteLength(raw) > 512) return null;
  try {
    const value = JSON.parse(raw);
    if (value?.v !== 1 || value.generation !== target.generation || value.pr !== target.pr) return null;
    const fixed = { v: 1, kind: value.kind, generation: target.generation, pr: target.pr };
    if (value.kind === 'refresh' && typeof value.head === 'string' && SHA.test(value.head)) {
      fixed.head = value.head;
    } else if (value.kind === 'revoke' && TERMINAL.has(value.reason)) {
      fixed.reason = value.reason;
    } else return null;
    return JSON.stringify(fixed) === raw ? fixed : null;
  } catch { return null; }
}

// This function binds one already-connecting socket. Test code may supply
// a native loopback socket. Production must use the WSS opener below.
// Callback contract: reconcile reselects authoritative PR state under the
// existing lifecycle lock and checks the signal before each mutation and
// publication. revoke fences this generation after in-flight work settles,
// preserves interrupted-refresh evidence, and cannot revoke a newer one.
export function bindEventReceiver(socket, target, options) {
  const selected = scope(target);
  requireCallbacks(options);
  const { reconcile, revoke, signal, handshakeSignal = AbortSignal.timeout(15_000) } = options;
  if (socket?.readyState !== 0 || typeof socket.addEventListener !== 'function' ||
      typeof socket.close !== 'function' || !(handshakeSignal instanceof AbortSignal)) deny();

  const cancellation = new AbortController();
  const ready = deferred(), done = deferred();
  const seen = new Set([selected.head]);
  let opened = false, initial = true, queued = false, busy = false;
  let terminal = null, finalizing = false;
  const identity = { generation: selected.generation, pr: selected.pr };

  const closeSocket = () => {
    // Best effort only; no claim of remote shutdown or completed handshake.
    if (socket.readyState === 0 || socket.readyState === 1) {
      try { socket.close(1000, 'receiver ended'); } catch { /* no further refresh */ }
    }
  };
  function finish() {
    if (!terminal || busy || finalizing) return;
    finalizing = true;
    void (async () => {
      let cleanup = 'complete';
      try { await revoke(Object.freeze({ ...identity, reason: terminal })); }
      catch { cleanup = 'failed'; }
      done.resolve(Object.freeze({ reason: terminal, cleanup }));
    })();
  }
  function end(reason) {
    if (terminal) return;
    terminal = reason;
    queued = false;
    // Immediate local admission barrier. Actual operation cancellation is
    // cooperative; never announce cleanup before the callback has settled.
    cancellation.abort();
    signal.removeEventListener('abort', onAbort);
    handshakeSignal.removeEventListener('abort', onTimeout);
    ready.resolve({ status: 'stopped', reason });
    closeSocket();
    finish();
  }
  function onAbort() { end('local-stop'); }
  function onTimeout() { if (!opened) end('connect-timeout'); }

  function schedule() {
    if (terminal || !opened || busy || (!initial && !queued)) return;
    busy = true;
    void (async () => {
      try {
        while (!terminal && (initial || queued)) {
          const trigger = initial ? 'activation' : 'commit';
          initial = false;
          queued = false;
          if (socket.readyState !== 1) { end('disconnected'); break; }
          const result = await reconcile(Object.freeze({ ...identity, trigger, signal: cancellation.signal }));
          if (terminal) break;
          if (result === 'inactive' || result === 'revoked' || result === 'revoke') {
            end('controller-revoked');
            break;
          }
          if (INCOMPLETE.has(result)) {
            // Only an already-received distinct hint may continue an
            // incomplete cycle. Never create a timer or autonomous retry.
            if (!queued) end('reconcile-incomplete');
            continue;
          }
          if (!SUCCESS.has(result)) { end('controller-result-denied'); break; }
          if (!queued) ready.resolve({ status: 'ready' });
        }
      } catch { end('reconcile-failed'); }
      finally {
        busy = false;
        if (terminal) finish();
        else schedule();
      }
    })();
  }
  function onOpen() {
    if (terminal) { closeSocket(); return; }
    if (opened || socket.readyState !== 1) { end('protocol-error'); return; }
    opened = true;
    handshakeSignal.removeEventListener('abort', onTimeout);
    // Exactly one initial reconciliation covers pushes lost between
    // reservation and admission. It is not an idle refresh or periodic check.
    schedule();
  }
  function onMessage(event) {
    if (terminal) return;
    if (!opened || socket.readyState !== 1) { end('protocol-error'); return; }
    const hint = parseReceiverHint(event.data, selected);
    if (!hint) { end('protocol-error'); return; }
    if (hint.kind === 'revoke') { end(hint.reason); return; }
    // Repeated SHA may be a legitimate rollback or a duplicate delivery.
    // Both must consult current PR metadata; the controller makes unchanged
    // state idempotent. Bound only the distinct-SHA history.
    if (!seen.has(hint.head)) {
      if (seen.size >= MAX_HINTS) { end('capacity'); return; }
      seen.add(hint.head);
    }
    // One bounded pending bit, not a queue of source mutations.
    queued = true;
    schedule();
  }

  socket.addEventListener('open', onOpen);
  socket.addEventListener('message', onMessage);
  socket.addEventListener('close', () => end('disconnected'));
  socket.addEventListener('error', () => end('transport-error'));
  signal.addEventListener('abort', onAbort, { once: true });
  handshakeSignal.addEventListener('abort', onTimeout, { once: true });
  if (signal.aborted) onAbort();
  else if (handshakeSignal.aborted) onTimeout();
  return Object.freeze({ ready: ready.promise, done: done.promise, stop: onAbort });
}

function approvedConnectURL(origin) {
  try {
    if (typeof origin !== 'string' || origin.length > 512) deny();
    const url = new URL(origin);
    // Origin is supplied by trusted configuration, not an event, ticket,
    // environment override or PR source. No URL credential or query token.
    if (url.protocol !== 'https:' || url.origin !== origin ||
        url.username || url.password || url.search || url.hash) deny();
    url.protocol = 'wss:';
    url.pathname = '/connect';
    return url;
  } catch { deny(); }
}

// Exactly one native Node WebSocket attempt. The injected socket constructor
// is for isolated tests; no executable entrypoint or deployed caller exists.
export async function openEventReceiver({ relayOrigin, admission, publicKey, expected, ...options },
  makeSocket = (url, header) => new WebSocket(url, { headers: { authorization: header } })) {
  requireCallbacks(options);
  scope(expected);
  const endpoint = approvedConnectURL(relayOrigin);
  if (options.signal.aborted || options.handshakeSignal?.aborted) deny();
  const claims = await verifyAdmission(admission, publicKey);
  if (!claims || TUPLE.some(key => claims[key] !== expected[key]) ||
      options.signal.aborted || options.handshakeSignal?.aborted) deny();
  let socket;
  try {
    socket = makeSocket(endpoint, admission);
    return bindEventReceiver(socket, claims, options);
  } catch {
    try { socket?.close(1000, 'receiver ended'); } catch { /* no further action */ }
    deny();
  }
}
