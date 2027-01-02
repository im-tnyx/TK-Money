// Runs only in PR #26's secret-free GitHub-hosted mobile validation job.
// Local skips are explicit; missing hosted prerequisites fail this required test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const expectedPr = process.env.GITHUB_ACTIONS === 'true' &&
  ['im-tnyx/TK-Money', 'im-tnyx/tnik'].includes(process.env.GITHUB_REPOSITORY) &&
  process.env.GITHUB_EVENT_NAME === 'pull_request' &&
  process.env.GITHUB_HEAD_REF === 'fix/codespaces-ssh-login-context';

function run(file, args, options = {}) {
  const result = spawnSync(file, args, { cwd: root, encoding: 'utf8', timeout: 300_000,
    maxBuffer: 4 * 1024 * 1024, ...options });
  assert.equal(result.status, 0,
    `${file} failed: ${result.error?.code ?? result.signal ?? result.status}\n${result.stderr ?? ''}`);
  return result;
}

const skipReason = expectedPr
  ? false
  : 'Hosted PR #26 Expo mobile checks (validate) job only; local execution skipped explicitly';

test('fixture rejects attestation contamination between setup and Metro phases', () => {
  run('python3', ['-B', '-I', '-S', 'tests/preview/hosted-security/namespace-regression.py']);
});

test('hosted production launcher, cross-UID custody and loopback SSH sentinel',
  { skip: skipReason, timeout: 420_000 }, () => {
    assert.equal(process.env.GITHUB_REPOSITORY_ID, '1475367706');
    assert.equal(process.env.GITHUB_REPOSITORY_OWNER_ID, '271889561');
    assert.equal(process.env.GITHUB_JOB, 'validate');
    assert.equal(process.env.GITHUB_WORKFLOW, 'Expo mobile checks');
    assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted');
    assert.equal(process.platform, 'linux');
    for (const key of ['EXPO_TOKEN', 'CODESPACES_TOKEN', 'GH_TOKEN', 'GITHUB_TOKEN',
      'PREVIEW_METADATA_READ_TOKEN', 'WEBHOOK_SECRET']) {
      assert.equal(process.env[key], undefined, `${key} must not enter this hosted job`);
    }
    run('docker', ['info', '--format', '{{.ServerVersion}}'], { timeout: 10_000 });
    const context = mkdtempSync(join(tmpdir(), 'tk-preview-hosted-'));
    const tag = `tk-money-pr26-security-${process.pid}`;
    try {
      // Archive the exact checked-out PR merge tree, excluding credentials,
      // local node_modules, untracked files and runner-specific Git config.
      const archive = spawnSync('git', ['archive', '--format=tar', 'HEAD'], {
        cwd: root, maxBuffer: 64 * 1024 * 1024, timeout: 30_000 });
      assert.equal(archive.status, 0, 'exact Git tree archive unavailable');
      run('tar', ['-xf', '-', '-C', context], { input: archive.stdout, encoding: null });
      run('docker', ['build', '--pull', '--no-cache', '--tag', tag, '--file',
        join(context, 'tests/preview/hosted-security/Dockerfile'), context],
      { timeout: 300_000 });
      const result = run('docker', ['run', '--rm', '--network', 'none', '--pids-limit', '128',
        '--memory', '1g', tag], { timeout: 110_000 });
      process.stdout.write(result.stdout);
    } finally {
      spawnSync('docker', ['image', 'rm', '--force', tag], { timeout: 30_000, stdio: 'ignore' });
      rmSync(context, { recursive: true, force: true });
    }
  });
