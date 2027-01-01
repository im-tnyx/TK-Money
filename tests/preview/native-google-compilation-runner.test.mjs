import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, chmodSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Runner orchestration only: controlled failing compiler fixtures, no Swift/SDK
// compilation, app binary, network, OAuth, or physical acceptance claimed.
test('native compilation runners create scratch in fresh checkouts and record compiler failures', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const parent = mkdtempSync(join(tmpdir(), 'tk-google-runner-'));
  try {
    for (const platform of ['ios', 'android']) {
      const fixture = join(parent, platform), bin = join(fixture, 'bin');
      mkdirSync(bin, { recursive: true });
      const relative = `scripts/native/check-backup-google-${platform}.mjs`;
      const script = join(fixture, relative);
      mkdirSync(dirname(script), { recursive: true }); copyFileSync(join(root, relative), script);
      const sources = platform === 'ios'
        ? ['modules/backup-google/ios/GoogleExchange.swift', 'tests/native/backup-google-exchange.swift']
        : ['modules/backup-google/android/src/debug/java/com/tanik/backup/google/GoogleSession.kt', 'modules/backup-google/android/src/debug/java/com/tanik/backup/google/GoogleHttp.kt'];
      for (const source of sources) {
        const target = join(fixture, source); mkdirSync(dirname(target), { recursive: true }); copyFileSync(join(root, source), target);
      }
      const compiler = join(bin, platform === 'ios' ? 'xcrun' : 'java');
      writeFileSync(compiler, '#!/bin/sh\necho controlled-compiler-failure >&2\nexit 42\n'); chmodSync(compiler, 0o755);
      const classpath = join(fixture, 'prepared-classpath.txt'), jar = join(fixture, 'fixture.jar');
      writeFileSync(jar, 'not-an-SDK; compiler intentionally fails'); writeFileSync(classpath, jar);
      assert.equal(existsSync(join(fixture, 'work')), false);
      const args = platform === 'ios'
        ? ['--input-type=module', '-e', 'Object.defineProperty(process, "platform", { value: "darwin" }); await import(process.argv[1]);', pathToFileURL(script).href]
        : [script, '--classpath-file', classpath];
      // Simulate only host selection for the real iOS entry point; compiler is
      // an explicit failing fixture. Never inherit caller credentials.
      const result = spawnSync(process.execPath, args, { cwd: fixture, env: { PATH: bin, LANG: 'C.UTF-8', TMPDIR: parent }, encoding: 'utf8', timeout: 15000 });
      assert.equal(result.error, undefined); assert.equal(result.status, 1, result.stderr);
      assert.doesNotMatch(result.stderr, /ENOENT/);
      const directories = readdirSync(join(fixture, 'work'));
      assert.equal(directories.length, 1);
      const output = join(fixture, 'work', directories[0]);
      const report = JSON.parse(readFileSync(join(output, 'report.json'), 'utf8'));
      assert.equal(report.status, 'FAIL'); assert.deepEqual(report.sources.map(s => s.path), sources);
      assert.match(readFileSync(join(output, platform === 'ios' ? 'compile.log' : 'compiler.log'), 'utf8'), /controlled-compiler-failure/);
      assert.equal(report.physical, 'NOT_RUN');
      assert.equal(existsSync(join(output, 'exchange-regression')), false);
    }
  } finally { rmSync(parent, { recursive: true, force: true }); }
});
