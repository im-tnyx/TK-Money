import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { runSettledPreviewCommand } from '../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs';
import {
  installEventDependencies, persistentMetroLaunchCommand, requireEventExpoAccount, switchEventPreviewCheckout,
} from '../../scripts/codespaces/start-codespace-expo.mjs';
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

// A real child of the command is orphaned after changing group/session
// (or neither). It announces actual reparenting, then exits only on fixture
// release or its independent safety deadline. No arbitrary PID signaling.
async function survivingDescendant(t, mode, inheritOutput = false) {
  const cwd = temporary(t), ready = join(cwd, 'ready'), adopted = join(cwd, 'adopted');
  const release = join(cwd, 'release'), done = join(cwd, 'done');
  const program = [
    'import os, sys, time',
    'mode, ready, adopted, release, done, inherit = sys.argv[1:]',
    'parent = os.getpid()',
    'pid = os.fork()',
    'if pid:',
    '    deadline = time.monotonic() + 5',
    '    while not os.path.exists(ready) and time.monotonic() < deadline: time.sleep(0.01)',
    '    os._exit(0)',
    'if mode == "group": os.setpgid(0, 0)',
    'if mode == "session": os.setsid()',
    'if inherit == "no":',
    '    for fd in (0, 1, 2): os.close(fd)',
    'open(ready, "w").close()',
    'deadline = time.monotonic() + 8',
    'while os.getppid() == parent and time.monotonic() < deadline: time.sleep(0.01)',
    'if os.getppid() != parent: open(adopted, "w").close()',
    'while not os.path.exists(release) and time.monotonic() < deadline: time.sleep(0.01)',
    'open(done, "w").close()',
    'os._exit(0)',
  ].join('\n');
  let completed = false;
  const result = runSettledPreviewCommand('/usr/bin/python3',
    ['-I','-c',program,mode,ready,adopted,release,done,inheritOutput ? 'yes' : 'no'],
    { cwd, checkpoint: guarded(), timeout: 6000 }).finally(() => { completed = true; });
  const denied = assert.rejects(result, /^Error: ACTIVE_COMMAND_UNSETTLED$/);
  // Attach the rejection handler immediately even if a fixture assertion fails.
  denied.catch(() => {});
  try {
    await untilFile(adopted);
    assert.equal(existsSync(ready), true);
    await wait(30);
    assert.equal(completed, false, 'direct child exit must not release custody');
    assert.equal(existsSync(done), false);
  } finally {
    writeFileSync(release, 'release');
    await denied;
  }
  assert.equal(completed, true);
  assert.equal(existsSync(done), true);
}

test('a surviving member of the spawned session denies successful settlement',
  { skip: !linux, timeout: 15000 }, t => survivingDescendant(t, 'same'));
test('a surviving process in a different group of the command session denies settlement',
  { skip: !linux, timeout: 15000 }, t => survivingDescendant(t, 'group'));
test('a setsid descendant with closed stdio remains in subreaper custody',
  { skip: !linux, timeout: 15000 }, t => survivingDescendant(t, 'session'));
test('an escaped descendant retaining stdout prevents early settlement',
  { skip: !linux, timeout: 15000 }, t => survivingDescendant(t, 'session', true));

test('deadline TERM does not release an uncooperative direct child before exit',
  { skip: !linux, timeout: 15000 }, async t => {
    const cwd = temporary(t), ready = join(cwd,'ready'), term = join(cwd,'term');
    const release = join(cwd,'release'), done = join(cwd,'done');
    const program = [
      'import os, signal, sys, time',
      'ready, term, release, done = sys.argv[1:]',
      'signal.signal(signal.SIGTERM, lambda *_: open(term, "w").close())',
      'open(ready, "w").close()',
      'deadline = time.monotonic() + 8',
      'while not os.path.exists(release) and time.monotonic() < deadline: time.sleep(0.01)',
      'open(done, "w").close()',
    ].join('\n');
    let completed = false;
    const running = runSettledPreviewCommand('/usr/bin/python3', ['-I','-c',program,ready,term,release,done],
      { cwd, checkpoint: guarded(), timeout: 1000 }).finally(() => { completed = true; });
    const denied = assert.rejects(running, /^Error: ACTIVE_COMMAND_TIMEOUT$/);
    denied.catch(() => {});
    try {
      await untilFile(ready);
      await untilFile(term);
      assert.equal(completed, false);
      assert.equal(existsSync(done), false);
    } finally {
      writeFileSync(release, 'release');
      await denied;
    }
    assert.equal(existsSync(done), true);
  });

test('command custody keeps stdout separate from private proof and preserves explicit env',
  { skip: !linux, timeout: 10000 }, async t => {
    const cwd = temporary(t);
    const output = await runSettledPreviewCommand(process.execPath, ['-e',
      'process.stdout.write(process.env.SYNTHETIC_VALUE);'],
    { cwd, env: { SYNTHETIC_VALUE: 'SETTLED 123 0 0\n' }, checkpoint: guarded() });
    assert.equal(output.toString(), 'SETTLED 123 0 0\n');
    await assert.rejects(runSettledPreviewCommand(join(cwd, 'nonexistent'), [],
      { cwd, checkpoint: guarded() }), /^Error: ACTIVE_COMMAND_SPAWN_FAILED$/);
  });

test('finite supervisor loss never accepts a missing settlement receipt',
  { skip: !linux, timeout: 15000 }, async t => {
    const cwd = temporary(t), ready = join(cwd,'ready'), release = join(cwd,'release'), done = join(cwd,'done');
    // Fault injection from an isolated synthetic command targets only its
    // actual subreaper parent; no real preview or arbitrary PID is used.
    const program = [
      'import os, signal, sys, time',
      'ready, release, done = sys.argv[1:]',
      'parent = os.getppid()',
      'if parent <= 1: raise SystemExit(1)',
      'fd = os.pidfd_open(parent)',
      'with open("/proc/%d/cmdline" % parent, "rb") as f: cmd = f.read()',
      'if os.getppid() != parent or os.getsid(parent) != parent or os.getpgid(parent) != parent or b"libc.prctl(36" not in cmd:',
      '    raise SystemExit(1)',
      'open(ready, "w").close()',
      'signal.pidfd_send_signal(fd, signal.SIGKILL)',
      'os.close(fd)',
      'deadline = time.monotonic() + 8',
      'while not os.path.exists(release) and time.monotonic() < deadline: time.sleep(0.01)',
      'open(done, "w").close()',
    ].join('\n');
    const result = runSettledPreviewCommand('/usr/bin/python3',['-I','-c',program,ready,release,done],
      { cwd, checkpoint: guarded(), capture: false, timeout: 5000 });
    const denied = assert.rejects(result, /^Error: ACTIVE_COMMAND_UNSETTLED$/);
    denied.catch(()=>{});
    try {
      await untilFile(ready);
      await denied;
      assert.equal(existsSync(done), false);
    } finally { writeFileSync(release,'release'); await untilFile(done); }
  });

test('streamed event mode routes dependency install, whoami and Metro through restricted launcher only', async t => {
  const root = temporary(t), marker = join(root, 'dependencies.sha256');
  const stamp = 'd'.repeat(64);
  writeFileSync(marker, 'e'.repeat(64) + '\n', { mode: 0o600 });
  const prev = { GITHUB_TOKEN: process.env.GITHUB_TOKEN, EXPO_TOKEN: process.env.EXPO_TOKEN,
    CODESPACES_TOKEN: process.env.CODESPACES_TOKEN };
  process.env.GITHUB_TOKEN = 'ghu_synthetic_strip';
  process.env.EXPO_TOKEN = 'expo_synthetic_strip';
  process.env.CODESPACES_TOKEN = 'cs_synthetic_strip';
  try {
    let seenInstall;
    await installEventDependencies(marker, stamp, root, guarded(), async (file, args, options) => {
      seenInstall = { file, args, env: options.env };
    }, true);
    assert.equal(seenInstall.file, '/usr/local/libexec/tk-money-preview/restricted-preview');
    assert.equal(seenInstall.args[0], 'install');
    assert.equal(seenInstall.env.GITHUB_TOKEN, undefined);
    assert.equal(seenInstall.env.EXPO_TOKEN, undefined);
    assert.equal(seenInstall.env.CODESPACES_TOKEN, undefined);

    let seenWhoami;
    await requireEventExpoAccount(guarded(), async (file, args, options) => {
      seenWhoami = { file, args, env: options.env };
      return Buffer.from(process.env.EXPO_OWNER + '\n');
    }, true);
    assert.equal(seenWhoami.file, '/usr/local/libexec/tk-money-preview/restricted-preview');
    assert.equal(seenWhoami.args[0], 'whoami');
    assert.equal(seenWhoami.env.GITHUB_TOKEN, undefined);
    assert.equal(seenWhoami.env.EXPO_TOKEN, undefined);

    await assert.rejects(requireEventExpoAccount(guarded(), async () => Buffer.from('wrong-owner\n'), true),
      /EXPO_WORKER_AUTH_UNAVAILABLE/);
    await assert.rejects(installEventDependencies(marker, stamp, root, guarded(), async () => {
      throw Error('ACTIVE_COMMAND_EXIT_FAILED');
    }, true), /ACTIVE_COMMAND_EXIT_FAILED/);
    assert.equal(readFileSync(marker, 'utf8').trim(), 'INCOMPLETE');

    const cmd = persistentMetroLaunchCommand(8083, true, {
      owner: 'tnyx-23', slug: 'tanik', projectId: '2c9820da-ab05-4bd0-9cf5-f6c646667cc5',
    });
    assert.deepEqual(cmd, ['/usr/local/libexec/tk-money-preview/restricted-preview',
      'metro', 'tnyx-23', 'tanik', '2c9820da-ab05-4bd0-9cf5-f6c646667cc5', '8083']);
    assert.throws(() => persistentMetroLaunchCommand(8086, true), /OPERATION_DENIED/);
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
});
