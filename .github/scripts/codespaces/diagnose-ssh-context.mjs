import { isActionsRepository, OWNER_ID } from '../../../scripts/native/repository-identity.mjs';
// Trusted main runner. Only fixed, redacted evidence may leave the SSH child.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireDedicatedPreviewCodespace, KNOWN_EDITING_CODESPACE } from './verify-pr-preview-codespace.mjs';
import { REPORT_KEYS, REPORT_PREFIX } from './ssh-context-probe.mjs';

const deny = code => { throw Error(code); };
const OWNER = 'im-tnyx';
const MAX_OUTPUT = 64 * 1024;
const FIXED_ERRORS = new Set([
  'SSH_DIAGNOSTIC_DISPATCH_DENIED', 'SSH_DIAGNOSTIC_CREDENTIAL_MISSING',
  'SSH_DIAGNOSTIC_TARGET_DENIED', 'SSH_DIAGNOSTIC_REPORT_DENIED',
  'SSH_DIAGNOSTIC_API_FAILED', 'SSH_DIAGNOSTIC_IDENTITY_DENIED',
  'SSH_DIAGNOSTIC_NOT_AVAILABLE', 'SSH_DIAGNOSTIC_PROBE_UNAVAILABLE',
  'SSH_DIAGNOSTIC_TRANSPORT_FAILED',
]);

export function requireDiagnosticDispatch(env) {
  if (!isActionsRepository(env) || env.GITHUB_ACTOR_ID !== String(OWNER_ID) || env.GITHUB_REF !== 'refs/heads/main' ||
      env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || env.GITHUB_RUN_ATTEMPT !== '1' ||
      env.GITHUB_ACTOR !== OWNER || env.TRIGGERING_ACTOR !== OWNER) {
    deny('SSH_DIAGNOSTIC_DISPATCH_DENIED');
  }
  if (typeof env.GH_TOKEN !== 'string' || !env.GH_TOKEN.trim()) deny('SSH_DIAGNOSTIC_CREDENTIAL_MISSING');
  const name = env.PREFERRED_CODESPACE, id = env.PREFERRED_CODESPACE_ID;
  if (typeof name !== 'string' || name.length > 128 || name === KNOWN_EDITING_CODESPACE ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) ||
      typeof id !== 'string' || !/^[1-9][0-9]*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    deny('SSH_DIAGNOSTIC_TARGET_DENIED');
  }
  return { name, id };
}

export function diagnosticChildEnvironment(env) {
  const child = {};
  for (const key of ['HOME', 'PATH', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'TMPDIR', 'XDG_CONFIG_HOME']) {
    if (typeof env[key] === 'string') child[key] = env[key];
  }
  return { ...child, GH_TOKEN: env.GH_TOKEN, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_PAGER: 'cat' };
}

export function parseDiagnosticReport(stdout) {
  if (typeof stdout !== 'string' || Buffer.byteLength(stdout) > MAX_OUTPUT) deny('SSH_DIAGNOSTIC_REPORT_DENIED');
  const lines = stdout.split(/\r?\n/).filter(line => line.startsWith(REPORT_PREFIX));
  if (lines.length !== 1) deny('SSH_DIAGNOSTIC_REPORT_DENIED');
  const payload = lines[0].slice(REPORT_PREFIX.length);
  let value;
  try { value = JSON.parse(payload); }
  catch { deny('SSH_DIAGNOSTIC_REPORT_DENIED'); }
  if (!value || Array.isArray(value) || typeof value !== 'object' ||
      Object.keys(value).length !== REPORT_KEYS.length ||
      REPORT_KEYS.some(key => !Object.hasOwn(value, key) || typeof value[key] !== 'boolean') ||
      (value.nameMatches && !value.namePresent) ||
      (value.localAuthFormatMatches && !value.localAuthPresent)) {
    deny('SSH_DIAGNOSTIC_REPORT_DENIED');
  }
  // The fixed probe serializes these keys exactly once, in REPORT_KEYS order.
  // Comparing the original bytes rejects duplicate keys (even identical values),
  // alternate key spellings, reordered keys and noncanonical JSON whitespace.
  const canonical = Object.fromEntries(REPORT_KEYS.map(key => [key, value[key]]));
  if (payload !== JSON.stringify(canonical)) deny('SSH_DIAGNOSTIC_REPORT_DENIED');
  for (const prefix of ['metadata', 'systemEnv', 'systemProfile', 'codespacesProfile']) {
    if (!canonical[prefix + 'Present'] &&
        ['Regular', 'RootOwned', 'WritableByOthers'].some(suffix => canonical[prefix + suffix])) {
      deny('SSH_DIAGNOSTIC_REPORT_DENIED');
    }
  }
  return canonical;
}

// The workflow runs on Linux. A detached child creates a separate process
// group, so aborting SSH also terminates its ordinary local descendants.
// This does not claim to stop remote processes or descendants that escape the
// group. Destroy the pipes on abort so an inherited pipe cannot extend the deadline.
export function runBoundedCommand(command, args, { env, input, timeout, maxBuffer }) {
  return new Promise(resolveResult => {
    const failed = { status: null, stdout: '' };
    if (process.platform !== 'linux') { resolveResult(failed); return; }
    let child;
    try {
      child = spawn(command, args, { env, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch { resolveResult(failed); return; }
    let settled = false, bytes = 0;
    const chunks = [];
    const abort = () => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      if (child.pid) {
        try { process.kill(-child.pid, 'SIGKILL'); }
        catch {
          // The group may already have exited. Still attempt direct cleanup.
          if (child.exitCode === null && child.signalCode === null) {
            try { child.kill('SIGKILL'); } catch { /* fixed failure below */ }
          }
        }
      }
      child.stdin.destroy();
      child.stdout.destroy();
      child.stderr.destroy();
      child.unref();
      resolveResult(failed);
    };
    const deadline = setTimeout(abort, timeout);
    const account = (chunk, capture) => {
      if (settled) return;
      bytes += chunk.length;
      if (bytes > maxBuffer) { abort(); return; }
      if (capture) chunks.push(chunk);
    };
    child.stdout.on('data', chunk => account(chunk, true));
    child.stderr.on('data', chunk => account(chunk, false));
    child.on('error', abort);
    for (const stream of [child.stdin, child.stdout, child.stderr]) stream.on('error', abort);
    child.on('close', status => {
      if (settled) return;
      if (status !== 0) { abort(); return; }
      settled = true;
      clearTimeout(deadline);
      resolveResult({ status, stdout: Buffer.concat(chunks).toString('utf8') });
    });
    child.stdin.end(input);
  });
}

export async function runDiagnostic(env = process.env, {
  execute = runBoundedCommand,
  readProbe = () => readFileSync(new URL('./ssh-context-probe.mjs', import.meta.url), 'utf8'),
} = {}) {
  const { name, id } = requireDiagnosticDispatch(env);
  const childEnv = diagnosticChildEnvironment(env);
  async function gh(args, timeout, code, input) {
    let result;
    try {
      result = await execute('gh', args, {
        env: childEnv, input, timeout, maxBuffer: MAX_OUTPUT,
      });
    } catch { deny(code); }
    if (!result || result.error || result.status !== 0 || typeof result.stdout !== 'string' ||
        Buffer.byteLength(result.stdout) > MAX_OUTPUT) deny(code);
    return result.stdout;
  }
  async function requireAvailable() {
    const raw = await gh(['api', '/user/codespaces/' + name], 15_000, 'SSH_DIAGNOSTIC_API_FAILED');
    let metadata;
    try {
      metadata = JSON.parse(raw);
      requireDedicatedPreviewCodespace(metadata, name, id, env.GITHUB_REPOSITORY);
    } catch { deny('SSH_DIAGNOSTIC_IDENTITY_DENIED'); }
    if (metadata.state !== 'Available') deny('SSH_DIAGNOSTIC_NOT_AVAILABLE');
  }
  await requireAvailable();
  let program;
  try { program = readProbe(); }
  catch { deny('SSH_DIAGNOSTIC_PROBE_UNAVAILABLE'); }
  if (typeof program !== 'string' || !program || Buffer.byteLength(program) > MAX_OUTPUT) {
    deny('SSH_DIAGNOSTIC_PROBE_UNAVAILABLE');
  }
  // Expected name is comparison input, not a remote environment value.
  const stdout = await gh(['codespace', 'ssh', '--codespace', name, '--',
    'node', '--input-type=module', '-', name], 90_000, 'SSH_DIAGNOSTIC_TRANSPORT_FAILED', program);
  const report = parseDiagnosticReport(stdout);
  await requireAvailable();
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const report = await runDiagnostic();
    console.log('SSH_CONTEXT_DIAGNOSTIC_COMPLETE');
    console.log(REPORT_PREFIX + JSON.stringify(report));
  } catch (error) {
    console.error(FIXED_ERRORS.has(error?.message) ? error.message : 'SSH_DIAGNOSTIC_FAILED');
    process.exitCode = 1;
  }
}
