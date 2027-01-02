// Isolated relay candidate. No GitHub API, lifecycle credential, SSH, polling,
// queue or remote command. A hint is never checkout authority.
export const REPO = 'im-tnyx/TK-Money';
export const REPO_ID = 1475367706;
export const AUDIENCE = 'tanik-preview-relay:v1';
export const CONTROL_AUDIENCE = 'tanik-preview-relay:control:v1';
export const MAX_BODY = 256 * 1024;
export const MAX_HINTS = 1024;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const SHA = /^[a-f0-9]{40}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const int = n => Number.isSafeInteger(n) && n > 0;
const sha = s => typeof s === 'string' && SHA.test(s);
const branch = s => typeof s === 'string' && s.length <= 200 &&
  /^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(s) && s !== 'main' &&
  !s.includes('..') && !s.includes('//') && !s.endsWith('/') &&
  s.split('/').every(p => !p.startsWith('.') && !p.endsWith('.') && !p.endsWith('.lock'));
// A terminal destination is a Git branch, not an eligible preview source.
// Git allows characters such as + and @ here that Live source admission denies.
const destinationBase = s => typeof s === 'string' && s !== 'main' && s !== '@' &&
  s.length > 0 && !s.startsWith('-') && !s.startsWith('/') && !s.endsWith('/') &&
  !s.endsWith('.') && !s.includes('..') && !s.includes('//') && !s.includes('@{') &&
  !/[\x00-\x20\x7f~^:?*\[\\]/u.test(s) &&
  s.split('/').every(p => p && !p.startsWith('.') && !p.endsWith('.lock'));
// The standalone relay has no repository access. Only a verified webhook can
// supply this identity. A hint still cannot authorize a source or a refresh.
const repo = (r, name) => (name === REPO || name === 'im-tnyx/tnik') &&
  r?.id === REPO_ID && r.full_name === name && r.owner?.id === 271889561 &&
  (r.owner.login === undefined || r.owner.login === 'im-tnyx');
const timestamp = s => typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s)
  ? Date.parse(s) : NaN;

export function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decode64(value, max) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value) || value.length > max ||
      value.length % 4 === 1) throw Error('INVALID_ENCODING');
  const bytes = Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0));
  if (base64url(bytes) !== value) throw Error('INVALID_ENCODING');
  return bytes;
}

// Fixed-order, canonical, signed claims. The future manual-only issuer holds
// the private key; the relay receives only the public key. No mint endpoint.
export function canonicalClaims(c) {
  return { aud: c.aud, repo: c.repo, generation: c.generation, pr: c.pr,
    branch: c.branch, head: c.head, base: c.base, mergeBase: c.mergeBase,
    codespace: c.codespace, codespaceId: c.codespaceId, iat: c.iat, exp: c.exp };
}
const lifetime = (c, now) => int(c.iat) && int(c.exp) &&
  c.iat <= now && c.exp > now && c.exp > c.iat && c.exp - c.iat <= 60_000;
const revision = n => Number.isSafeInteger(n) && n >= 0 && n < Number.MAX_SAFE_INTEGER;
export function validClaims(c, now) {
  return c?.aud === AUDIENCE && c.repo === REPO_ID &&
    typeof c.generation === 'string' && UUID.test(c.generation) && int(c.pr) &&
    branch(c.branch) && [c.head, c.base, c.mergeBase].every(sha) &&
    typeof c.codespace === 'string' && c.codespace.length <= 128 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c.codespace) && int(c.codespaceId) &&
    lifetime(c, now);
}
export function canonicalControl(c) {
  return { aud: c.aud, repo: c.repo, operation: c.operation,
    revision: c.revision, iat: c.iat, exp: c.exp,
    admission: c.admission === null ? null : canonicalClaims(c.admission) };
}
export function validControl(c, now) {
  if (c?.aud !== CONTROL_AUDIENCE || c.repo !== REPO_ID || !lifetime(c, now)) return false;
  if (c.operation === 'inspect') return c.revision === null && c.admission === null;
  if (!revision(c.revision)) return false;
  if (c.operation === 'stop') return c.admission === null;
  return c.operation === 'reserve' && validClaims(c.admission, now) &&
    c.admission.iat === c.iat && c.admission.exp === c.exp;
}

// Separate signature domains. A bearer admission ticket cannot authorize
// control mutations. The relay holds only public verification material.
async function verifyEnvelope(header, publicKey, version, canonical, valid, now) {
  try {
    if (typeof header !== 'string' || header.length > 2048 || !header.startsWith('Bearer ')) return null;
    const [v, encoded, signature, ...extra] = header.slice(7).split('.');
    if (v !== version || extra.length || !encoded || !signature) return null;
    const raw = decode64(encoded, 1600), sig = decode64(signature, 86), keyBytes = decode64(publicKey, 43);
    if (sig.length !== 64 || keyBytes.length !== 32) return null;
    const key = await crypto.subtle.importKey('raw', keyBytes, 'Ed25519', false, ['verify']);
    if (!await crypto.subtle.verify('Ed25519', key, sig, encoder.encode(v + '.' + encoded))) return null;
    const text = decoder.decode(raw), c = JSON.parse(text);
    if (JSON.stringify(canonical(c)) !== text || !valid(c, now)) return null;
    return c;
  } catch { return null; }
}
export function verifyAdmission(header, publicKey, now = Date.now()) {
  return verifyEnvelope(header, publicKey, 'v1', canonicalClaims, validClaims, now);
}
export function verifyControl(header, publicKey, now = Date.now()) {
  return verifyEnvelope(header, publicKey, 'ctl1', canonicalControl, validControl, now);
}

export async function readBoundedBody(request, maxBytes = MAX_BODY) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0 || maxBytes > MAX_BODY) throw Error('INVALID_BODY_LIMIT');
  const length = request.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBytes)) return null;
  if (!request.body) return null;
  const reader = request.body.getReader(), chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { void reader.cancel().catch(() => {}); return null; }
      if (value.byteLength) chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const raw = new Uint8Array(size);
  let offset = 0;
  for (const part of chunks) { raw.set(part, offset); offset += part.byteLength; }
  return raw;
}

export async function verifyWebhook(raw, header, secret) {
  if (!(raw instanceof Uint8Array) || raw.byteLength > MAX_BODY ||
      typeof secret !== 'string' || !/^[a-f0-9]{64}$/.test(secret) ||
      typeof header !== 'string' || !/^sha256=[a-f0-9]{64}$/.test(header)) return false;
  try {
    const sig = Uint8Array.from(header.slice(7).match(/../g), v => parseInt(v, 16));
    // The secret is the literal 64-character hex string configured in GitHub.
    const key = await crypto.subtle.importKey('raw', encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('HMAC', key, sig, raw);
  } catch { return false; }
}

// The unsigned event/delivery headers are not authorization or replay proof.
// Signed body fields are checked independently; only minimal hints survive.
export function parseHint(raw) {
  try {
    const body = JSON.parse(decoder.decode(raw)), p = body.pull_request;
    const name = body.repository?.full_name;
    if (!repo(body.repository, name) || !int(body.number) || p?.number !== body.number) return null;
    if (body.action === 'closed' && p.state === 'closed') {
      const at = timestamp(p.closed_at);
      if (!Number.isFinite(at)) return null;
      // PR number is immutable within the exact repository. Closure must not
      // depend on the old head repository still existing or base staying main.
      return { kind: 'closed', pr: body.number, at };
    }
    // A base edit is terminal only when the signed PR snapshot and change
    // agree that the selected PR moved away from main. A later edit back to
    // main cannot reactivate a consumed admission.
    if (body.action === 'edited' && p.state === 'open' && p.merged === false &&
        p.user?.login === 'im-tnyx' && p.user.id === 271889561 && repo(p.base?.repo, name) && repo(p.head?.repo, name) &&
        destinationBase(p.base.ref) && branch(p.head?.ref) &&
        sha(p.head?.sha) && body.changes?.base?.ref?.from === 'main') {
      const at = timestamp(p.updated_at);
      if (!Number.isFinite(at)) return null;
      return { kind: 'base-retarget', pr: body.number, at };
    }
    if (body.action !== 'synchronize' || p.state !== 'open' || p.merged !== false ||
        p.user?.login !== 'im-tnyx' || p.user.id !== 271889561 || p.base?.ref !== 'main' || !repo(p.base?.repo, name) ||
        !repo(p.head?.repo, name) || !branch(p.head.ref) || !sha(p.head.sha) ||
        !sha(body.before) || body.after !== p.head.sha || body.before === body.after) return null;
    const at = timestamp(p.updated_at);
    if (!Number.isFinite(at)) return null;
    return { kind: 'synchronize', pr: body.number, branch: p.head.ref, head: p.head.sha, at };
  } catch { return null; }
}

export function nextHint(active, hint) {
  if (!active || !hint || active.pr !== hint.pr ||
      hint.at < Math.floor(active.iat / 1000) * 1000) return { kind: 'ignore' };
  // A signed timestamp is only a stale-event filter, not a delivery ordering
  // guarantee. The existing controller must verify current GitHub state.
  if (hint.kind === 'closed' || hint.kind === 'base-retarget')
    return { kind: 'revoke', reason: hint.kind };
  if (hint.kind !== 'synchronize' || hint.branch !== active.branch) return { kind: 'ignore' };
  // Historical SHA membership is not duplicate-delivery proof: A -> B -> A
  // and repeated rollbacks must each reconcile against current GitHub state.
  const known = active.seen.includes(hint.head);
  if (!known && active.seen.length >= MAX_HINTS) return { kind: 'capacity' };
  return { kind: 'notify', active: known ? active :
    { ...active, seen: [...active.seen, hint.head] } };
}
