import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NRL_MODE, SQLITE_PIN, CORE_PIN, patchInputDigest } from './apply-native-response-loss-patch.mjs';

const fixture = 'tests/native/account-native-response-loss-fixture.ts';
const template = 'scripts/native/native-response-loss-entry.tsx.txt';
const helper = 'scripts/native/native-response-loss-android.kt.txt';
const runner = 'scripts/native/apply-native-response-loss-patch.mjs';
function git(root, args) {
  return execFileSync('git', ['-C', root, ...args], { maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}
function requireState(value) { if (!value) throw new Error('NRL source admission blocked'); }
function within(parent, child) {
  const p = relative(parent, child);
  return p === '' || (!p.startsWith('../') && p !== '..' && !isAbsolute(p));
}
function lockedVersion(lock, name) {
  const version = lock.packages?.['node_modules/' + name]?.version;
  requireState(typeof version === 'string' && /^\d+\.\d+\.\d+$/u.test(version));
  return version;
}
/** Separate opt-in Android-only scratch generator. The stock generator is not
 * changed or called. Read committed inputs only; never install/build/patch here. */
export function prepareNativeResponseLossDiagnostic(repository, expectedSha, tempRoot = tmpdir()) {
  const root = realpathSync(repository), scratch = realpathSync(tempRoot);
  requireState(!within(root, scratch) && /^[a-f0-9]{40}$/u.test(expectedSha) &&
    git(root, ['rev-parse','HEAD']).toString('utf8').trim() === expectedSha &&
    realpathSync(git(root, ['rev-parse','--show-toplevel']).toString('utf8').trim()) === root);
  const read = path => git(root, ['show', expectedSha + ':' + path]);
  requireState(read('scripts/native/prepare-native-response-loss-diagnostic.mjs').equals(readFileSync(fileURLToPath(import.meta.url))) &&
    read(runner).equals(readFileSync(fileURLToPath(new URL('./apply-native-response-loss-patch.mjs',import.meta.url)))));
  const lock = JSON.parse(read('package-lock.json').toString('utf8'));
  const dependencies = Object.fromEntries(['expo','react','react-native','expo-sqlite','expo-application'].map(name => [name,lockedVersion(lock,name)]));
  requireState(dependencies.expo.startsWith('58.') && dependencies['expo-sqlite'] === SQLITE_PIN.version &&
    lock.packages['node_modules/expo-sqlite'].integrity === SQLITE_PIN.integrity &&
    lock.packages['node_modules/expo-modules-core']?.version === CORE_PIN.version &&
    lock.packages['node_modules/expo-modules-core']?.integrity === CORE_PIN.integrity);
  const devDependencies = Object.fromEntries(['typescript','@types/node','@types/react'].map(name => [name,lockedVersion(lock,name)]));
  const appId = 'com.tanik.tkstoragediagnostic.r' + expectedSha.slice(0,12);
  const fixtureSource = read(fixture), entrySource = read(template), helperSource = read(helper), patchRunner = read(runner);
  // The imported generator/verifier constants must agree with the committed runner.
  requireState(patchRunner.toString('utf8').includes(SQLITE_PIN.integrity) &&
    patchRunner.toString('utf8').includes(SQLITE_PIN.nativeDatabaseBlob) &&
    patchRunner.toString('utf8').includes(SQLITE_PIN.sqliteModuleBlob));
  const patchDigest = patchInputDigest(helperSource, patchRunner);
  const json = value => JSON.stringify(value,null,2) + '\n';
  const manifest = { schema: 1, mode: NRL_MODE, source: expectedSha, appId, patchDigest };
  const files = new Map([
    [fixture, fixtureSource],
    ['index.tsx', entrySource],
    ['native-response-loss-android.kt.txt', helperSource],
    ['apply-native-response-loss-patch.mjs', patchRunner],
    ['native-response-loss-manifest.json', json(manifest)],
    ['build-source.ts', 'export const SOURCE_SHA = ' + JSON.stringify(expectedSha) + ';\nexport const DIAGNOSTIC_ID = ' + JSON.stringify(appId) + ';\nexport const PATCH_DIGEST = ' + JSON.stringify(patchDigest) + ';\n'],
    ['package.json', json({ name: 'tk-money-native-response-loss-diagnostic', version:'0.0.1', private:true, main:'index.tsx', engines:{node:'^24.3.0'}, scripts:{typecheck:'tsc --noEmit'}, dependencies, devDependencies })],
    ['app.json', json({expo:{name:'TK Native Response Loss Diagnostic',slug:'tk-native-response-loss-diagnostic',version:'0.0.1',platforms:['android'],updates:{enabled:false},android:{package:appId},plugins:[['expo-sqlite',{useSQLCipher:true}]]}})],
    ['tsconfig.json', json({extends:'expo/tsconfig.base',compilerOptions:{strict:true,types:['node','react','react-native']}})],
  ]);
  const output = mkdtempSync(join(scratch,'tk-money-native-response-loss-'));
  for (const [path,contents] of files) {
    const file = join(output,path);
    mkdirSync(dirname(file),{recursive:true});
    writeFileSync(file,contents,{flag:'wx'});
  }
  return output;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { requireState(process.argv.length === 3); console.log(prepareNativeResponseLossDiagnostic(fileURLToPath(new URL('../..',import.meta.url)),process.argv[2])); }
  catch { console.error('NRL preparation blocked; preserve any generated scratch.'); process.exitCode = 1; }
}
