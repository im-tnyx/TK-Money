import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { recordPreparedCard, requirePreparedCard, verifyMainSource } from '../../scripts/expo-go/main-source.mjs';
import { publishPreview } from '../../scripts/expo-go/publish-preview.mjs';

const head = 'a'.repeat(40);
const cardContext = { GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'im-tnyx/TK-Money',
  GITHUB_REPOSITORY_ID: '1475367706', GITHUB_REPOSITORY_OWNER_ID: '271889561',
  GITHUB_RUN_ID: '57', GITHUB_RUN_ATTEMPT: '1',
  GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/heads/main', GITHUB_SHA: head };
const productionIdentity = { ...cardContext, EXPO_OWNER: 'tnyx-23', EXPO_SLUG: 'tanik',
  EAS_PROJECT_ID: '2c9820da-ab05-4bd0-9cf5-f6c646667cc5' };
function withProductionIdentity(run) {
  const before = Object.fromEntries(Object.keys(productionIdentity).map(key => [key, process.env[key]]));
  try {
    Object.assign(process.env, productionIdentity);
    return run();
  } finally {
    for (const key of Object.keys(productionIdentity)) {
      if (before[key] === undefined) delete process.env[key];
      else process.env[key] = before[key];
    }
  }
}
const context = () => ({ ...cardContext,
  EXPO_TOKEN: 'synthetic-expo-secret', GH_TOKEN: 'synthetic-github-secret' });
const gitFixture = overrides => (bin, args, options) => {
  assert.equal(bin, 'git');
  assert.equal(options.env?.EXPO_TOKEN, undefined);
  assert.equal(options.env?.GH_TOKEN, undefined);
  const key = args.join(' ');
  return ({ 'rev-parse HEAD': head, 'status --porcelain=v1 --untracked-files=normal': '',
    'remote get-url origin': 'https://github.com/im-tnyx/TK-Money.git',
    '-c http.followRedirects=false ls-remote --refs origin refs/heads/main': `${head}\trefs/heads/main\n`, ...overrides })[key];
};

test('main card source requires exact main push, clean checkout and current remote SHA without Expo token', () => {
  assert.equal(verifyMainSource(head, gitFixture(), context()), head);
  assert.equal(verifyMainSource(undefined, gitFixture(), {}, () => cardContext.GITHUB_REPOSITORY), head, 'manual publication also requires current main source');
  for (const change of [{ GITHUB_EVENT_NAME: 'pull_request' }, { GITHUB_REF: 'refs/heads/feat/test' },
    { GITHUB_REPOSITORY: 'someone/fork' }, { GITHUB_SHA: 'b'.repeat(40) }]) {
    assert.throws(() => verifyMainSource(head, gitFixture(), { ...context(), ...change }), /exact TK-Money main push/);
  }
  assert.throws(() => verifyMainSource('b'.repeat(40), gitFixture(), context()), /selected commit/);
  assert.throws(() => verifyMainSource(head, gitFixture({ 'status --porcelain=v1 --untracked-files=normal': ' M src/ui.ts' }), context()), /Save local changes/);
  assert.throws(() => verifyMainSource(head, gitFixture({ 'remote get-url origin': 'https://github.com/other/repo.git' }), context()), /Unexpected/);
});

test('obsolete source and malformed main refs cannot publish', () => {
  assert.throws(() => verifyMainSource(head, gitFixture({
    '-c http.followRedirects=false ls-remote --refs origin refs/heads/main': `${'b'.repeat(40)}\trefs/heads/main\n`,
  }), context()), error => error.code === 'STALE_MAIN');
  for (const value of ['', `${head}\trefs/heads/other`, `${head}\trefs/heads/main\n${head}\trefs/heads/other`]) {
    assert.throws(() => verifyMainSource(head, gitFixture({ '-c http.followRedirects=false ls-remote --refs origin refs/heads/main': value }), context()), /Unable to verify/);
  }
});

test('same-run SDK artifacts bind both platform bundles to main commit and publish without rebundling', () => withProductionIdentity(() => {
  const dir = mkdtempSync(join(tmpdir(), 'tanik-main-artifact-'));
  try {
    for (const platform of ['android', 'ios']) writeFileSync(join(dir, `${platform}.hbc`), 'synthetic');
    writeFileSync(join(dir, 'metadata.json'), JSON.stringify({ fileMetadata: Object.fromEntries(
      ['android', 'ios'].map(p => [p, { bundle: `${p}.hbc`, assets: [] }])) }));
    const cleanGit = (bin, args) => args[0] === 'rev-parse' ? head : '';
    recordPreparedCard(dir, head, '58.0.0', cleanGit);
    requirePreparedCard(dir, head, '58.0.0');
    for (const change of [{ GITHUB_REPOSITORY: 'im-tnyx/tnik' }, { GITHUB_REPOSITORY_ID: '1' },
      { GITHUB_RUN_ID: '58' }, { GITHUB_RUN_ATTEMPT: '2' }, { GITHUB_REPOSITORY_OWNER_ID: undefined }]) {
      assert.throws(() => requirePreparedCard(dir, head, '58.0.0', { ...cardContext, ...change }));
    }
    assert.throws(() => requirePreparedCard(dir, 'b'.repeat(40), '58.0.0'), /differs/);
    assert.throws(() => requirePreparedCard(dir, head, '59.0.0'), /differs/);
    assert.throws(() => recordPreparedCard(dir, 'b'.repeat(40), '58.0.0', cleanGit), /does not match/);
    assert.throws(() => recordPreparedCard(dir, head, '58.0.0', (bin, args) =>
      args[0] === 'rev-parse' ? head : ' M src/ui.ts'), /does not match/);
    let lists = 0;
    const branch = 'expo-go-preview';
    const report = publishPreview({ platform: 'all', inputDir: dir, expectedHead: head }, {
      cliExists: () => true, verifySource: () => head,
      execute: bin => JSON.stringify(bin === process.execPath ? {
        owner: 'tnyx-23', slug: 'tanik', sdkVersion: '58.0.0', runtimeVersion: { policy: 'sdkVersion' },
        extra: { eas: { projectId: '2c9820da-ab05-4bd0-9cf5-f6c646667cc5' },
          syntheticV10Preview: 'tk-money-synthetic-v10-expo-go-v1' },
        updates: { url: 'https://u.expo.dev/2c9820da-ab05-4bd0-9cf5-f6c646667cc5' },
      } : [{ name: branch, updates: ++lists === 1 ? [] : ['android', 'ios'].map(platform => ({
        platform, id: platform === 'ios' ? '11111111-1111-1111-1111-111111111111' : '22222222-2222-2222-2222-222222222222',
        group: '33333333-3333-3333-3333-333333333333', runtime: { version: 'exposdk:58.0.0' },
        gitCommitHash: head, isGitWorkingTreeDirty: false,
      })) }]),
      spawn: (bin, args) => {
        assert.ok(args.includes('--skip-bundler'));
        assert.equal(args[args.indexOf('--input-dir') + 1], dir);
        return { status: 0 };
      },
    });
    assert.equal(report.head, head);
    assert.equal(report.updates.length, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}));

test('main card workflow publishes only after validation, isolates the token and uses same-run artifacts', () => {
  const require = createRequire(import.meta.url);
  const workflow = require('js-yaml').load(readFileSync(new URL('../../.github/workflows/mobile.yml', import.meta.url), 'utf8'));
  const job = workflow.jobs.publish_main_card;
  assert.equal(job.needs, 'validate');
  assert.equal(job.if, "github.event_name == 'push' && github.ref == 'refs/heads/main' && (github.repository == 'im-tnyx/TK-Money' || github.repository == 'im-tnyx/tnik') && github.repository_id == '1475367706' && github.repository_owner_id == '271889561'");
  assert.equal(job.environment, 'tk-money-eas-preview-trusted');
  assert.equal(job.concurrency['cancel-in-progress'], false);
  assert.equal(job.concurrency.group, 'tk-money-expo-go-main');
  assert.deepEqual(workflow.on.push.branches, ['main']);
  assert.equal(workflow.on.workflow_dispatch, undefined);
  const tokenSteps = job.steps.filter(s => s.env?.EXPO_TOKEN);
  assert.equal(tokenSteps.length, 1);
  assert.equal(job.steps.at(-1), tokenSteps[0]);
  assert.ok(tokenSteps[0].run.includes('inputDir: process.env.EXPO_GO_INPUT_DIR'));
  const upload = workflow.jobs.validate.steps.find(s => s.uses?.startsWith('actions/upload-artifact@'));
  const download = job.steps.find(s => s.uses?.startsWith('actions/download-artifact@'));
  assert.equal(upload.with.name, download.with.name);
  assert.ok(upload.if.includes("github.event_name == 'push'"));
  assert.ok(!workflow.jobs.validate.steps.some(s => s.env?.EXPO_TOKEN));
  const installCliIndex = job.steps.findIndex(s => s.id === 'verified_cli');
  assert.ok(installCliIndex >= 0 && installCliIndex < job.steps.length - 1);
  assert.equal(job.steps[installCliIndex].if, "steps.current.outputs.publish == 'true'");
  assert.equal(job.steps[installCliIndex].run, 'bash .github/scripts/eas/install-verified-eas-cli.sh');
  assert.ok(!job.steps[installCliIndex].env?.EXPO_TOKEN && !job.steps[installCliIndex].env?.GH_TOKEN);
  const installApp = job.steps[installCliIndex + 1];
  assert.equal(installApp.env.NPM_CONFIG_CACHE, '${{ steps.verified_cli.outputs.app_cache }}');
  assert.ok(installApp.run.includes('npm ci --ignore-scripts --no-audit --no-fund --cache "$NPM_CONFIG_CACHE" --registry=https://registry.npmjs.org'));
  assert.ok(!installApp.run.includes('--prefix .github/preview-eas-cli'));
  assert.equal(tokenSteps[0].env.EAS_CLI_ROOT, '${{ steps.verified_cli.outputs.cli_root }}');
  assert.ok(tokenSteps[0].run.includes('test -x "$EAS_CLI_ROOT/node_modules/.bin/eas"'));
  assert.ok(tokenSteps[0].run.includes('cliRoot: process.env.EAS_CLI_ROOT'));
});

test('publishPreview honors an explicit absolute cliRoot and fails closed on invalid roots', () => withProductionIdentity(() => {
  const isolatedRoot = mkdtempSync(join(tmpdir(), 'tanik-verified-cli-'));
  try {
    const expectedEas = join(isolatedRoot, 'node_modules/.bin/eas');
    const calledBins = [];
    const branch = 'expo-go-preview';
    const report = publishPreview({ platform: 'all', expectedHead: head, cliRoot: isolatedRoot }, {
      verifySource: () => head,
      cliExists: bin => bin === expectedEas,
      execute: bin => {
        if (bin === process.execPath) return JSON.stringify({
          owner: 'tnyx-23', slug: 'tanik', sdkVersion: '58.0.0', runtimeVersion: { policy: 'sdkVersion' },
          extra: { eas: { projectId: '2c9820da-ab05-4bd0-9cf5-f6c646667cc5' },
            syntheticV10Preview: 'tk-money-synthetic-v10-expo-go-v1' },
          updates: { url: 'https://u.expo.dev/2c9820da-ab05-4bd0-9cf5-f6c646667cc5' },
        });
        calledBins.push(bin);
        return JSON.stringify([{ name: branch, updates: ['android', 'ios'].map(platform => ({
          platform, id: platform === 'ios' ? '11111111-1111-1111-1111-111111111111' : '22222222-2222-2222-2222-222222222222',
          group: '33333333-3333-3333-3333-333333333333', runtime: { version: 'exposdk:58.0.0' },
          gitCommitHash: head, isGitWorkingTreeDirty: false,
        })) }]);
      },
      spawn: () => { throw Error('Should not republish when already aligned.'); },
    });
    assert.equal(report.unchanged, true);
    assert.deepEqual(calledBins, [expectedEas]);
    for (const badRoot of ['', 'relative/cli-root', `${isolatedRoot}\n`]) {
      assert.throws(() => publishPreview({ platform: 'all', expectedHead: head, cliRoot: badRoot }, {
        verifySource: () => head,
        cliExists: () => true,
        execute: () => JSON.stringify({
          owner: 'tnyx-23', slug: 'tanik', sdkVersion: '58.0.0', runtimeVersion: { policy: 'sdkVersion' },
          extra: { eas: { projectId: '2c9820da-ab05-4bd0-9cf5-f6c646667cc5' },
            syntheticV10Preview: 'tk-money-synthetic-v10-expo-go-v1' },
          updates: { url: 'https://u.expo.dev/2c9820da-ab05-4bd0-9cf5-f6c646667cc5' },
        }),
      }), /absolute path/);
    }
    assert.throws(() => publishPreview({ platform: 'all', expectedHead: head, cliRoot: isolatedRoot }, {
      verifySource: () => head,
      cliExists: () => false,
      execute: () => JSON.stringify({
        owner: 'tnyx-23', slug: 'tanik', sdkVersion: '58.0.0', runtimeVersion: { policy: 'sdkVersion' },
        extra: { eas: { projectId: '2c9820da-ab05-4bd0-9cf5-f6c646667cc5' },
          syntheticV10Preview: 'tk-money-synthetic-v10-expo-go-v1' },
        updates: { url: 'https://u.expo.dev/2c9820da-ab05-4bd0-9cf5-f6c646667cc5' },
      }),
    }), /isolated install root/);
  } finally { rmSync(isolatedRoot, { recursive: true, force: true }); }
}));
