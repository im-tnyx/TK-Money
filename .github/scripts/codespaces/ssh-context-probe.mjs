// Fixed, read-only SSH probe. No profile execution, metadata content read,
// identity substitution, credential transfer or state write.
import { lstatSync, realpathSync } from 'node:fs';

export const REPORT_PREFIX = 'SSH_CONTEXT_DIAGNOSTIC ';
export const REPORT_KEYS = Object.freeze([
  'linux', 'codespacesContext', 'namePresent', 'nameMatches',
  'localAuthPresent', 'localAuthFormatMatches', 'workspaceMatches',
  'metadataPresent', 'metadataRegular', 'metadataRootOwned', 'metadataWritableByOthers',
  'systemEnvPresent', 'systemEnvRegular', 'systemEnvRootOwned', 'systemEnvWritableByOthers',
  'systemProfilePresent', 'systemProfileRegular', 'systemProfileRootOwned', 'systemProfileWritableByOthers',
  'codespacesProfilePresent', 'codespacesProfileRegular', 'codespacesProfileRootOwned', 'codespacesProfileWritableByOthers',
]);

function pathFlags(path, stat) {
  try {
    const info = stat(path);
    return [true, info.isFile(), info.uid === 0, Boolean(info.mode & 0o022)];
  } catch {
    return [false, false, false, false];
  }
}

export function collectContext(expectedName, {
  env = process.env, platform = process.platform, stat = lstatSync, realpath = realpathSync,
} = {}) {
  if (typeof expectedName !== 'string' || expectedName.length > 128 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(expectedName)) {
    throw Error('SSH_DIAGNOSTIC_EXPECTED_NAME_DENIED');
  }
  // Diagnostic only. Neither a path nor this boolean authorizes the workspace.
  const workspaceMatches = ['/workspaces/TK-Money', '/workspaces/tnik'].some(path => {
    try { return realpath(path) === path; } catch { return false; }
  });
  const values = [
    platform === 'linux',
    env.CODESPACES === 'true',
    Boolean(env.CODESPACE_NAME),
    env.CODESPACE_NAME === expectedName,
    Boolean(env.GITHUB_TOKEN),
    typeof env.GITHUB_TOKEN === 'string' && /^ghu_[A-Za-z0-9]{20,252}$/.test(env.GITHUB_TOKEN),
    workspaceMatches,
    ...pathFlags('/workspaces/.codespaces/shared/environment-variables.json', stat),
    ...pathFlags('/etc/environment', stat),
    ...pathFlags('/etc/bash.bashrc', stat),
    ...pathFlags('/etc/profile.d/codespaces.sh', stat),
  ];
  return Object.fromEntries(REPORT_KEYS.map((key, index) => [key, values[index]]));
}

if (process.argv[1] === '-') {
  try {
    if (process.argv.length !== 3) throw Error('SSH_DIAGNOSTIC_INPUT_DENIED');
    console.log(REPORT_PREFIX + JSON.stringify(collectContext(process.argv[2])));
  } catch {
    console.error('SSH_DIAGNOSTIC_PROBE_FAILED');
    process.exitCode = 1;
  }
}
