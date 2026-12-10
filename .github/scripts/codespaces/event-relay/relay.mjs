import { MAX_BODY, REPO_ID, nextHint, parseHint, readBoundedBody, verifyAdmission, verifyWebhook } from './protocol.mjs';

const RECORD = 'admission-v1';
const reply = status => new Response(null, { status, headers: { 'cache-control': 'no-store' } });
const enabled = env => env.RELAY_ENABLED === 'true' &&
  typeof env.WEBHOOK_SECRET === 'string' && /^[a-f0-9]{64}$/.test(env.WEBHOOK_SECRET) &&
  typeof env.ADMISSION_PUBLIC_KEY === 'string' && /^[A-Za-z0-9_-]{43}$/.test(env.ADMISSION_PUBLIC_KEY);
const openSockets = ctx => ctx.getWebSockets().filter(ws => ws.readyState === 1);
const close = ws => { try { ws.close(1008, 'session ended'); } catch { /* no remote action */ } };
const generationOf = ws => { try { return ws.deserializeAttachment()?.generation; } catch { return undefined; } };
const socketFor = (ctx, active) => {
  const sockets = openSockets(ctx);
  return active && sockets.length === 1 && generationOf(sockets[0]) === active.generation ? sockets[0] : null;
};
const empty = () => ({ highWater: 0, generation: null, active: null });

async function readRecord(ctx) {
  const r = await ctx.storage.get(RECORD);
  if (r === undefined) return empty();
  if (!r || !Number.isSafeInteger(r.highWater) || r.highWater < 0 ||
      (r.highWater > 0 && typeof r.generation !== 'string') ||
      (r.active !== null && (!r.active || r.active.generation !== r.generation ||
        r.active.iat !== r.highWater || !Array.isArray(r.active.seen)))) throw Error('INVALID_RECORD');
  return r;
}
const write = (ctx, r) => ctx.storage.put(RECORD, r);
async function revoke(ctx, r) {
  // Retain the monotonic admission high-water even after socket death.
  try { await write(ctx, { ...r, active: null }); }
  finally { for (const ws of openSockets(ctx)) close(ws); }
}

async function serialized(ctx, fn) {
  // All request bytes/crypto are complete before entering this short critical
  // section. Only local DO storage and attached sockets are accessed here.
  return ctx.blockConcurrencyWhile(async () => {
    try { return await fn(); }
    catch { for (const ws of openSockets(ctx)) close(ws); return reply(503); }
  });
}

function upgrade(ctx, generation) {
  const pair = new WebSocketPair();
  const [client, server] = Object.values(pair);
  ctx.acceptWebSocket(server);
  server.serializeAttachment({ generation });
  return new Response(null, { status: 101, webSocket: client });
}

export function route(request) {
  const u = new URL(request.url);
  if (u.search || u.hash) return null;
  if (u.pathname === '/webhook' && request.method === 'POST') return 'webhook';
  if (u.pathname === '/connect' && request.method === 'GET') return 'connect';
  return null;
}

export async function entryFetch(request, env) {
  if (!enabled(env) || !route(request)) return reply(404);
  try { return await env.RELAY.get(env.RELAY.idFromName(String(REPO_ID))).fetch(request); }
  catch { return reply(503); }
}

// Test injection is limited to time and the platform WebSocket upgrade
// adapter, not authentication or state decisions. Production uses defaults.
export async function relayFetch(ctx, env, request, { now = Date.now, makeUpgrade = upgrade } = {}) {
  if (!enabled(env)) return reply(404);
  const kind = route(request);
  if (kind === 'connect') {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket' ||
        request.headers.has('origin')) return reply(403);
    const c = await verifyAdmission(request.headers.get('authorization'), env.ADMISSION_PUBLIC_KEY, now());
    if (!c) return reply(403);
    return serialized(ctx, async () => {
      const r = await readRecord(ctx);
      // Recheck expiry after crypto and admission lock. No replacement or
      // reconnection while a generation is attached, even with a new ticket.
      if (c.exp <= now() || c.iat <= r.highWater || c.generation === r.generation ||
          openSockets(ctx).length !== 0) return reply(409);
      const active = { generation: c.generation, iat: c.iat, pr: c.pr,
        branch: c.branch, seen: [c.head] };
      await write(ctx, { highWater: c.iat, generation: c.generation, active });
      try { return makeUpgrade(ctx, c.generation); }
      catch { await revoke(ctx, { highWater: c.iat, generation: c.generation, active }); return reply(503); }
    });
  }
  if (kind !== 'webhook') return reply(404);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) return reply(415);
  const signature = request.headers.get('x-hub-signature-256');
  if (!/^sha256=[a-f0-9]{64}$/.test(signature ?? '')) return reply(403);
  const declared = request.headers.get('content-length');
  if (declared !== null && Number(declared) > MAX_BODY) return reply(413);
  let raw;
  try { raw = await readBoundedBody(request); } catch { return reply(400); }
  if (!raw) return reply(413);
  if (!await verifyWebhook(raw, signature, env.WEBHOOK_SECRET)) return reply(403);
  if (request.headers.get('x-github-event') !== 'pull_request') return reply(204);
  const hint = parseHint(raw);
  if (!hint) return reply(204);
  return serialized(ctx, async () => {
    const r = await readRecord(ctx);
    const ws = socketFor(ctx, r.active);
    if (!ws) {
      // No socket, no queued event, no admission, no attempted reconnect.
      if (r.active || openSockets(ctx).length) await revoke(ctx, r);
      return reply(204);
    }
    const result = nextHint(r.active, hint);
    if (result.kind === 'ignore') return reply(204);
    if (result.kind === 'revoke' || result.kind === 'capacity') {
      // Terminal state is committed before sending the last hint. Failure or
      // peer disconnect still leaves the generation revoked at the relay.
      try {
        await write(ctx, { ...r, active: null });
        // A put() may finish while SQLite writes remain buffered. Flush the
        // terminal state before the outgoing message/close sequence.
        await ctx.storage.sync();
        ws.send(JSON.stringify({ v: 1, kind: 'revoke', generation: r.generation,
          pr: r.active.pr, reason: result.kind === 'capacity' ? 'capacity' : 'closed' }));
      } finally {
        // Unlike best-effort cleanup, do not hide a terminal close exception.
        // serialized() returns 503 and attempts cleanup; the generation is
        // already revoked and cannot be used to deliver another refresh.
        ws.close(1008, 'session ended');
      }
      return reply(204);
    }
    // At-most-attempt delivery. A crash between persistence and send can
    // lose a hint; there is no offline replay or delivery guarantee.
    await write(ctx, { ...r, active: result.active });
    try { ws.send(JSON.stringify({ v: 1, kind: 'refresh', generation: r.generation,
      pr: hint.pr, head: hint.head })); }
    catch { await revoke(ctx, r); return reply(503); }
    return reply(204);
  });
}

export async function socketEnded(ctx, ws) {
  return serialized(ctx, async () => {
    const r = await readRecord(ctx);
    // A late close/error from an old socket must not revoke a newer session.
    if (r.active && (generationOf(ws) === r.generation || !socketFor(ctx, r.active))) {
      await write(ctx, { ...r, active: null });
    }
    close(ws);
    return reply(204);
  });
}
