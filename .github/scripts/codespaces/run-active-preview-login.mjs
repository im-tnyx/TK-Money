// Trusted Actions runner; login is a candidate, not a sandbox or provenance proof.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireDiagnosticDispatch, diagnosticChildEnvironment,
  parseDiagnosticReport, runBoundedCommand } from './diagnose-ssh-context.mjs';
import { requireDedicatedPreviewCodespace } from './verify-pr-preview-codespace.mjs';

const MAX_OUTPUT = 64 * 1024;
const MAX_PROGRAM = 2 * 1024 * 1024;
const API_TIMEOUT = 15_000;
const PROBE_TIMEOUT = 90_000;
const CONTROL_TIMEOUT = 360_000;
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const POSITIVE = /^[1-9][0-9]*$/u;
const SHA = /^[a-f0-9]{40}$/u;
const NONCE = /^[a-f0-9]{32}$/u;
const ACK = 'ACTIVE_LOGIN_COMPLETION ';
const DISARMED = 'ACTIVE_SESSION_DISARMED';
const RECOVERED = 'ACTIVE_INTERRUPTED_REFRESH_RECOVERED: verified clean detached checkout after boot change.';
const ARMED = 'ACTIVE_SESSION_ARMED: running-only authenticated PR metadata observer; no wake capability.';
const FIXED_ERRORS = new Set([
  'ACTIVE_LOGIN_DISPATCH_DENIED', 'ACTIVE_LOGIN_CREDENTIAL_MISSING',
  'ACTIVE_LOGIN_TARGET_DENIED', 'ACTIVE_LOGIN_INPUT_DENIED',
  'ACTIVE_LOGIN_PROGRAM_DENIED', 'ACTIVE_LOGIN_API_FAILED',
  'ACTIVE_LOGIN_IDENTITY_DENIED', 'ACTIVE_LOGIN_NOT_AVAILABLE',
  'ACTIVE_LOGIN_PROBE_FAILED', 'ACTIVE_LOGIN_REPORT_DENIED',
  'ACTIVE_LOGIN_CONTEXT_DENIED', 'ACTIVE_LOGIN_NAME_MISSING',
  'ACTIVE_LOGIN_NAME_MISMATCH', 'ACTIVE_LOGIN_LOCAL_AUTH_REQUIRED',
  'ACTIVE_LOGIN_WORKSPACE_DENIED', 'ACTIVE_LOGIN_CONTROL_FAILED',
  'ACTIVE_LOGIN_COMPLETION_DENIED',
]);
const deny = code => { throw Error(code); };
const positive = value => typeof value === 'string' && POSITIVE.test(value) &&
  Number.isSafeInteger(Number(value));
const validName = value => typeof value === 'string' && value.length <= 128 &&
  NAME.test(value) && value !== 'automatic-orbit-jjxwq55wqr5gcj7gj';
const validSha = value => typeof value === 'string' && SHA.test(value);

export function requireLoginDispatch(mode, env) {
  if (env.PREVIEW_OPERATION !== 'codespaces_live') deny('ACTIVE_LOGIN_DISPATCH_DENIED');
  let target;
  try {
    target = requireDiagnosticDispatch({ ...env, PREFERRED_CODESPACE: env.CODESPACE_NAME,
      PREFERRED_CODESPACE_ID: env.CODESPACE_ID });
  } catch (error) {
    const code = error?.message;
    if (code === 'SSH_DIAGNOSTIC_CREDENTIAL_MISSING') deny('ACTIVE_LOGIN_CREDENTIAL_MISSING');
    if (code === 'SSH_DIAGNOSTIC_TARGET_DENIED') deny('ACTIVE_LOGIN_TARGET_DENIED');
    deny('ACTIVE_LOGIN_DISPATCH_DENIED');
  }
  const { name, id } = target;
  if (mode === 'disarm') return { name, id, args: [mode, name, id] };
  if (mode !== 'activate' || !positive(env.TARGET_PR) ||
      ![env.TARGET_SHA, env.PR_BASE_SHA, env.MERGE_BASE].every(validSha) ||
      !['android', 'ios', 'all'].includes(env.TARGET_PLATFORM)) deny('ACTIVE_LOGIN_INPUT_DENIED');
  return { name, id, args: [mode, name, id, env.TARGET_PR, env.TARGET_SHA,
    env.PR_BASE_SHA, env.MERGE_BASE, env.TARGET_PLATFORM] };
}

// OpenSSH runs a remote command string through the remote user's shell.
// All dynamic words are validated before interpolation; no caller-supplied code,
// shell syntax, secrets, profile path, or expected environment assignment is allowed.
export function buildLoginCommand(args) {
  const probe = args.length === 1 && validName(args[0]);
  const disarm = args.length === 3 && args[0] === 'disarm' &&
    validName(args[1]) && positive(args[2]);
  const activate = args.length === 8 && args[0] === 'activate' &&
    validName(args[1]) && positive(args[2]) && positive(args[3]) &&
    args.slice(4, 7).every(validSha) && ['android', 'ios', 'all'].includes(args[7]);
  if (!probe && !disarm && !activate) deny('ACTIVE_LOGIN_INPUT_DENIED');
  // Preserve the trusted stdin stream on fd 3 and give login startup /dev/null.
  // This prevents ordinary startup reads from consuming program bytes. It is
  // not protection from malicious same-UID startup code, which could read fd 3.
  // Clear inherited hooks, non-local credentials and loader/Node injection
  // variables before launching even /usr/bin/env and the nested login Bash.
  // The outer SSH shell has already started, and login profiles may execute
  // or reintroduce variables. Clear the same fixed set again before Node.
  // Fail closed at either boundary, including readonly variables. This is
  // defense in depth, not a substitute for trusted startup provenance.
  // Keep the provider-local GITHUB_TOKEN for the existing controller.
  const restricted = 'BASH_ENV ENV GH_TOKEN GH_ENTERPRISE_TOKEN GITHUB_ENTERPRISE_TOKEN PR_READ_TOKEN CODESPACES_TOKEN EXPO_TOKEN NODE_OPTIONS NODE_PATH LD_PRELOAD LD_LIBRARY_PATH LD_AUDIT';
  const body = 'builtin unset ' + restricted + ' || exit 1; ' +
    'exec node --input-type=module - "$@" <&3 3<&-';
  return "command unset " + restricted + " || exit 1; exec /usr/bin/env -u BASH_ENV -u ENV /bin/bash --login -c '" +
    body + "' tk-money-login " + args.join(' ') + ' 3<&0 </dev/null';
}

// Preserve original trusted program bytes and append only a fixed-form nonce
// acknowledgement. Exit-zero before the program executes is not a success.
export function appendCompletion(program, nonce) {
  if (typeof program !== 'string' || !program || !NONCE.test(nonce ?? '') ||
      Buffer.byteLength(program) > MAX_PROGRAM) deny('ACTIVE_LOGIN_PROGRAM_DENIED');
  return program + '\n;if (!process.exitCode) console.log(' + JSON.stringify(ACK + nonce) + ');\n';
}

function requireCompletion(stdout, nonce) {
  if (typeof stdout !== 'string' || Buffer.byteLength(stdout) > MAX_OUTPUT ||
      !NONCE.test(nonce ?? '')) deny('ACTIVE_LOGIN_COMPLETION_DENIED');
  const lines = stdout.split(/\r?\n/u);
  const matches = lines.filter(line => line.startsWith(ACK));
  if (matches.length !== 1 || matches[0] !== ACK + nonce) deny('ACTIVE_LOGIN_COMPLETION_DENIED');
  return lines.slice(0, lines.indexOf(ACK + nonce));
}

export function requireLoginReport(stdout, nonce) {
  const prior = requireCompletion(stdout, nonce);
  let report;
  // Require the report and acknowledgement in order; retain only boolean flags.
  try { report = parseDiagnosticReport(prior.join('\n')); }
  catch { deny('ACTIVE_LOGIN_REPORT_DENIED'); }
  // Reject duplicate reports even if emitted after the acknowledgement.
  try { parseDiagnosticReport(stdout); }
  catch { deny('ACTIVE_LOGIN_REPORT_DENIED'); }
  if (!report.linux || !report.codespacesContext) deny('ACTIVE_LOGIN_CONTEXT_DENIED');
  if (!report.namePresent) deny('ACTIVE_LOGIN_NAME_MISSING');
  if (!report.nameMatches) deny('ACTIVE_LOGIN_NAME_MISMATCH');
  if (!report.localAuthPresent || !report.localAuthFormatMatches) deny('ACTIVE_LOGIN_LOCAL_AUTH_REQUIRED');
  if (!report.workspaceMatches) deny('ACTIVE_LOGIN_WORKSPACE_DENIED');
  // Stat-only metadata observations are not identity or credential provenance.
  return report;
}

export function requireControlResult(mode, stdout, nonce) {
  if (!['disarm', 'activate'].includes(mode)) deny('ACTIVE_LOGIN_INPUT_DENIED');
  const prior = requireCompletion(stdout, nonce);
  const lines = stdout.split(/\r?\n/u);
  const expected = mode === 'disarm' ? DISARMED : ARMED;
  const opposite = mode === 'disarm' ? ARMED : DISARMED;
  const count = value => lines.filter(line => line === value).length;
  if (!prior.includes(expected) || count(expected) !== 1 || count(opposite) !== 0 ||
      lines.some(line => line.startsWith('ACTIVE_CONTROL_FAILED:')) ||
      count(RECOVERED) > 1 || (count(RECOVERED) && (mode !== 'disarm' || !prior.includes(RECOVERED)))) {
    deny('ACTIVE_LOGIN_CONTROL_FAILED');
  }
  // Return exact constant messages only, never arbitrary remote stdout/stderr.
  return mode === 'disarm' && count(RECOVERED) ? [RECOVERED, expected] : [expected];
}

export async function runLoginController(mode, env = process.env, {
  execute = runBoundedCommand,
  readProbe = () => readFileSync(new URL('./ssh-context-probe.mjs', import.meta.url), 'utf8'),
  readProgram = () => {
    if (typeof env.RUNNER_TEMP !== 'string' || !isAbsolute(env.RUNNER_TEMP)) deny('ACTIVE_LOGIN_PROGRAM_DENIED');
    return readFileSync(join(env.RUNNER_TEMP, 'trusted-active-preview.mjs'), 'utf8');
  },
  newNonce = () => randomBytes(16).toString('hex'),
} = {}) {
  const { name, id, args } = requireLoginDispatch(mode, env);
  let probe, program;
  const probeNonce = newNonce(), controlNonce = newNonce();
  if (probeNonce === controlNonce) deny('ACTIVE_LOGIN_PROGRAM_DENIED');
  try {
    probe = appendCompletion(readProbe(), probeNonce);
    program = appendCompletion(readProgram(), controlNonce);
  } catch { deny('ACTIVE_LOGIN_PROGRAM_DENIED'); }
  const childEnv = diagnosticChildEnvironment(env);
  async function gh(args, timeout, code, input) {
    let result;
    try { result = await execute('gh', args, { env: childEnv, input, timeout, maxBuffer: MAX_OUTPUT }); }
    catch { deny(code); }
    if (!result || result.error || result.status !== 0 || typeof result.stdout !== 'string' ||
        Buffer.byteLength(result.stdout) > MAX_OUTPUT) deny(code);
    return result.stdout;
  }
  async function requireAvailable() {
    const raw = await gh(['api', '/user/codespaces/' + name], API_TIMEOUT, 'ACTIVE_LOGIN_API_FAILED');
    let metadata;
    try {
      metadata = JSON.parse(raw);
      requireDedicatedPreviewCodespace(metadata, name, id);
    } catch { deny('ACTIVE_LOGIN_IDENTITY_DENIED'); }
    if (metadata.state !== 'Available') deny('ACTIVE_LOGIN_NOT_AVAILABLE');
  }
  const ssh = (words, input, timeout, code) => gh(
    ['codespace', 'ssh', '--codespace', name, '--', '-T', buildLoginCommand(words)],
    timeout, code, input);

  // No controller mutation before the actual login transport returns an
  // exact name/context/auth/workspace report. Recheck provider API identity.
  await requireAvailable();
  const observed = await ssh([name], probe, PROBE_TIMEOUT, 'ACTIVE_LOGIN_PROBE_FAILED');
  requireLoginReport(observed, probeNonce);
  await requireAvailable();
  const result = await ssh(args, program, CONTROL_TIMEOUT, 'ACTIVE_LOGIN_CONTROL_FAILED');
  const messages = requireControlResult(mode, result, controlNonce);
  await requireAvailable();
  return messages;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3) deny('ACTIVE_LOGIN_INPUT_DENIED');
    const messages = await runLoginController(process.argv[2]);
    console.log('ACTIVE_LOGIN_CONTEXT_VERIFIED: provider name, token format and workspace matched.');
    for (const message of messages) console.log(message);
  } catch (error) {
    console.error(FIXED_ERRORS.has(error?.message) ? error.message : 'ACTIVE_LOGIN_CONTROL_FAILED');
    process.exitCode = 1;
  }
}
