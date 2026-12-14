import type { EnrollmentHistory } from './enrollment-history';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { deriveV2PasswordRoot, type V2Roots } from './v2-container';
import { prepareRecoveryEnrollment, recoveryKeyId } from './v2-recovery';
import { requireBackupDevelopment, type BackupDevelopmentAdmission } from './development-admission';

export type CustodyFailure = 'missing' | 'locked' | 'invalidated' | 'corrupt' | 'unavailable';
export class CustodyError extends Error {
  constructor(readonly state: CustodyFailure) { super(`Protected custody ${state}`); }
}
/** exclusive must serialize across runtimes, including every asynchronous native operation. */
export type ProtectedStore = Readonly<{
  read(name: string): Promise<string | null>;
  write(name: string, value: string): Promise<void>;
  exclusive<T>(work: () => Promise<T>): Promise<T>;
  assertWindow(): void;
  history: EnrollmentHistory;
}>;
export type EnrollmentPhase = 'unconfigured' | 'preparing-keys' | 'recovery-confirmation-pending' |
  'protected-persistence-pending' | 'readback-verification-pending' | 'ready' | 'interrupted' |
  'invalidated' | 'recovery-required';
type Kind = 'device' | 'recovery' | 'password' | 'integrity';
type KeyRef = { kind: Kind; keyId: string; salt: string | null };
type Commit = { version: 1; generation: string; mode: 'off' | 'on'; keys: KeyRef[] };
type Intent = { version: 1; generation: string; phase: Exclude<EnrollmentPhase, 'unconfigured' | 'ready'>; commit: Commit | null; previousGeneration: string | null };
const hexId = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const namespace = 'tkmoney.backup.candidate.v1.';
function parse(raw: string): unknown {
  if (typeof raw !== 'string' || raw.length > 1800) throw new CustodyError('corrupt');
  try { const value: unknown = JSON.parse(raw); if (JSON.stringify(value) !== raw) throw new CustodyError('corrupt'); return value; }
  catch { throw new CustodyError('corrupt'); }
}
function object(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    same(Object.keys(value).sort(), keys.sort());
}
function checkedCommit(value: unknown): Commit {
  if (!object(value, ['version', 'generation', 'mode', 'keys']) || value.version !== 1 || !hexId(value.generation) ||
    !['off', 'on'].includes(value.mode as string) || !Array.isArray(value.keys)) throw new CustodyError('corrupt');
  const kinds = value.mode === 'on' ? ['device', 'recovery', 'integrity', 'password'] : ['device', 'recovery', 'integrity'];
  if (value.keys.length !== kinds.length || value.keys.some((k: unknown, i: number) =>
    !object(k, ['kind', 'keyId', 'salt']) || k.kind !== kinds[i] || !hexId(k.keyId) ||
    (k.kind === 'password' ? !hexId(k.salt) : k.salt !== null))) throw new CustodyError('corrupt');
  return value as unknown as Commit;
}
function identity(kind: Kind, bytes: Uint8Array) {
  if (kind === 'recovery') return recoveryKeyId(bytes);
  const context = utf8ToBytes(`tkmoneybackup-custody-v1/${kind}/`), data = new Uint8Array(context.length + bytes.length);
  data.set(context); data.set(bytes, context.length);
  try { return bytesToHex(sha256(data).subarray(0, 16)); } finally { data.fill(0); }
}
/** No deletion API: old generations remain retained. Successful code re-entry is a one-time confirmation only. */
export function createProtectedCustody(admission: BackupDevelopmentAdmission, store: ProtectedStore,
  random: (size: number) => Promise<Uint8Array>, now: () => number = Date.now) {
  requireBackupDevelopment(admission);
  let phase: EnrollmentPhase = 'unconfigured', serial = 0;
  let failure: CustodyFailure | null = null;
  let cancelDraft: (() => void) | undefined;
  const check = () => { requireBackupDevelopment(admission); store.assertWindow(); };
  async function read(name: string) { check(); const raw = await store.read(namespace + name); check(); return raw; }
  async function write(name: string, value: unknown) {
    const raw = JSON.stringify(value);
    if (raw.length > 1800) throw new CustodyError('corrupt');
    check(); await store.write(namespace + name, raw); check();
    if (await read(name) !== raw) throw new CustodyError('corrupt');
  }
  async function intent(generation: string, next: Intent['phase'], commit: Commit | null, previousGeneration: string | null = null) {
    phase = next; await write('intent', { version: 1, generation, phase: next, commit, previousGeneration });
  }
  async function load(commit: Commit) {
    const keys = new Map<Kind, Uint8Array>();
    try {
      for (const ref of commit.keys) {
        const raw = await read(`${commit.generation}.${ref.kind}`);
        if (raw === null) throw new CustodyError('missing');
        const row = parse(raw);
        if (!object(row, ['version', 'generation', 'kind', 'keyId', 'salt', 'secret']) || row.version !== 1 ||
          row.generation !== commit.generation || row.kind !== ref.kind || row.keyId !== ref.keyId || row.salt !== ref.salt ||
          typeof row.secret !== 'string' || !/^[a-f0-9]{64}$/.test(row.secret)) throw new CustodyError('corrupt');
        const key = hexToBytes(row.secret); keys.set(ref.kind, key);
        if (identity(ref.kind, key) !== ref.keyId) throw new CustodyError('corrupt');
      }
      return keys;
    } catch (e) { for (const key of keys.values()) key.fill(0); throw e; }
  }
  function failed(e: unknown) {
    failure = e instanceof CustodyError ? e.state : 'unavailable';
    phase = e instanceof CustodyError && e.state === 'invalidated' ? 'invalidated' :
      e instanceof CustodyError && ['missing', 'corrupt'].includes(e.state) ? 'recovery-required' : 'interrupted';
  }
  async function manifest(commit: Commit) {
    const raw = await read(`${commit.generation}.manifest`);
    if (raw === null) await write(`${commit.generation}.manifest`, commit);
    else if (!same(checkedCommit(parse(raw)), commit)) throw new CustodyError('corrupt');
  }
  async function head(): Promise<Commit | null> {
    const raw = await read('commit'); if (raw === null) return null;
    const commit = checkedCommit(parse(raw)), retained = await read(`${commit.generation}.manifest`);
    if (retained === null || !same(checkedCommit(parse(retained)), commit)) throw new CustodyError('corrupt');
    return commit;
  }
  async function inspect(): Promise<EnrollmentPhase> {
    const operation = serial;
    let proof: Awaited<ReturnType<EnrollmentHistory['prepare']>>;
    try { proof = await store.history.prepare(); } catch { if (operation === serial) failed(new CustodyError('missing')); return phase; }
    const current = () => { check(); if (operation !== serial) throw new CustodyError('invalidated'); };
    return store.exclusive(async () => {
      try {
        current(); const active = await head(), raw = await read('intent'); current();
        if (raw !== null) {
          const pending = parse(raw);
          if (!object(pending, ['version', 'generation', 'phase', 'commit', 'previousGeneration']) || pending.version !== 1 || !hexId(pending.generation) ||
            (pending.previousGeneration !== null && !hexId(pending.previousGeneration)) ||
            !['preparing-keys', 'recovery-confirmation-pending', 'protected-persistence-pending', 'readback-verification-pending',
              'interrupted', 'invalidated', 'recovery-required'].includes(pending.phase as string)) throw new CustodyError('corrupt');
          // Only a durable confirmed intent may finish a lost commit response. Never reconstruct a missing root.
          if (pending.commit !== null) {
            if (!['protected-persistence-pending', 'readback-verification-pending'].includes(pending.phase as string)) throw new CustodyError('corrupt');
            const commit = checkedCommit(pending.commit);
            if (commit.generation !== pending.generation) throw new CustodyError('corrupt');
            if ((!active && pending.previousGeneration === null) || active &&
              [commit.generation, pending.previousGeneration].includes(active.generation)) {
              const keys = await load(commit); for (const key of keys.values()) key.fill(0); current();
              await manifest(commit); current();
              if (!same(active, commit)) await write('commit', commit); current();
              await store.history.recordExisting(); current();
              failure = null; phase = 'ready'; return phase;
            }
            throw new CustodyError('corrupt');
          }
          if (!active) { phase = 'recovery-required'; return phase; }
          if (active.generation !== pending.generation) {
            // No confirmed replacement exists: retain the previously verified generation, without deleting orphan records.
            const keys = await load(active); for (const key of keys.values()) key.fill(0); current();
            await intent(active.generation, 'readback-verification-pending', active); current();
          }
        }
        if (!active) {
          if (await store.history.inspect(proof) !== 'first-enrollment') throw new CustodyError('missing'); current();
          phase = 'unconfigured'; return phase;
        }
        const keys = await load(active); for (const key of keys.values()) key.fill(0); current();
        await store.history.recordExisting(); current();
        failure = null; phase = 'ready'; return phase;
      } catch (e) { if (operation === serial) failed(e); return phase; }
    });
  }
  async function begin(mode: 'off' | 'on', password?: string) {
    if (mode !== 'off' && mode !== 'on' || (mode === 'on') !== (typeof password === 'string')) throw new CustodyError('unavailable');
    const operation = ++serial;
    cancelDraft?.(); cancelDraft = undefined;
    const proof = await store.history.prepare();
    return store.exclusive(async () => {
      let draft: Awaited<ReturnType<typeof prepareRecoveryEnrollment>> | undefined;
      const keys = new Map<Kind, Uint8Array>();
      function current() { check(); if (operation !== serial) throw new CustodyError('unavailable'); }
      try {
        // A durable intent, even without a key, blocks silent replacement after interruption.
        if (await head() || await read('intent') !== null) throw new CustodyError('unavailable');
        if (await store.history.inspect(proof) !== 'first-enrollment') throw new CustodyError('missing');
        await store.history.reserve(proof); current(); // Durable nonsecret marker commits BEFORE key entropy. No cross-store atomicity assumed.
        const generated = await random(16);
        let generation: string;
        try { if (generated.length !== 16) throw new CustodyError('unavailable'); generation = bytesToHex(generated); }
        finally { generated.fill(0); }
        current(); await intent(generation, 'preparing-keys', null); current();
        draft = await prepareRecoveryEnrollment(random, { now }); cancelDraft = draft.cancel;
        // Use a temporary decoded copy without consuming the single-use external confirmation.
        const { decodeRecoveryCode } = await import('./v2-recovery');
        keys.set('recovery', decodeRecoveryCode(draft.code));
        for (const kind of ['device', 'integrity'] as const) {
          const key = await random(32); keys.set(kind, key);
          if (key.length !== 32) throw new CustodyError('unavailable'); current();
        }
        let salt: Uint8Array | undefined;
        try {
          if (mode === 'on') {
            salt = await random(16); if (salt.length !== 16) throw new CustodyError('unavailable');
            keys.set('password', await deriveV2PasswordRoot(password!, salt)); current();
          }
          password = undefined;
          const refs: KeyRef[] = [];
          for (const kind of ['device', 'recovery', 'integrity', ...(mode === 'on' ? ['password'] as const : [])] as Kind[]) {
            current(); const secret = keys.get(kind)!;
            const ref = { kind, keyId: identity(kind, secret), salt: kind === 'password' ? bytesToHex(salt!) : null };
            refs.push(ref);
            if (await read(`${generation}.${kind}`) !== null) throw new CustodyError('corrupt');
            await write(`${generation}.${kind}`, { version: 1, generation, ...ref, secret: bytesToHex(secret) }); current();
          }
          const commit: Commit = { version: 1, generation, mode, keys: refs };
          await intent(generation, 'recovery-confirmation-pending', null); current();
          const enrollment = draft;
          return Object.freeze({ generation, get code() { return operation === serial ? enrollment.code : ''; },
            async confirm(candidate: string): Promise<boolean> {
              if (operation !== serial || !enrollment.confirm(candidate)) return false;
              // Claim before awaiting: stale and repeated callbacks cannot enter this commit path.
              const confirmation = ++serial; cancelDraft = undefined;
              const confirmed = enrollment.takeConfirmedRoot(); confirmed.fill(0);
              return store.exclusive(async () => {
                try {
                  const current = () => { check(); if (serial !== confirmation) throw new CustodyError('invalidated'); };
                  current(); await intent(generation, 'protected-persistence-pending', commit); current();
                  await intent(generation, 'readback-verification-pending', commit); current();
                  const verified = await load(commit); for (const key of verified.values()) key.fill(0); current();
                  await manifest(commit); current();
                  await write('commit', commit); current();
                  const verifiedHead = await head(); current(); if (!same(verifiedHead, commit)) throw new CustodyError('corrupt');
                  failure = null; phase = 'ready'; return true;
                } catch (e) { failed(e); return false; }
              });
            },
            cancel() { if (operation === serial) { serial++; enrollment.cancel(); cancelDraft = undefined; phase = 'interrupted'; } },
          });
        } finally { salt?.fill(0); }
      } catch (e) { draft?.cancel(); failed(e); throw e instanceof CustodyError ? e : new CustodyError('unavailable'); }
      finally { password = undefined; for (const key of keys.values()) key.fill(0); }
    });
  }
  /** Append a protected generation; retain original DVK/RRK/integrity and every historical KEK. */
  async function changeMode(mode: 'off' | 'on', password?: string) {
    if ((mode !== 'off' && mode !== 'on') || (mode === 'on') !== (typeof password === 'string') || phase !== 'ready')
      throw new CustodyError('unavailable');
    const operation = ++serial;
    return store.exclusive(async () => {
      const prior = await head(); if (!prior) throw new CustodyError('missing');
      const keys = await load(prior); let salt: Uint8Array | undefined;
      const current = () => { check(); if (operation !== serial) throw new CustodyError('invalidated'); };
      try {
        const bytes = await random(16); let generation: string;
        try { if (bytes.length !== 16) throw new CustodyError('unavailable'); generation = bytesToHex(bytes); }
        finally { bytes.fill(0); }
        current(); if (await read(`${generation}.manifest`) !== null) throw new CustodyError('corrupt');
        await intent(generation, 'preparing-keys', null, prior.generation); current();
        if (mode === 'on') {
          salt = await random(16); if (salt.length !== 16) throw new CustodyError('unavailable');
          const next = await deriveV2PasswordRoot(password!, salt); keys.get('password')?.fill(0); keys.set('password', next); current();
        }
        password = undefined;
        const refs: KeyRef[] = [];
        for (const kind of ['device', 'recovery', 'integrity', ...(mode === 'on' ? ['password'] : [])] as Kind[]) {
          current(); const secret = keys.get(kind)!;
          const ref = { kind, keyId: identity(kind, secret), salt: kind === 'password' ? bytesToHex(salt!) : null }; refs.push(ref);
          if (await read(`${generation}.${kind}`) !== null) throw new CustodyError('corrupt');
          await write(`${generation}.${kind}`, { version: 1, generation, ...ref, secret: bytesToHex(secret) }); current();
        }
        const commit: Commit = { version: 1, generation, mode, keys: refs };
        await intent(generation, 'protected-persistence-pending', commit, prior.generation); current();
        await intent(generation, 'readback-verification-pending', commit, prior.generation); current();
        const verified = await load(commit); for (const key of verified.values()) key.fill(0); current();
        await manifest(commit); current(); await write('commit', commit); current();
        failure = null; phase = 'ready'; return generation;
      } catch (e) { failed(e); throw e instanceof CustodyError ? e : new CustodyError('unavailable'); }
      finally { password = undefined; salt?.fill(0); for (const key of keys.values()) key.fill(0); }
    });
  }
  async function withKeys<T>(work: (roots: V2Roots, integrity: Uint8Array, generation: string) => Promise<T>): Promise<T> {
    const operation = serial;
    return store.exclusive(async () => {
      const current = () => { check(); if (operation !== serial || phase !== 'ready') throw new CustodyError('invalidated'); };
      current();
      let salt: Uint8Array | undefined, keys: Map<Kind, Uint8Array> | undefined;
      try {
        const commit = await head(); if (!commit || phase !== 'ready') throw new CustodyError('missing');
        keys = await load(commit);
        current(); const device = commit.keys.find(k => k.kind === 'device')!, password = commit.keys.find(k => k.kind === 'password');
        if (password) salt = hexToBytes(password.salt!);
        const roots: V2Roots = { device: { keyId: device.keyId, root: keys.get('device')! },
          recovery: { root: keys.get('recovery')! }, ...(password ? { password: { keyId: password.keyId,
            root: keys.get('password')!, salt: salt! } } : {}) };
        const result = await work(roots, keys.get('integrity')!, commit.generation); current(); return result;
      } catch (e) { if (operation === serial) failed(e); throw e; }
      finally { salt?.fill(0); if (keys) for (const key of keys.values()) key.fill(0); }
    });
  }
  return Object.freeze({ inspect, begin, changeMode, withKeys, getSnapshot: () => Object.freeze({ phase, failure }),
    invalidate() { serial++; cancelDraft?.(); cancelDraft = undefined; phase = 'invalidated'; } });
}
