import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const template = 'scripts/native/storage-diagnostic-entry.tsx.txt';
const sources = [
  'tests/native/sqlcipher-capability.ts',
  'tests/native/sqlcipher-file-fixture.ts',
  'tests/native/secure-store-fixture.ts',
  'tests/native/account-safety-fixture.ts',
  'tests/native/account-interruption-fixture.ts',
  'tests/native/account-postcommit-fixture.ts',
  'tests/native/account-close-failure-fixture.ts',
  'src/data/sqlite/native-database.ts',
  'src/data/sqlite/cash-journal-migrations.ts',
  'src/data/sqlite/expo-driver.ts',
  'src/data/sqlite/database.ts',
  'src/data/sqlite/schema.ts',
];
const packageNames = ['expo', 'react', 'react-native', 'expo-sqlite', 'expo-file-system'];
const devNames = ['typescript', '@types/react', '@types/node'];
function git(root, args) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}
function lockedVersion(lock, name) {
  const version = lock.packages?.['node_modules/' + name]?.version;
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Unsupported locked version');
  return version;
}
function within(parent, child) {
  const path = relative(parent, child);
  return path === '' || (!path.startsWith('..' + '/') && path !== '..' && !isAbsolute(path));
}

/** Read only the exact committed source; output to a new directory outside the checkout.
 * No install, native build, EAS, signing, Metro, reset, or production configuration copy.
 */
export function prepareStorageDiagnostic(repository, expectedSha, tempRoot = tmpdir()) {
  const root = realpathSync(repository);
  const scratch = realpathSync(tempRoot);
  if (within(root, scratch) || !/^[a-f0-9]{40}$/.test(expectedSha) || git(root, ['rev-parse', 'HEAD']).trim() !== expectedSha ||
      realpathSync(git(root, ['rev-parse', '--show-toplevel']).trim()) !== root) throw new Error('Diagnostic source admission blocked');
  const read = path => git(root, ['show', expectedSha + ':' + path]);
  const lock = JSON.parse(read('package-lock.json'));
  const dependencies = Object.fromEntries(packageNames.map(name => [name, lockedVersion(lock, name)]));
  if (!dependencies.expo.startsWith('58.')) throw new Error('SDK 58 diagnostic required');
  // SDK 58 candidates, only in the generated project. Verify with expo install --check before native build.
  dependencies['expo-secure-store'] = '58.0.4';
  dependencies['expo-application'] = '58.1.2';
  const devDependencies = Object.fromEntries(devNames.map(name => [name, lockedVersion(lock, name)]));
  const id = 'com.tanik.tkstoragediagnostic.s' + expectedSha.slice(0, 12);
  const files = new Map(sources.map(path => [path, read(path)]));
  const json = value => JSON.stringify(value, null, 2) + '\n';
  files.set('index.tsx', read(template));
  files.set('build-source.ts', 'export const SOURCE_SHA = ' + JSON.stringify(expectedSha) + ';\nexport const DIAGNOSTIC_ID = ' + JSON.stringify(id) + ';\n');
  files.set('package.json', json({ name: 'tk-money-storage-diagnostic', version: '0.0.1', private: true, main: 'index.tsx', engines: { node: '^24.3.0' }, scripts: { typecheck: 'tsc --noEmit' }, dependencies, devDependencies }));
  files.set('app.json', json({ expo: { name: 'TK Storage Diagnostic', slug: 'tk-storage-diagnostic', version: '0.0.1', platforms: ['android', 'ios'], updates: { enabled: false }, android: { package: id }, ios: { bundleIdentifier: id }, plugins: [['expo-sqlite', { useSQLCipher: true }], 'expo-secure-store'] } }));
  files.set('tsconfig.json', json({ extends: 'expo/tsconfig.base', compilerOptions: { strict: true, types: ['node', 'react', 'react-native'] } }));
  const output = mkdtempSync(join(scratch, 'tk-money-storage-diagnostic-'));
  for (const [path, contents] of files) {
    const file = join(output, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, contents, { flag: 'wx' });
  }
  return output;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3) throw new Error('Expected full SHA');
    console.log(prepareStorageDiagnostic(fileURLToPath(new URL('../..', import.meta.url)), process.argv[2]));
  } catch {
    console.error('Diagnostic preparation blocked. Use the exact checked-out SHA; preserve any created scratch directory.');
    process.exitCode = 1;
  }
}
