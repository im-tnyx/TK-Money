// Trusted main-only relay control client. Never imported into PR source or Codespace.
import { createPrivateKey, webcrypto } from 'node:crypto';
import { createManualIssuer } from './issuer.mjs';

const MAX_RESPONSE = 4096;

export function validateRelayOrigin(origin, allowLoopback = false) {
  if (typeof origin !== 'string' || origin.length > 512) {
    throw Error('RELAY_ORIGIN_INVALID');
  }
  let url;
  try { url = new URL(origin); }
  catch { throw Error('RELAY_ORIGIN_INVALID'); }
  const loopback = ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname);
  const protoOk = url.protocol === 'https:' || (allowLoopback && loopback && url.protocol === 'http:');
  if (!protoOk || (!allowLoopback && loopback) || url.origin !== origin ||
      url.username || url.password || url.search || url.hash) {
    throw Error('RELAY_ORIGIN_INVALID');
  }
  return origin;
}

export async function importPrivateEd25519Key(pem) {
  if (typeof pem !== 'string' || !pem.includes('BEGIN PRIVATE KEY')) {
    throw Error('RELAY_KEY_INVALID');
  }
  const key = createPrivateKey({ key: pem, format: 'pem', type: 'pkcs8' });
  const der = key.export({ format: 'der', type: 'pkcs8' });
  return webcrypto.subtle.importKey('pkcs8', der, 'Ed25519', false, ['sign']);
}

async function readBoundedText(response, limit, signal) {
  const declared = response.headers?.get?.('content-length');
  if (declared !== null && declared !== undefined) {
    if (!/^\d+$/.test(declared) || Number(declared) > limit) {
      try { await response.body?.cancel?.(); } catch { /* ignore */ }
      throw Error('RELAY_RESPONSE_TOO_LARGE');
    }
  }
  if (!response.body || typeof response.body.getReader !== 'function') {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > limit) throw Error('RELAY_RESPONSE_TOO_LARGE');
    return text;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  let onAbort, didAbort = false;
  const aborted = signal
    ? new Promise((_resolve, reject) => {
        onAbort = () => {
          didAbort = true;
          reject(Error('RELAY_TIMEOUT'));
          reader.cancel().catch(() => {});
        };
        if (signal.aborted) onAbort();
        else signal.addEventListener('abort', onAbort, { once: true });
      })
    : null;
  try {
    while (true) {
      if (didAbort || signal?.aborted) throw Error('RELAY_TIMEOUT');
      const next = aborted ? await Promise.race([reader.read(), aborted]) : await reader.read();
      if (didAbort || signal?.aborted) throw Error('RELAY_TIMEOUT');
      if (next.done) break;
      const chunk = next.value instanceof Uint8Array ? next.value : Buffer.from(next.value);
      total += chunk.byteLength;
      if (total > limit) {
        try { await reader.cancel(); } catch { /* ignore */ }
        throw Error('RELAY_RESPONSE_TOO_LARGE');
      }
      chunks.push(chunk);
    }
  } finally {
    if (signal && onAbort) signal.removeEventListener('abort', onAbort);
    try { reader.releaseLock(); } catch { /* ignore */ }
  }
  return Buffer.concat(chunks, total).toString('utf8');
}

export async function postRelayControl(origin, authorization, {
  request = fetch,
  timeoutMs = 10_000,
  allowLoopback = false,
} = {}) {
  const base = validateRelayOrigin(origin, allowLoopback);
  const signal = AbortSignal.timeout(timeoutMs);
  const response = await request(base + '/control', {
    method: 'POST',
    redirect: 'error',
    cache: 'no-store',
    signal,
    headers: {
      authorization,
      'content-length': '0',
    },
  });
  if (response.redirected) throw Error('RELAY_REDIRECT_DENIED');
  const text = await readBoundedText(response, MAX_RESPONSE, signal);
  let body = null;
  if (text) {
    try { body = JSON.parse(text); }
    catch { throw Error('RELAY_RESPONSE_INVALID'); }
  }
  return { status: response.status, body };
}

export async function reserveRelayAdmission({
  relayOrigin,
  privateKey,
  dispatch,
  tuple,
  now = Date.now,
  request = fetch,
  timeoutMs = 10_000,
  allowLoopback = false,
}) {
  const issuer = createManualIssuer({ dispatch, privateKey, now });
  const inspectRes = await postRelayControl(relayOrigin, await issuer.inspect(),
    { request, timeoutMs, allowLoopback });
  if (inspectRes.status !== 200 || !Number.isSafeInteger(inspectRes.body?.revision) ||
      inspectRes.body.revision < 0) {
    throw Error('RELAY_INSPECT_FAILED');
  }
  const proposal = await issuer.reserve(inspectRes.body.revision, tuple);
  const reserveRes = await postRelayControl(relayOrigin, proposal.authorization,
    { request, timeoutMs, allowLoopback });
  if (reserveRes.status !== 200 || !reserveRes.body) {
    throw Error('RELAY_RESERVE_FAILED');
  }
  const admission = await proposal.release(reserveRes.body);
  return {
    admission,
    claims: proposal.claims,
    revision: reserveRes.body.revision,
  };
}

export async function fenceRelayStop({
  relayOrigin,
  privateKey,
  dispatch,
  now = Date.now,
  request = fetch,
  timeoutMs = 10_000,
  allowLoopback = false,
}) {
  try {
    const issuer = createManualIssuer({ dispatch, privateKey, now });
    const inspectRes = await postRelayControl(relayOrigin, await issuer.inspect(),
      { request, timeoutMs, allowLoopback });
    if (inspectRes.status !== 200 || !Number.isSafeInteger(inspectRes.body?.revision) ||
        inspectRes.body.revision < 0) {
      return { fenced: false, reason: 'RELAY_INSPECT_FAILED' };
    }
    const stopRes = await postRelayControl(relayOrigin, await issuer.stop(inspectRes.body.revision),
      { request, timeoutMs, allowLoopback });
    if (stopRes.status !== 200) {
      return { fenced: false, reason: 'RELAY_STOP_REJECTED' };
    }
    return { fenced: true, revision: stopRes.body?.revision, state: stopRes.body?.state };
  } catch {
    return { fenced: false, reason: 'RELAY_UNAVAILABLE' };
  }
}
