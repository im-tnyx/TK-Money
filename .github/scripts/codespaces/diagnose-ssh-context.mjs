// Trusted main runner. Only fixed, redacted evidence may leave the SSH child.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireDedicatedPreviewCodespace, KNOWN_EDITING_CODESPACE } from './verify-pr-preview-codespace.mjs';
import { REPORT_KEYS, REPORT_PREFIX } from './ssh-context-probe.mjs';

const deny = code => { throw Error(code); };
const OWNER = 'im-tnyx';
const REPO = 'im-tnyx/TK-Money';
const MAX_OUTPUT = 64 * 1024;
const FIXED_ERRORS = new Set([
  'SSH_DIAGNOSTIC_DISPATCH_DENIED', 'SSH_DIAGNOSTIC_CREDENTIAL_MISSING',
  'SSH_DIAGNOSTIC_TARGET_DENIED', 'SSH_DIAGNOSTIC_REPORT_DENIED',
  'SSH_DIAGNOSTIC_API_FAILED', 'SSH_DIAGNOSTIC_IDENTITY_DENIED',
  'SSH_DIAGNOSTIC_NOT_AVAILABLE', 'SSH_DIAGNOSTIC_PROBE_UNAVAILABLE',
  'SSH_DIAGNOSTIC_TRANSPORT_FAILED',
]);

export function requireDiagnosticDispatch(env) {
  if (env.GITHUB_REPOSITORY !== REPO || env.GITHUB_REF !== 'refs/heads/main' ||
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
  let value;
  try { value = JSON.parse(lines[0].slice(REPORT_PREFIX.length)); }
  catch { deny('SSH_DIAGNOSTIC_REPORT_DENIED'); }
  if (!value || Array.isArray(value) || typeof value !== 'object' ||
      Object.keys(value).length !== REPORT_KEYS.length ||
      REPORT_KEYS.some(key => !Object.hasOwn(value, key) || typeof value[key] !== 'boolean') ||
      (value.nameMatches && !value.namePresent) ||
      (value.localAuthFormatMatches && !value.localAuthPresent)) {
    deny('SSH_DIAGNOSTIC_REPORT_DENIED');
  }
  return Object.fromEntries(REPORT_KEYS.map(key => [key, value[key]]));
}

export function runDiagnostic(env = process.env, {
  execute = spawnSync,
  readProbe = () => readFileSync(new URL('./ssh-context-probe.mjs', import.meta.url), 'utf8'),
} = {}) {
  const { name, id } = requireDiagnosticDispatch(env);
  const childEnv = diagnosticChildEnvironment(env);
  function gh(args, timeout, code, input) {
    let result;
    try {
      result = execute('gh', args, {
        env: childEnv, input, encoding: 'utf8', timeout, killSignal: 'SIGKILL',
        maxBuffer: MAX_OUTPUT, stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch { deny(code); }
    if (!result || result.error || result.status !== 0 || typeof result.stdout !== 'string' ||
        Buffer.byteLength(result.stdout) > MAX_OUTPUT) deny(code);
    return result.stdout;
  }
  function requireAvailable() {
    const raw = gh(['api', '/user/codespaces/' + name], 15_000, 'SSH_DIAGNOSTIC_API_FAILED');
    let metadata;
    try {
      metadata = JSON.parse(raw);
      requireDedicatedPreviewCodespace(metadata, name, id);
    } catch { deny('SSH_DIAGNOSTIC_IDENTITY_DENIED'); }
    if (metadata.state !== 'Available') deny('SSH_DIAGNOSTIC_NOT_AVAILABLE');
  }
  requireAvailable();
  let program;
  try { program = readProbe(); }
  catch { deny('SSH_DIAGNOSTIC_PROBE_UNAVAILABLE'); }
  if (typeof program !== 'string' || !program || Buffer.byteLength(program) > MAX_OUTPUT) {
    deny('SSH_DIAGNOSTIC_PROBE_UNAVAILABLE');
  }
  // Expected name is comparison input, not a remote environment value.
  const stdout = gh(['codespace', 'ssh', '--codespace', name, '--',
    'node', '--input-type=module', '-', name], 90_000, 'SSH_DIAGNOSTIC_TRANSPORT_FAILED', program);
  const report = parseDiagnosticReport(stdout);
  requireAvailable();
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const report = runDiagnostic();
    console.log('SSH_CONTEXT_DIAGNOSTIC_COMPLETE');
    console.log(REPORT_PREFIX + JSON.stringify(report));
  } catch (error) {
    console.error(FIXED_ERRORS.has(error?.message) ? error.message : 'SSH_DIAGNOSTIC_FAILED');
    process.exitCode = 1;
  }
}
