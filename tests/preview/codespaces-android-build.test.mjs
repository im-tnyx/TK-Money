import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');

test('Android Codespace retains automatic Expo Go startup and keeps native tasks manual', () => {
  const config = JSON.parse(read('.devcontainer/devcontainer.json'));
  const tasks = JSON.parse(read('.vscode/tasks.json'));
  assert.equal(config.postCreateCommand, 'npm ci --no-audit --no-fund');
  assert.equal(config.postStartCommand, 'node scripts/codespaces/start-codespace-expo.mjs --start');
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

test('Codespaces build cannot load a persistent signing key and reuses shared verifier', () => {
  const build = read('scripts/codespaces/build-android-manual.sh');
  const metro = read('scripts/codespaces/start-private-android-metro.sh');
  assert.match(build, /build-google-dev-apk[.]sh/);
  assert.match(build, /verify-google-dev-apk[.]py/);
  assert.match(build, /free_bytes >= 10000000000/);
  assert.doesNotMatch(build + metro, /ANDROID_DEV_KEYSTORE|ANDROID_KEYSTORE|KEY_PASSWORD|--ks-pass|secrets[.]/);
  assert.match(metro, /TANIK_DBR07C_PRIVATE=1/);
  assert.match(metro, /--port 8086/);
});
