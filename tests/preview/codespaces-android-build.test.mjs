import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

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

test('Codespaces selected-source APK build is fail-closed until an isolated host exists', () => {
  const build = read('scripts/codespaces/build-android-manual.sh');
  const metro = read('scripts/codespaces/start-private-android-metro.sh');
  const tasks = JSON.parse(read('.vscode/tasks.json'));
  assert.equal(tasks.tasks.some(task => /Build Google Backup Android candidate|Verify Google Backup Android candidate/.test(task.label)), false);
  assert.equal(tasks.tasks.some(task => /private Android Metro/.test(task.label)), false);
  assert.match(build, /isolated build host required/);
  for (const action of ['build', 'verify']) {
    assert.notEqual(spawnSync('bash', [new URL('../../scripts/codespaces/build-android-manual.sh', import.meta.url).pathname, action]).status, 0);
  }
  assert.doesNotMatch(build + metro, /ANDROID_DEV_KEYSTORE|ANDROID_KEYSTORE|KEY_PASSWORD|--ks-pass|secrets[.]/);
  assert.match(metro, /isolated launcher required/);
  assert.notEqual(spawnSync('bash', [new URL('../../scripts/codespaces/start-private-android-metro.sh', import.meta.url).pathname]).status, 0);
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
