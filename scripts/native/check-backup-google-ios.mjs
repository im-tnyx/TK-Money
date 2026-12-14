import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

// Foundation host unit regression only; no app build, SDK, OAuth, network or device.
const root = fileURLToPath(new URL('../../', import.meta.url));
if (process.platform !== 'darwin') {
  console.error('NOT_RUN: macOS Foundation and Xcode Command Line Tools are required; no iOS compilation or physical PASS claimed');
  process.exit(2);
}
mkdirSync(join(root, 'work'), { recursive: true });
const directory = mkdtempSync(join(root, 'work', 'google-ios-exchange-'));
const sources = ['modules/backup-google/ios/GoogleExchange.swift', 'tests/native/backup-google-exchange.swift'];
const executable = join(directory, 'exchange-regression');
const env = Object.fromEntries(['PATH', 'LANG', 'LC_ALL', 'HOME', 'TMPDIR', 'DEVELOPER_DIR', 'SDKROOT'].filter(k => process.env[k] !== undefined).map(k => [k, process.env[k]]));
const compile = spawnSync('xcrun', ['swiftc', '-swift-version', '5', '-parse-as-library', ...sources, '-o', executable], { cwd: root, env, encoding: 'utf8', timeout: 120000, maxBuffer: 1024 * 1024 });
writeFileSync(join(directory, 'compile.log'), (compile.stdout ?? '') + (compile.stderr ?? ''));
const run = compile.status === 0 ? spawnSync(executable, [], { cwd: root, env, encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024 }) : null;
writeFileSync(join(directory, 'run.log'), (run?.stdout ?? '') + (run?.stderr ?? ''));
const report = { kind: 'macOS-Foundation-exchange-regression', status: compile.status === 0 && run?.status === 0 ? 'PASS' : 'FAIL',
  sources: sources.map(path => ({ path, sha256: createHash('sha256').update(readFileSync(join(root, path))).digest('hex') })),
  iOSSDKModule: 'NOT_COMPILED', nativeAppBinary: 'NOT_RUN', physical: 'NOT_RUN' };
writeFileSync(join(directory, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ status: report.status, report: join(directory, 'report.json') }));
if (report.status !== 'PASS') process.exitCode = 1;
