import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { runSettledPreviewCommand } from '../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs';
import { installEventDependencies, switchEventPreviewCheckout } from '../../scripts/codespaces/start-codespace-expo.mjs';
import { checkLiveSourceTree, checkLiveSourceTreeAsync } from '../../.github/scripts/codespaces/verify-preview-source-tree.mjs';
import { readGitSourceEvidence, readEventGitSourceEvidence } from '../../.github/scripts/codespaces/verify-codespace-served-source.mjs';

const linux = process.platform === 'linux';
const guarded = signal => async () => {
  if (signal?.aborted) throw Error('ACTIVE_REFRESH_ABORTED');
};
function temporary(t) {
  const root = mkdtempSync(join(tmpdir(), 'tk-settled-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
async function untilFile(file) {
  const deadline = Date.now() + 5000;
  while (!existsSync(file)) {
    if (Date.now() >= deadline) throw Error('FIXTURE_FILE_TIMEOUT');
    await wait(10);
  }
}

test('real subprocess does not block Stop delivery and abort settles before rejection',
  { skip: !linux, timeout: 15000 }, async t => {
    const root = temporary(t), ready = join(root, 'ready'), release = join(root, 'release'), settled = join(root, 'settled');
    const stop = new AbortController();
    const childCode = "const fs=require('node:fs');fs.writeFileSync(process.argv[1],'ready');" +
      "const timer=setInterval(()=>{if(fs.existsSync(process.argv[2])){clearInterval(timer);fs.writeFileSync(process.argv[3],'settled')}},10)";
    let completed = false;
    const pending = runSettledPreviewCommand(process.execPath, ['-e', childCode, ready, release, settled], {
      cwd: root, checkpoint: guarded(stop.signal), timeout: 10000,
    }).finally(() => { completed = true; });
    const rejected = assert.rejects(pending, /ACTIVE_REFRESH_ABORTED/);
    try {
      await untilFile(ready);
      stop.abort();
      await wait(30);
      assert.equal(completed, false);
      assert.equal(existsSync(settled), false);
    } finally { writeFileSync(release, 'release'); await rejected; }
    assert.equal(completed, true);
    assert.equal(existsSync(settled), true);
  });

test('real command exit, output overflow and deadline are redacted failure dispositions',
  { skip: !linux, timeout: 10000 }, async t => {
    const cwd = temporary(t), checkpoint = guarded();
    const run = (code, options = {}) => runSettledPreviewCommand(process.execPath, ['-e', code], {
      cwd, checkpoint, timeout: 3000, ...options,
    });
    assert.equal((await run("process.stdout.write('ok')")).toString(), 'ok');
    await assert.rejects(run("process.stderr.write('fixture-private');process.exit(7)"), /^Error: ACTIVE_COMMAND_EXIT_FAILED$/);
    await assert.rejects(run("process.stdout.write('x'.repeat(10000))", { maxBuffer: 64 }), /^Error: ACTIVE_COMMAND_OUTPUT_LIMIT$/);
    await assert.rejects(run("setInterval(()=>{},1000)", { timeout: 250 }), /^Error: ACTIVE_COMMAND_TIMEOUT$/);
  });

test('dependency install never publishes success after abort and retains incomplete stamp',
  { skip: !linux }, async t => {
    const root = temporary(t), marker = join(root, 'dependencies.sha256');
    const stamp = 'a'.repeat(64), controller = new AbortController();
    writeFileSync(marker, 'b'.repeat(64) + '\n', { mode: 0o600 });
    await assert.rejects(installEventDependencies(marker, stamp, root, guarded(controller.signal), async (file, args, options) => {
      assert.equal(file, 'npm');
      assert.deepEqual(args, ['ci','--no-audit','--no-fund']);
      assert.equal(readFileSync(marker, 'utf8').trim(), 'INCOMPLETE');
      assert.equal(options.capture, false);
      controller.abort();
    }), /ACTIVE_REFRESH_ABORTED/);
    assert.equal(readFileSync(marker, 'utf8').trim(), 'INCOMPLETE');
    await installEventDependencies(marker, stamp, root, guarded(), async () => {});
    assert.equal(readFileSync(marker, 'utf8').trim(), stamp);
  });

test('real Git event checkout and source evidence preserve exact immutable validation',
  { skip: !linux, timeout: 20000 }, async t => {
    const root = temporary(t);
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore','pipe','ignore'] }).trim();
    git('init','--template=','-b','main');
    git('config','user.email','fixture@example.invalid');
    git('config','user.name','Fixture');
    // Use a tracked source file that fits the source probe's src policy.
    const { mkdirSync } = await import('node:fs');
    mkdirSync(join(root,'src'));
    writeFileSync(join(root,'src/index.ts'),'export const value = 1;\n');
    git('add','.'); git('commit','-m','base');
    const base = git('rev-parse','HEAD');
    writeFileSync(join(root,'src/index.ts'),'export const value = 2;\n');
    git('add','.'); git('commit','-m','change');
    const head = git('rev-parse','HEAD');
    const checkpoint = guarded();
    const runner = async (cwd,args,options) => (await runSettledPreviewCommand('git',args,{cwd,...options,checkpoint})).toString('utf8');
    checkLiveSourceTree(root,base,head,base,base);
    await checkLiveSourceTreeAsync(root,base,head,base,base,runner);
    await switchEventPreviewCheckout(root,base,true,checkpoint);
    assert.equal(git('rev-parse','HEAD'),base);
    assert.equal(git('branch','--show-current'),'');
    await switchEventPreviewCheckout(root,head,true,checkpoint);
    assert.deepEqual(await readEventGitSourceEvidence(root,head,base,checkpoint),readGitSourceEvidence(root,head,base));
    writeFileSync(join(root,'protected.json'),'{}');
    git('add','.'); git('commit','-m','protected change');
    const bad = git('rev-parse','HEAD');
    assert.throws(()=>checkLiveSourceTree(root,head,bad,head,head),/ACTIVE_SOURCE_SCOPE_DENIED/);
    await assert.rejects(checkLiveSourceTreeAsync(root,head,bad,head,head,runner),/ACTIVE_SOURCE_SCOPE_DENIED/);
  });

test('actual isolated npm ci stays incomplete when Stop arrives during a lifecycle child',
  { skip: !linux, timeout: 20000 }, async t => {
    const root = temporary(t), marker = join(root, 'dependencies.sha256');
    const stamp = 'c'.repeat(64), controller = new AbortController();
    const ready = join(root, 'ready'), release = join(root, 'release');
    const manifest = { name: 'tk-settlement-fixture', version: '1.0.0', private: true,
      scripts: { preinstall: 'node fixture.cjs' } };
    writeFileSync(join(root, 'package.json'), JSON.stringify(manifest));
    writeFileSync(join(root, 'package-lock.json'), JSON.stringify({
      name: manifest.name, version: manifest.version, lockfileVersion: 3,
      requires: true, packages: { '': { name: manifest.name, version: manifest.version,
        hasInstallScript: true } },
    }));
    // No dependency, external registry, real credentials or repo install.
    writeFileSync(join(root, '.npmrc'), 'offline=true\nregistry=https://example.invalid/\n');
    writeFileSync(join(root, 'fixture.cjs'), "const fs=require('node:fs');fs.writeFileSync('ready','ready');" +
      "const until=Date.now()+8000;const timer=setInterval(()=>{if(fs.existsSync('release'))clearInterval(timer);" +
      "else if(Date.now()>until){clearInterval(timer);process.exitCode=1}},10)");
    let settled = false;
    const pending = installEventDependencies(marker, stamp, root, guarded(controller.signal))
      .finally(() => { settled = true; });
    const rejected = assert.rejects(pending, /ACTIVE_REFRESH_ABORTED/);
    try {
      await untilFile(ready);
      assert.equal(readFileSync(marker, 'utf8').trim(), 'INCOMPLETE');
      controller.abort();
      await wait(30);
      assert.equal(settled, false);
    } finally {
      controller.abort();
      writeFileSync(release, 'release');
      await rejected;
    }
    assert.equal(settled, true);
    assert.equal(readFileSync(marker, 'utf8').trim(), 'INCOMPLETE');
  });

test('a surviving member of the spawned session denies successful settlement',
  { skip: !linux, timeout: 15000 }, async t => {
    const root = temporary(t), release = join(root, 'release'), done = join(root, 'done');
    // Child remains in the original session, closes inherited stdio, and
    // exits by itself on fixture release or its own bounded deadline.
    const descendant = "const fs=require('node:fs');const until=Date.now()+8000;" +
      "const timer=setInterval(()=>{if(fs.existsSync(process.argv[1])||Date.now()>until){" +
      "clearInterval(timer);fs.writeFileSync(process.argv[2],'done')}},10)";
    const parent = "const {spawn}=require('node:child_process');" +
      "const child=spawn(process.execPath,['-e',process.argv[1],process.argv[2],process.argv[3]],{stdio:'ignore'});" +
      "child.unref();";
    try {
      await assert.rejects(runSettledPreviewCommand(process.execPath, ['-e', parent, descendant, release, done],
        { cwd: root, checkpoint: guarded(), timeout: 3000 }), /^Error: ACTIVE_COMMAND_UNSETTLED$/);
    } finally {
      writeFileSync(release, 'release');
      await untilFile(done);
    }
  });


test('a surviving process in a different group of the command session denies settlement',
  { skip: !linux, timeout: 15000 }, async t => {
    const root = temporary(t), ready = join(root, 'ready'), release = join(root, 'release'), done = join(root, 'done');
    // A disposable Python child changes only its process group, not session.
    // It exits by itself; the adapter must observe it without signaling it.
    const descendant = [
      'import os, sys, time',
      'os.setpgid(0, 0)',
      'open(sys.argv[1], "w").close()',
      'deadline = time.monotonic() + 8',
      'while not os.path.exists(sys.argv[2]) and time.monotonic() < deadline: time.sleep(0.01)',
      'open(sys.argv[3], "w").close()',
    ].join('\n');
    const parent = "const fs=require('node:fs');const {spawn}=require('node:child_process');" +
      "const child=spawn('/usr/bin/python3',['-I','-c',process.argv[1],process.argv[2],process.argv[3],process.argv[4]],{stdio:'ignore'});" +
      "child.unref();const timer=setInterval(()=>{if(fs.existsSync(process.argv[2]))clearInterval(timer)},10);";
    try {
      await assert.rejects(runSettledPreviewCommand(process.execPath, ['-e', parent, descendant, ready, release, done],
        { cwd: root, checkpoint: guarded(), timeout: 5000 }), /^Error: ACTIVE_COMMAND_UNSETTLED$/);
      assert.equal(existsSync(ready), true);
      assert.equal(existsSync(done), false);
    } finally {
      writeFileSync(release, 'release');
      if (existsSync(ready)) await untilFile(done);
    }
  });
