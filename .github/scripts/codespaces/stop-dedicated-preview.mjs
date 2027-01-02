import { isActionsRepository, OWNER_ID } from '../../../scripts/native/repository-identity.mjs';
// Main-owned lifecycle control. No SSH, SCP, start API or source checkout.
import { execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { ghChildEnv } from './activate-pr-preview-event.mjs';
import { fenceRelayStop, importPrivateEd25519Key } from './event-relay/control-client.mjs';
import { KNOWN_EDITING_CODESPACE, requireDedicatedPreviewCodespace } from './verify-pr-preview-codespace.mjs';

export function requireStopDispatch(env) {
  if (!isActionsRepository(env) || env.GITHUB_ACTOR_ID !== String(OWNER_ID) || env.GITHUB_REF !== 'refs/heads/main' ||
      env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || env.GITHUB_ACTOR !== 'im-tnyx' ||
      env.TRIGGERING_ACTOR !== 'im-tnyx' || env.GITHUB_RUN_ATTEMPT !== '1' ||
      env.PREVIEW_OPERATION !== 'codespaces_stop') throw Error('STOP_DISPATCH_DENIED');
}

export async function fenceRelayStopForShutdown(env, {
  request = fetch,
  timeoutMs = 10_000,
  now = Date.now,
  log = console.log,
  allowLoopback = false,
} = {}) {
  if (!env.RELAY_ORIGIN && !env.RELAY_ADMISSION_PRIVATE_KEY) return { skipped: true };
  if (!env.RELAY_ORIGIN || !env.RELAY_ADMISSION_PRIVATE_KEY) {
    log('::warning::RELAY_STOP_UNAVAILABLE: incomplete relay configuration; proceeding with unconditional Codespace shutdown.');
    return { fenced: false, reason: 'RELAY_UNCONFIGURED' };
  }
  try {
    const privateKey = await importPrivateEd25519Key(env.RELAY_ADMISSION_PRIVATE_KEY);
    const result = await fenceRelayStop({
      relayOrigin: env.RELAY_ORIGIN,
      privateKey,
      dispatch: env,
      now,
      request,
      timeoutMs,
      allowLoopback,
    });
    if (result.fenced) log(`RELAY_STOP_FENCED: generation fenced (state=${result.state ?? 'idle'}).`);
    else log('::warning::RELAY_STOP_UNAVAILABLE: proceeding with unconditional Codespace shutdown.');
    return result;
  } catch {
    log('::warning::RELAY_STOP_UNAVAILABLE: proceeding with unconditional Codespace shutdown.');
    return { fenced: false, reason: 'RELAY_UNAVAILABLE' };
  }
}

export async function stopDedicatedPreview(name, id, api, pause = wait, attempts = 24, repository) {
  if (typeof name !== 'string' || name.length > 128 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) ||
      name === KNOWN_EDITING_CODESPACE || typeof id !== 'string' ||
      !/^[1-9][0-9]*$/.test(id) || !Number.isSafeInteger(Number(id))) throw Error('STOP_IDENTITY_DENIED');
  const path = '/user/codespaces/' + name;
  const state = async () => {
    const metadata = await api('GET', path);
    try { requireDedicatedPreviewCodespace(metadata, name, id, repository); }
    catch { throw Error('STOP_IDENTITY_DENIED'); }
    return metadata.state;
  };
  const initial = await state();
  if (initial === 'Shutdown') return 'ALREADY_STOPPED';
  if (initial === 'Available') await api('POST', path + '/stop');
  else if (initial !== 'ShuttingDown') throw Error('STOP_STATE_UNSUPPORTED');
  for (let i = 0; i < attempts; i++) {
    const current = await state();
    if (current === 'Shutdown') return 'STOPPED';
    if (!['Available', 'ShuttingDown'].includes(current)) throw Error('STOP_STATE_CHANGED');
    if (i + 1 < attempts) await pause(5000);
  }
  throw Error('STOP_TIMEOUT');
}

export function createStopCodespacesApi(env = process.env, run = execFileSync) {
  const childEnv = ghChildEnv(env);
  return (method, path) => {
    try {
      const output = run('gh', ['api', '--method', method, path], {
        encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 12000, maxBuffer: 1024 * 1024,
        env: childEnv,
      });
      return method === 'GET' ? JSON.parse(output) : null;
    } catch { throw Error('STOP_API_FAILED'); }
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    requireStopDispatch(process.env);
    if (!process.env.GH_TOKEN) throw Error('STOP_CREDENTIAL_MISSING');
    const api = createStopCodespacesApi(process.env);
    await fenceRelayStopForShutdown(process.env);
    const result = await stopDedicatedPreview(process.env.PREFERRED_CODESPACE, process.env.PREFERRED_CODESPACE_ID, api, wait, 24, process.env.GITHUB_REPOSITORY);
    console.log('CODESPACES_' + result + ': Dedicated preview Codespace shutdown verified.');
  } catch (error) {
    console.error('::error::' + (/^STOP_[A-Z_]+$/.test(error?.message ?? '') ? error.message : 'STOP_FAILED'));
    process.exitCode = 1;
  }
}
