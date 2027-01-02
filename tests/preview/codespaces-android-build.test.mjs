import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { admitMain } from '../../scripts/codespaces/android-main.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');

test('Android Codespace retains the trusted manual startup boundary and keeps native tasks manual', () => {
  const config = JSON.parse(read('.devcontainer/devcontainer.json'));
  const tasks = JSON.parse(read('.vscode/tasks.json'));
  assert.equal(config.postCreateCommand, 'true');
  assert.equal(config.postStartCommand, 'true');
  assert.equal(config.build.context, '..');
  assert.deepEqual(config.features['./features/preview-ssh-guard'], {});
  const dockerfile = read('.devcontainer/Dockerfile');
  for (const token of ['trusted-ssh-shell', 'restricted-preview', 'gcc', 'python3', '/opt/tanik-jdk', '/opt/android-sdk']) {
    assert.ok(dockerfile.includes(token), token);
  }
  for (let port = 8081; port <= 8086; port++) {
    assert.equal(config.portsAttributes[String(port)].visibility, 'private');
    assert.equal(config.portsAttributes[String(port)].onAutoForward, 'ignore');
  }
  for (const task of tasks.tasks.filter(entry => /Android|private Android Metro/.test(entry.label))) {
    assert.equal(task.type, 'process');
    assert.equal(task.isBackground, undefined);
    assert.equal(task.runOptions, undefined);
    assert.equal(task.group, undefined);
  }
});

test('only the exact advertised main and a full approved tree enter Android source selection',()=>{
  const head='a'.repeat(40),tree='b'.repeat(40),ref=head+'\trefs/heads/main\n';
  assert.equal(admitMain(head,tree,ref).source,'main');
  for(const args of [[head,tree,ref+ref],[head,tree,ref.replace('main','other')],
    [head,tree,ref.replace(head,tree)],[head,tree.slice(2),ref],[head.toUpperCase(),tree,ref]])
    assert.throws(()=>admitMain(...args));
  const source=read('scripts/codespaces/android-main.mjs');
  assert.match(source,/prepareWorkspace\(env, undefined, current, identity\)/);
  assert.match(source,/const identity = await publicRepository\(\)/);
  assert.match(source,/identity\.full_name !== process\.argv\[3\]/);
  assert.match(source,/http\.followRedirects=false/);
  assert.match(source,/HEAD\^\{tree\}/);
  assert.match(source,/readFileSync\(join\(root,path\)\)\.equals/);
});

test('manual Android tasks use an image-installed host without granting new privileges', () => {
  const build=read('scripts/codespaces/build-android-manual.sh');
  const metro=read('scripts/codespaces/start-private-android-metro.sh');
  const host=read('scripts/codespaces/android-host.py');
  const dockerfile=read('.devcontainer/Dockerfile');
  const tasks=JSON.parse(read('.vscode/tasks.json')).tasks;
  const entry='/opt/tanik-android/scripts/codespaces/android-host.py';
  const sdk=tasks.find(t=>t.label==='Install Android SDK packages (manual)');
  assert.equal(sdk.command,'/usr/bin/env');
  assert.equal(sdk.args[0],'-i');
  assert.equal(sdk.args.at(-1),'/opt/tanik-android/scripts/codespaces/install-android-sdk.sh');
  assert.equal(sdk.options.cwd,'/opt/tanik-android');
  assert.doesNotMatch(dockerfile,/^COPY scripts\/native\/\s|sign-google-dev-apk|sign-mobile-qa-test-apk/m);
  const native=tasks.filter(t=>t.command===entry);
  assert.deepEqual(native.map(t=>t.args[0]),['build','verify','metro']);
  for(const task of native){
    assert.deepEqual(task.args.slice(1,3),['${input:approvedHead}','${input:approvedTree}']);
    assert.equal(task.type,'process');
    assert.equal(task.runOptions,undefined);
  }
  assert.ok(build.includes(entry) && metro.includes(entry));
  assert.match(dockerfile,/--shell \/usr\/sbin\/nologin tkandroid/);
  assert.match(dockerfile,/chmod 0700 \/home\/node/);
  assert.match(host,/for account in \('node', 'tkpreview'\)/);
  assert.match(host,/not os\.access\(home, os\.R_OK\) and not os\.access\(home, os\.X_OK\)/);
  assert.match(dockerfile,/sha512sum -c/);
  assert.doesNotMatch(dockerfile,/NOPASSWD|sudoers.d\/tkandroid|chmod [46][0-9]{3} .*android/);
  assert.doesNotMatch(host+metro+build,/ANDROID_DEV_KEYSTORE|ANDROID_KEYSTORE|KEY_PASSWORD|--ks-pass|secrets[.]|--tunnel|--lan/);
  assert.match(host,/'-n', '-u', 'tkandroid'/);
  assert.match(host,/--no-new-privs/);
  assert.match(host,/--localhost --offline --port 8086/);
  assert.match(host,/verify-google-dev-apk.py/);
  assert.ok(host.indexOf('digest = verify(')<host.indexOf('directory = directory.rename('));
});

test('Linux manual host refuses workspace execution and isolates dependency homes and handoff files',
  {skip:process.platform!=='linux'},()=>{
  const script=fileURLToPath(new URL('../../scripts/codespaces/android-host.py',import.meta.url));
  const head='a'.repeat(40),tree='b'.repeat(40);
  const direct=spawnSync('python3',['-I',script,'build',head,tree],{encoding:'utf8',timeout:5000});
  assert.equal(direct.status,1);
  assert.match(direct.stderr,/Android task stopped/);
  const fixture=spawnSync('python3',['-I','-B','-c',String.raw`
from pathlib import Path
import os, runpy, tempfile, sys, subprocess
m=runpy.run_path(sys.argv[1])
identity=['test','test','00000000-0000-0000-0000-000000000000']
def denied(fn,*args):
    try: fn(*args)
    except ValueError: return
    raise AssertionError('invalid host input admitted')
m['validate']('a'*40,'b'*40,identity)
denied(m['validate'],'bad','b'*40,identity)
denied(m['validate'],'a'*40,'b'*40,['test','--bad\n','test'])
os.umask(0o077)
with tempfile.TemporaryDirectory() as d:
    root=Path(d).resolve()
    env=m['environment'](root,identity)
    assert not {'GITHUB_TOKEN','EXPO_TOKEN','NPM_TOKEN','NODE_OPTIONS','BASH_ENV','SSH_AUTH_SOCK'} & env.keys()
    assert env['HOME']==str(root/'home') and env['TMPDIR']==str(root/'tmp')
    assert env['GRADLE_USER_HOME']==str(root/'home/.gradle')
    path=root/'file'
    path.write_text('synthetic')
    m['private'](path)
    link=root/'alias'
    link.symlink_to(path)
    denied(m['private'],link)
    os.link(path,root/'linked')
    denied(m['private'],path)
    # A detached child of a completed tool is adopted even on interruption.
    try:
        with m['worker_session']():
            child = int(subprocess.check_output([sys.executable,'-I','-c',
                "import subprocess; print(subprocess.Popen(['/bin/sleep','15'],start_new_session=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).pid)"]))
            assert Path('/proc',str(child)).is_dir()
            raise InterruptedError()
    except InterruptedError: pass
    assert not Path('/proc',str(child)).exists()
`,script],{encoding:'utf8',timeout:5000});
  assert.equal(fixture.status,0,fixture.stderr);
});

test('Google build receives only public Expo identity variables from workflow configuration', () => {
  const workflow = read('.github/workflows/mobile-qa-build.yml');
  const prepare = workflow.split(/^  google_prepare:/m)[1]?.split(/^  google_sign:/m)[0];
  assert.ok(prepare);
  for (const key of ['EXPO_OWNER', 'EXPO_SLUG', 'EAS_PROJECT_ID']) {
    assert.ok(prepare.includes(key + ': '+ '${{ vars.' + key + ' }}'), key);
  }
  assert.doesNotMatch(prepare, /\$\{\{ secrets\./);
});
