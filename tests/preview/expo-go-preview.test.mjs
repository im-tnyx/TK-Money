import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { formatMainCardSummary, publishPreview, selectCardBranch, verifyCardLaunch } from '../../scripts/expo-go/publish-preview.mjs';

const require = createRequire(import.meta.url);
const configure = require('../../app.config.js');
const { getRuntimeVersionAsync } = require('@expo/config-plugins/build/utils/Updates');
const head = 'a'.repeat(40);
const fresh = 'expo-go-preview-11111111-1111-1111-1111-111111111111';
const productionIdentity = { EXPO_OWNER: 'tnyx-23', EXPO_SLUG: 'tanik',
  EAS_PROJECT_ID: '2c9820da-ab05-4bd0-9cf5-f6c646667cc5' };
async function withProductionIdentity(run) {
  const before = Object.fromEntries(Object.keys(productionIdentity).map(key => [key, process.env[key]]));
  try {
    Object.assign(process.env, productionIdentity);
    return await run();
  } finally {
    for (const key of Object.keys(productionIdentity)) {
      if (before[key] === undefined) delete process.env[key];
      else process.env[key] = before[key];
    }
  }
}
const productionTest = (name, run) => test(name, { concurrency: false },
  () => withProductionIdentity(run));
const update = platform => ({ platform, id: platform === 'ios'
  ? '22222222-2222-2222-2222-222222222222' : '33333333-3333-3333-3333-333333333333',
  group: '44444444-4444-4444-4444-444444444444', runtime: { version: 'exposdk:58.0.0' },
  gitCommitHash: head, isGitWorkingTreeDirty: false });
const brokenCard = () => [{ name: 'tk-preview', updates: [] },
  { name: 'expo-go-preview', updates: [update('ios')] }];
const configFixture = () => ({
  owner: 'tnyx-23', slug: 'tanik', sdkVersion: '58.0.0',
  extra: { eas: { projectId: '2c9820da-ab05-4bd0-9cf5-f6c646667cc5' }, syntheticV10Preview: 'tk-money-synthetic-v10-expo-go-v1' },
  updates: { url: 'https://u.expo.dev/2c9820da-ab05-4bd0-9cf5-f6c646667cc5' },
  runtimeVersion: { policy: 'sdkVersion' },
});

test('bright iPhone card with empty native first branch requires a fresh SDK branch for both platforms', () => {
  assert.equal(selectCardBranch(brokenCard(), 'all', () => fresh), fresh);
  for (const platform of ['ios', 'android']) {
    assert.throws(() => selectCardBranch(brokenCard(), platform), /--platform all/);
  }
  assert.throws(() => verifyCardLaunch(brokenCard(), 'expo-go-preview', 'ios', '58.0.0'), /does not select/);
  assert.equal(selectCardBranch([{ name: fresh, updates: [] }], 'ios'), fresh);
  assert.throws(() => selectCardBranch(brokenCard(), 'all', () => 'tk-preview'), /fresh/);
  assert.throws(() => selectCardBranch({}, 'all'), /inventory/);
});

test('card post-check requires the first branch and the latest selected SDK-runtime updates', () => {
  const branches = [{ name: fresh, updates: [update('android'), update('ios')] }];
  assert.equal(verifyCardLaunch(branches, fresh, 'all', '58.0.0').length, 2);
  branches[0].updates.unshift({ ...update('ios'), runtime: { version: 'native-fingerprint' } });
  assert.throws(() => verifyCardLaunch(branches, fresh, 'ios', '58.0.0'), /compatible ios/);
  assert.throws(() => verifyCardLaunch([{ name: fresh, updates: [update('ios')] }], fresh, 'all', '58.0.0'), /compatible android/);
});

productionTest('publisher repairs exact observed order once, keeps SDK mode subprocess-local and verifies both platforms', () => {
  const calls = [];
  let lists = 0;
  const previous = process.env.TANIK_EXPO_GO_PREVIEW;
  const report = publishPreview({ platform: 'all' }, {
    cliExists: () => true, freshBranch: () => fresh, verifySource: () => head,
    execute: (bin, args, options) => {
      calls.push([bin, args, options]);
      if (bin === process.execPath) return JSON.stringify(configFixture());
      return JSON.stringify(++lists === 1 ? brokenCard() :
        [{ name: fresh, updates: [update('android'), update('ios')] }, ...brokenCard()]);
    },
    spawn: (bin, args, options) => { calls.push([bin, args, options]); return { status: 0 }; },
  });
  assert.equal(report.branch, fresh);
  assert.equal(report.updates.length, 2);
  const writes = calls.filter(([, args]) => args[0] === 'update');
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0][1].slice(0, 5), ['update', '--branch', fresh, '--platform', 'all']);
  assert.ok(calls.every(([, , options]) => options.env.TANIK_EXPO_GO_PREVIEW === '1'));
  assert.ok(!calls.some(([, args]) => /^(?:build|channel:|branch:delete|branch:rename)/.test(args[0])));
  assert.equal(process.env.TANIK_EXPO_GO_PREVIEW, previous);
});

productionTest('malformed inventory, failed publication and post-check races stop without an automatic retry', () => {
  for (const failure of ['inventory', 'publish', 'postcheck']) {
    let writes = 0;
    assert.throws(() => publishPreview({ platform: 'all' }, {
      cliExists: () => true, freshBranch: () => fresh, verifySource: () => head,
      execute: (bin) => {
        if (bin === process.execPath) return JSON.stringify(configFixture());
        if (failure === 'inventory') return 'not-json';
        return JSON.stringify(brokenCard());
      },
      spawn: () => { writes++; return { status: failure === 'publish' ? 1 : 0 }; },
    }), failure === 'inventory' ? /Unable to read/ : failure === 'publish' ? /failed or was partial/ : /may have succeeded/);
    assert.equal(writes, failure === 'inventory' ? 0 : 1);
  }
});

productionTest('a card already aligned to clean main skips duplicate publication and returns safe evidence', () => {
  let sourceChecks = 0;
  const report = publishPreview({ platform: 'all', expectedHead: head }, {
    verifySource: expected => { assert.equal(expected, head); sourceChecks++; return head; },
    cliExists: () => true,
    execute: bin => JSON.stringify(bin === process.execPath ? configFixture() :
      [{ name: fresh, updates: [update('android'), update('ios')] }]),
    spawn: () => { throw Error('Must not republish the same clean main'); },
  });
  assert.equal(report.unchanged, true);
  assert.equal(sourceChecks, 2);
  const summary = formatMainCardSummary(report);
  assert.ok(summary.includes(head) && summary.includes(fresh));
  assert.match(summary, /no duplicate publication/);
  assert.throws(() => formatMainCardSummary({ ...report, head: 'untrusted' }), /Invalid/);
  const branches = [{ name: fresh, updates: [update('android'), { ...update('ios'), gitCommitHash: 'b'.repeat(40) }] }];
  assert.throws(() => verifyCardLaunch(branches, fresh, 'all', '58.0.0', head), /compatible ios/);
  branches[0].updates[1] = { ...update('ios'), isGitWorkingTreeDirty: true };
  assert.throws(() => verifyCardLaunch(branches, fresh, 'ios', '58.0.0', head), /compatible ios/);
});

productionTest('main moving before or during publication stops stale success without retrying', () => {
  for (const failureAt of [1, 2, 3]) {
    let checks = 0, writes = 0, lists = 0;
    assert.throws(() => publishPreview({ platform: 'all' }, {
      cliExists: () => true, freshBranch: () => fresh,
      verifySource: () => { if (++checks === failureAt) throw Object.assign(Error('main moved'), { code: 'STALE_MAIN' }); return head; },
      execute: bin => JSON.stringify(bin === process.execPath ? configFixture() :
        ++lists === 1 ? brokenCard() : [{ name: fresh, updates: [update('android'), update('ios')] }]),
      spawn: () => { writes++; return { status: 0 }; },
    }), failureAt === 3 ? /may have succeeded/ : /main moved/);
    assert.equal(writes, failureAt === 3 ? 1 : 0);
  }
});

productionTest('Expo Go publication uses an SDK runtime while normal EAS config retains fingerprints', async () => {
  const previous = process.env.TANIK_EXPO_GO_PREVIEW;
  try {
    delete process.env.TANIK_EXPO_GO_PREVIEW;
    const normal = configure({ config: { extra: { syntheticV10Preview: 'untrusted' } } });
    assert.deepEqual(normal.runtimeVersion, { policy: 'fingerprint' });
    assert.equal(normal.extra.syntheticV10Preview, undefined);
    process.env.TANIK_EXPO_GO_PREVIEW = '1';
    const config = configure({ config: { sdkVersion: '58.0.0' } });
    assert.deepEqual(config.runtimeVersion, { policy: 'sdkVersion' });
    assert.equal(await getRuntimeVersionAsync('.', config, 'ios'), 'exposdk:58.0.0');
    assert.equal(config.extra.eas.projectId, '2c9820da-ab05-4bd0-9cf5-f6c646667cc5');
    assert.equal(config.extra.syntheticV10Preview, 'tk-money-synthetic-v10-expo-go-v1');
  } finally {
    if (previous === undefined) delete process.env.TANIK_EXPO_GO_PREVIEW;
    else process.env.TANIK_EXPO_GO_PREVIEW = previous;
  }
});

test('Expo Go publication dry check resolves the real config without publishing', () => {
  const output = execFileSync(process.execPath, ['scripts/expo-go/publish-preview.mjs', '--check'], {
    cwd: new URL('../..', import.meta.url), encoding: 'utf8',
    env: { ...process.env, ...productionIdentity, EXPO_OFFLINE: '1', CI: '' },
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
