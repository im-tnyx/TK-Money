import { mkdirSync, readFileSync, realpathSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

// API compilation only: no Gradle assemble, APK, device, OAuth, SDK licence acceptance or publication.
const root = fileURLToPath(new URL('../../', import.meta.url));
const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--classpath-file') throw new Error('Usage: node scripts/native/check-backup-google-android.mjs --classpath-file <prepared API/compilation classpath>');
const paths = readFileSync(args[1], 'utf8').trim().split(delimiter).map(path => realpathSync(path));
if (!paths.length || paths.some(path => !path.endsWith('.jar'))) throw new Error('Prepared Kotlin/SDK jar classpath required');
mkdirSync(join(root, 'work'), { recursive: true });
const directory = mkdtempSync(join(root, 'work', 'google-sdk-api-'));
const source = 'modules/backup-google/android/src/debug/java/com/tanik/backup/google/';
const sources = ['GoogleSession.kt', 'GoogleHttp.kt'].map(name => join(root, source, name));
const childEnv = Object.fromEntries(['PATH', 'LANG', 'LC_ALL', 'JAVA_HOME', 'TMPDIR'].filter(key => process.env[key] !== undefined).map(key => [key, process.env[key]]));
const result = spawnSync('java', ['-cp', paths.join(delimiter), 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-stdlib', '-no-reflect', '-jvm-target', '17',
  '-classpath', paths.join(delimiter), ...sources, '-d', join(directory, 'classes')], { cwd: root, env: childEnv, encoding: 'utf8', timeout: 180000, maxBuffer: 4 * 1024 * 1024 });
writeFileSync(join(directory, 'compiler.log'), (result.stdout ?? '') + (result.stderr ?? ''));
const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const report = { kind: 'official-Android-SDK-API-compilation', status: result.status === 0 ? 'PASS' : 'FAIL',
  sources: sources.map(path => ({ path: path.slice(root.length), sha256: digest(path) })),
  classpath: paths.map(path => ({ name: path.split('/').at(-1), sha256: digest(path) })),
  expoModuleWrapper: 'NOT_COMPILED', androidGradleBinary: 'NOT_RUN', iOS: 'NOT_RUN', physical: 'NOT_RUN' };
writeFileSync(join(directory, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ status: report.status, report: join(directory, 'report.json'), limitations: 'SDK APIs only; no full Expo/native binary or physical acceptance' }));
if (result.error || result.status !== 0) { console.error('Native SDK API compilation failed; inspect the bounded local compiler.log'); process.exitCode = 1; }
