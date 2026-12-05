import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const EAS_CLI_VERSION = '27.4.1';
export function requireLockedEasCli(manifest, lock) {
  if (manifest?.dependencies?.['eas-cli'] !== EAS_CLI_VERSION ||
      lock?.lockfileVersion !== 3 ||
      lock?.packages?.['']?.dependencies?.['eas-cli'] !== EAS_CLI_VERSION ||
      lock?.packages?.['node_modules/eas-cli']?.version !== EAS_CLI_VERSION) {
    throw Error('EAS_CLI_LOCK_VERSION_DENIED');
  }
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (!path) continue;
    if (!entry || typeof entry.resolved !== 'string' ||
        !entry.resolved.startsWith('https://registry.npmjs.org/') ||
        !/^sha512-[A-Za-z0-9+/]{86}==$/.test(entry.integrity ?? '') || entry.link) {
      throw Error('EAS_CLI_LOCK_REGISTRY_OR_INTEGRITY_DENIED');
    }
    const url = new URL(entry.resolved);
    if (url.origin !== 'https://registry.npmjs.org' || url.username || url.password || url.search || url.hash) {
      throw Error('EAS_CLI_LOCK_REGISTRY_OR_INTEGRITY_DENIED');
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const dir = process.argv[2];
    requireLockedEasCli(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')),
      JSON.parse(readFileSync(join(dir, 'package-lock.json'), 'utf8')));
    console.log('EAS CLI lock registry, integrity and version verified.');
  } catch { console.error('EAS_CLI_LOCK_DENIED'); process.exitCode = 1; }
}
