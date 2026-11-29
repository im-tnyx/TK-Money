import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const configure = require('../../app.config.js');
const { getRuntimeVersionAsync } = require('@expo/config-plugins/build/utils/Updates');

test('Expo Go publication uses an SDK runtime while normal EAS config retains fingerprints', async () => {
  const previous = process.env.TANIK_EXPO_GO_PREVIEW;
  try {
    delete process.env.TANIK_EXPO_GO_PREVIEW;
    assert.deepEqual(configure({ config: {} }).runtimeVersion, { policy: 'fingerprint' });
    process.env.TANIK_EXPO_GO_PREVIEW = '1';
    const config = configure({ config: { sdkVersion: '58.0.0' } });
    assert.deepEqual(config.runtimeVersion, { policy: 'sdkVersion' });
    assert.equal(await getRuntimeVersionAsync('.', config, 'ios'), 'exposdk:58.0.0');
    assert.equal(config.extra.eas.projectId, '2c9820da-ab05-4bd0-9cf5-f6c646667cc5');
  } finally {
    if (previous === undefined) delete process.env.TANIK_EXPO_GO_PREVIEW;
    else process.env.TANIK_EXPO_GO_PREVIEW = previous;
  }
});

test('Expo Go publication dry check resolves the real config without publishing', () => {
  const output = execFileSync(process.execPath, ['scripts/expo-go/publish-preview.mjs', '--check'], {
    cwd: new URL('../..', import.meta.url), encoding: 'utf8',
    env: { ...process.env, EXPO_OFFLINE: '1', CI: '' },
  });
  assert.match(output, /@tnyx-23\/tanik, SDK 58\.0\.0, branch expo-go-preview/);
  assert.match(output, /Expo Go all preview/);
});

test('Expo Go dry checks support individual platforms and reject unsupported targets before publishing', () => {
  const options = { cwd: new URL('../..', import.meta.url), encoding: 'utf8',
    env: { ...process.env, EXPO_OFFLINE: '1' }, stdio: ['ignore', 'pipe', 'pipe'] };
  for (const platform of ['android', 'ios']) {
    const output = execFileSync(process.execPath,
      ['scripts/expo-go/publish-preview.mjs', '--check', '--platform', platform], options);
    assert.match(output, new RegExp(`Expo Go ${platform} preview`));
  }
  assert.throws(() => execFileSync(process.execPath,
    ['scripts/expo-go/publish-preview.mjs', '--check', '--platform', 'web'], options),
  error => error.status === 1 && /Platform must be/.test(error.stderr));
});
