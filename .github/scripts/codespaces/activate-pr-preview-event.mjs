import { isActionsRepository, OWNER_ID, matchesRepository } from '../../../scripts/native/repository-identity.mjs';
// Trusted Actions runner: reserve relay admission and activate detached event controller.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fenceRelayStop, importPrivateEd25519Key, reserveRelayAdmission, validateRelayOrigin } from './event-relay/control-client.mjs';
import { requireDedicatedPreviewCodespace } from './verify-pr-preview-codespace.mjs';

const SHA = /^[0-9a-f]{40}$/;
const POSITIVE = /^[1-9][0-9]*$/;
const PUBKEY = /^[A-Za-z0-9_-]{43}$/;
const READONLY_TOKEN = /^(?:ghs_[A-Za-z0-9]{20,252}|github_pat_[A-Za-z0-9_]{22,255})$/;
const CODESPACE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const SSH_DEMUX = [
  'import os, subprocess, sys',
  'hdr = sys.stdin.buffer.readline().decode("ascii").split()',
  'if len(hdr) != 2: sys.exit(2)',
  'plen, slen = int(hdr[0]), int(hdr[1])',
  'if plen < 1 or plen > 8388608 or slen < 1 or slen > 16384: sys.exit(2)',
  'prog = sys.stdin.buffer.read(plen)',
  'sec = sys.stdin.buffer.read(slen)',
  'if len(prog) != plen or len(sec) != slen: sys.exit(2)',
  'r, w = os.pipe()',
  'os.write(w, sec)',
  'os.close(w)',
  'p = subprocess.Popen(["/usr/local/bin/node", "--input-type=module", "-", "activate-event", sys.argv[1], sys.argv[2]], stdin=subprocess.PIPE, pass_fds=(r,))',
  'os.close(r)',
  'p.communicate(prog)',
  'sys.exit(p.returncode)',
].join('\n');

const GH_CHILD_ALLOWLIST = ['GH_TOKEN', 'PATH', 'HOME', 'LANG', 'LC_ALL', 'TMPDIR', 'RUNNER_TEMP'];

export function ghChildEnv(env = process.env) {
  const clean = {};
  for (const key of GH_CHILD_ALLOWLIST) {
    if (typeof env[key] === 'string' && env[key].length > 0) clean[key] = env[key];
  }
  return clean;
}

export function buildFramedActivationInput(program, payloadJson) {
  const progBuf = Buffer.from(program, 'utf8');
  const secBuf = Buffer.from(payloadJson, 'utf8');
  if (!progBuf.length || progBuf.length > 8 * 1024 * 1024 ||
      !secBuf.length || secBuf.length > 16384) {
    throw Error('ACTIVE_EVENT_INPUT_DENIED');
  }
  return Buffer.concat([
    Buffer.from(`${progBuf.length} ${secBuf.length}\n`, 'ascii'),
    progBuf,
    secBuf,
  ]);
}

export function validateEventRunnerEnv(env) {
  if (!isActionsRepository(env) || env.GITHUB_ACTOR_ID !== String(OWNER_ID) || env.GITHUB_REF !== 'refs/heads/main' ||
      env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || env.GITHUB_RUN_ATTEMPT !== '1' ||
      env.GITHUB_ACTOR !== 'im-tnyx' || env.TRIGGERING_ACTOR !== 'im-tnyx' ||
      env.PREVIEW_OPERATION !== 'codespaces_live') {
    throw Error('ACTIVE_EVENT_DISPATCH_DENIED');
  }
  if (!env.GH_TOKEN) throw Error('ACTIVE_EVENT_CREDENTIAL_MISSING');
  if (!env.RELAY_ADMISSION_PRIVATE_KEY || !PUBKEY.test(env.ADMISSION_PUBLIC_KEY ?? '')) {
    throw Error('ACTIVE_EVENT_RELAY_CONFIG_MISSING');
  }
  validateRelayOrigin(env.RELAY_ORIGIN, env.ALLOW_LOOPBACK_RELAY === '1');
  if (!READONLY_TOKEN.test(env.PREVIEW_METADATA_TOKEN ?? '')) {
    throw Error('ACTIVE_LOCAL_AUTH_REQUIRED');
  }
  if (!CODESPACE_NAME.test(env.CODESPACE_NAME ?? '') || env.CODESPACE_NAME.length > 128 ||
      !POSITIVE.test(env.CODESPACE_ID ?? '') || !POSITIVE.test(env.PR_NUMBER ?? '') ||
      !SHA.test(env.TARGET_SHA ?? '') || !SHA.test(env.PR_BASE_SHA ?? '') ||
      !SHA.test(env.MERGE_BASE ?? '') || !['android', 'ios', 'all'].includes(env.TARGET_PLATFORM ?? '')) {
    throw Error('ACTIVE_EVENT_TARGET_DENIED');
  }
}

export const posixQuote = value => `'${String(value).replaceAll("'", "'\\''")}'`;

// Require observed Available state (never Shutdown) before reservation or SSH.
// This closes the observed-state wake gate; an inherent provider race remains
// if Stop finishes between the final metadata check and OpenSSH connect.
export function requireAvailableCodespace(metadata, name, id, repository) {
  requireDedicatedPreviewCodespace(metadata, name, id, repository);
  if (metadata.state !== 'Available') {
    throw Error('ACTIVE_CODESPACE_NOT_AVAILABLE');
  }
  return metadata;
}

export async function activatePreviewEvent({
  env,
  program,
  capturedPr,
  runGh = execFileSync,
  verifyCodespace = (name, id) => {
    const metadata = JSON.parse(runGh('gh', ['api', `/user/codespaces/${name}`], {
      encoding: 'utf8', timeout: 20_000, maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
      env: ghChildEnv(env),
    }));
    requireAvailableCodespace(metadata, name, id, env.GITHUB_REPOSITORY);
    return metadata;
  },
  runSsh = (name, id, framedInput) => runGh('gh', [
    'codespace', 'ssh', '--codespace', name, '--',
    '/usr/bin/python3', '-I', '-S', '-c', posixQuote(SSH_DEMUX), name, id,
  ], {
    input: framedInput, encoding: 'utf8', timeout: 90_000, maxBuffer: 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: ghChildEnv(env),
  }),
  request = fetch,
  now = Date.now,
}) {
  validateEventRunnerEnv(env);
  if (!capturedPr || capturedPr.number !== Number(env.PR_NUMBER) ||
      !matchesRepository(capturedPr.head?.repo, env.GITHUB_REPOSITORY) ||
      !matchesRepository(capturedPr.base?.repo, env.GITHUB_REPOSITORY) ||
      capturedPr.user?.id !== OWNER_ID || capturedPr.user.login !== 'im-tnyx' ||
      capturedPr.base.ref !== 'main' || capturedPr.state !== 'open' || capturedPr.head?.sha !== env.TARGET_SHA ||
      capturedPr.base?.sha !== env.PR_BASE_SHA || !capturedPr.head?.ref) {
    throw Error('ACTIVE_EVENT_PR_MISMATCH');
  }
  const allowLoopback = env.ALLOW_LOOPBACK_RELAY === '1';
  const privateKey = await importPrivateEd25519Key(env.RELAY_ADMISSION_PRIVATE_KEY);
  const dispatch = {
    GITHUB_REPOSITORY: env.GITHUB_REPOSITORY,
    GITHUB_REPOSITORY_ID: env.GITHUB_REPOSITORY_ID,
    GITHUB_REPOSITORY_OWNER_ID: env.GITHUB_REPOSITORY_OWNER_ID,
    GITHUB_ACTOR_ID: env.GITHUB_ACTOR_ID,
    GITHUB_REF: env.GITHUB_REF,
    GITHUB_EVENT_NAME: env.GITHUB_EVENT_NAME,
    GITHUB_RUN_ATTEMPT: env.GITHUB_RUN_ATTEMPT,
    GITHUB_ACTOR: env.GITHUB_ACTOR,
    TRIGGERING_ACTOR: env.TRIGGERING_ACTOR,
    GITHUB_WORKFLOW_REF: env.GITHUB_WORKFLOW_REF,
    GITHUB_SHA: env.GITHUB_SHA,
    PREVIEW_OPERATION: env.PREVIEW_OPERATION,
  };
  verifyCodespace(env.CODESPACE_NAME, env.CODESPACE_ID);
  const tuple = {
    pr: Number(env.PR_NUMBER),
    branch: capturedPr.head.ref,
    head: env.TARGET_SHA,
    base: env.PR_BASE_SHA,
    mergeBase: env.MERGE_BASE,
    codespace: env.CODESPACE_NAME,
    codespaceId: Number(env.CODESPACE_ID),
  };
  const { admission, claims } = await reserveRelayAdmission({
    relayOrigin: env.RELAY_ORIGIN,
    privateKey,
    dispatch,
    tuple,
    now,
    request,
    allowLoopback,
  });
  const payload = JSON.stringify({
    admission,
    relayOrigin: env.RELAY_ORIGIN,
    publicKey: env.ADMISSION_PUBLIC_KEY,
    metadataToken: env.PREVIEW_METADATA_TOKEN,
    expected: {
      generation: claims.generation,
      pr: claims.pr,
      branch: claims.branch,
      head: claims.head,
      base: claims.base,
      mergeBase: claims.mergeBase,
      codespace: claims.codespace,
      codespaceId: claims.codespaceId,
      platform: env.TARGET_PLATFORM,
    },
  });
  const framed = buildFramedActivationInput(program, payload);
  try {
    verifyCodespace(env.CODESPACE_NAME, env.CODESPACE_ID);
    const stdout = runSsh(env.CODESPACE_NAME, env.CODESPACE_ID, framed);
    verifyCodespace(env.CODESPACE_NAME, env.CODESPACE_ID);
    if (!String(stdout).includes(`ACTIVE_EVENT_ACTIVATED: generation=${claims.generation} pr=${claims.pr}`)) {
      throw Error('ACTIVE_EVENT_ACTIVATION_DENIED');
    }
    return { generation: claims.generation, pr: claims.pr };
  } catch (error) {
    await fenceRelayStop({
      relayOrigin: env.RELAY_ORIGIN, privateKey, dispatch, now, request, allowLoopback,
    });
    throw error;
  }
}

if (import.meta.url.startsWith('file:') && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const env = process.env;
    const program = readFileSync(join(env.RUNNER_TEMP, 'trusted-active-preview.mjs'), 'utf8');
    const capturedPr = JSON.parse(readFileSync(join(env.RUNNER_TEMP, 'preview-pr.json'), 'utf8'));
    const result = await activatePreviewEvent({ env, program, capturedPr });
    console.log(`Event refresh active for PR #${result.pr} (generation=${result.generation}).`);
  } catch (error) {
    const code = /^ACTIVE_[A-Z_]+$/.test(error?.message ?? '') ? error.message : 'ACTIVE_EVENT_ACTIVATION_FAILED';
    console.error('::error::' + code);
    process.exitCode = 1;
  }
}
