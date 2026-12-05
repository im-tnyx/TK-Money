// Owner-invoked pre-merge acceptance, never a privileged Actions entrypoint.
// Run only an explicitly reviewed candidate commit in the dedicated preview
// Codespace. Production Environment restrictions remain unchanged.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = '/workspaces/TK-Money';
const REPO = 'im-tnyx/TK-Money';
const CANDIDATE_REF = 'refs/heads/fix/codespaces-preview-reliability';
const SHA = /^[0-9a-f]{40}$/;
const positive = /^[1-9][0-9]*$/;
const [candidate, pr, expectedHead, name, id, platform = 'all', activation] = process.argv.slice(2);
const deny = (code) => { throw Error(code); };
const clean = (git) => git(['status', '--porcelain=v1', '--untracked-files=normal']) === '';

async function main() {
  if (process.argv[1] !== '-' || !SHA.test(candidate ?? '') || !SHA.test(expectedHead ?? '') ||
      !positive.test(pr ?? '') || !Number.isSafeInteger(Number(pr)) ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name ?? '') || name.length > 128 ||
      !positive.test(id ?? '') || !Number.isSafeInteger(Number(id)) ||
      !['all', 'android', 'ios'].includes(platform) ||
      (activation !== undefined && !['--activate', '--activate-only'].includes(activation)) || process.argv.length > 9) deny('CANDIDATE_INPUT_INVALID');
  if (process.env.CODESPACES !== 'true' || process.env.CODESPACE_NAME !== name ||
      realpathSync(process.cwd()) !== ROOT) deny('CANDIDATE_CODESPACE_CONTEXT_DENIED');
  if (name === 'automatic-orbit-jjxwq55wqr5gcj7gj') deny('CANDIDATE_EDITING_CODESPACE_DENIED');

  const capture = (bin, args, timeout = 30000) => {
    try {
      return execFileSync(bin, args, {
        cwd: ROOT, encoding: 'utf8', timeout, maxBuffer: 16 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch {
      deny(bin === 'git' ? 'CANDIDATE_GIT_READ_FAILED' : 'CANDIDATE_API_READ_FAILED');
    }
  };
  const git = (args) => capture('git', args, args[0] === 'fetch' ? 120000 : 30000).trim();
  const api = (path) => JSON.parse(capture('gh', ['api', path]));
  const origin = git(['remote', 'get-url', 'origin']).replace(/\.git$/, '');
  if (!['https://github.com/im-tnyx/TK-Money', 'git@github.com:im-tnyx/TK-Money',
    'ssh://git@github.com/im-tnyx/TK-Money'].includes(origin) || !clean(git)) deny('CANDIDATE_WORKTREE_DENIED');
  const owner = api('user');
  const repo = api('repos/' + REPO);
  if (owner.login !== 'im-tnyx' || owner.id !== 271889561 ||
      repo.full_name !== REPO || repo.id !== 1475367706 ||
      repo.owner?.login !== 'im-tnyx' || repo.owner?.id !== 271889561) deny('CANDIDATE_OWNER_DENIED');
  const metadata = api('/user/codespaces/' + name);

  git(['fetch', '--no-tags', 'origin', CANDIDATE_REF]);
  if (git(['rev-parse', 'FETCH_HEAD^{commit}']) !== candidate) deny('CANDIDATE_MOVED');
  const file = (path) => capture('git', ['show', candidate + ':' + path]);
  const temp = mkdtempSync(join(tmpdir(), 'tk-preview-candidate-'));
  const write = (name, content) => writeFileSync(join(temp, name), content, { mode: 0o600, flag: 'wx' });
  try {
    for (const basename of ['verify-pr-preview-codespace.mjs', 'verify-pr-preview-pr-snapshot.mjs', 'authorize-codespaces-preview.mjs', 'verify-preview-source-tree.mjs']) {
      write(basename, file('.github/scripts/codespaces/' + basename));
    }
    const { requireDedicatedPreviewCodespace } = await import(pathToFileURL(join(temp, 'verify-pr-preview-codespace.mjs')).href);
    const { selectOwnerPreview } = await import(pathToFileURL(join(temp, 'authorize-codespaces-preview.mjs')).href);
    const { checkLiveSourceTree } = await import(pathToFileURL(join(temp, 'verify-preview-source-tree.mjs')).href);
    requireDedicatedPreviewCodespace(metadata, name, id);
    const sourceApi = (path) => api('repos/' + REPO + '/' + path);
    const selected = selectOwnerPreview(Number(pr), sourceApi);
    if (selected.head !== expectedHead) deny('CANDIDATE_TARGET_MOVED');
    const ownership = file('.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs');
    const data = 'data:text/javascript;base64,' + Buffer.from(ownership).toString('base64');
    const stream = (path, from) => {
      const code = file(path);
      if (code.split(from).length !== 2) deny('CANDIDATE_STREAM_IMPORT_DENIED');
      return code.replace(from, data);
    };
    const starter = stream('scripts/codespaces/start-codespace-expo.mjs', '../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs');
    const probe = stream('.github/scripts/codespaces/verify-codespace-served-source.mjs', './preflight-pr-codespaces-preview.mjs');
    // Only the trusted activation controller receives the provider's
    // existing local token. The starter and source probes never receive it.
    const childEnv = { ...process.env };
    for (const key of ['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN',
      'PR_READ_TOKEN', 'CODESPACES_TOKEN', 'EXPO_TOKEN']) delete childEnv[key];
    const metadataToken = process.env.GITHUB_TOKEN;
    if (activation && (typeof metadataToken !== 'string' || !/^ghu_[A-Za-z0-9]{20,252}$/.test(metadataToken))) {
      deny('CANDIDATE_LOCAL_METADATA_AUTH_REQUIRED');
    }
    const run = (code, args, timeout, localMetadataAuth = false) => {
      try {
        execFileSync(process.execPath, ['--input-type=module', '-', ...args], {
          cwd: ROOT, env: localMetadataAuth ? { ...childEnv, GITHUB_TOKEN: metadataToken } : childEnv, input: code, timeout,
          stdio: ['pipe', 'inherit', 'inherit'],
        });
      } catch { deny('CANDIDATE_PREVIEW_STEP_FAILED'); }
    };
    write('build-active-preview-program.mjs', file('.github/scripts/codespaces/build-active-preview-program.mjs'));
    const { buildActivePreviewProgram } = await import(pathToFileURL(join(temp, 'build-active-preview-program.mjs')).href);
    const activeProgram = buildActivePreviewProgram(file);
    const before = git(['rev-parse', 'HEAD']);
    if (activation === '--activate-only' &&
        (before !== selected.head || git(['branch', '--show-current']) || !clean(git))) {
      deny('CANDIDATE_ACTIVATE_ONLY_REQUIRES_EXACT_DETACHED_SOURCE');
    }
    run(activeProgram, ['disarm', name, id], 5 * 60000);
    // Fetch the approved immutable base too, even for activation-only
    // recovery. Never mutate Metro before checking both source trees.
    git(['fetch', '--no-tags', '--no-recurse-submodules', 'origin', selected.base]);
    if (git(['rev-parse', 'FETCH_HEAD^{commit}']) !== selected.base) deny('CANDIDATE_BASE_MOVED');
    if (activation !== '--activate-only') {
      git(['fetch', '--no-tags', '--no-recurse-submodules', 'origin', 'refs/pull/' + pr + '/head']);
      if (git(['rev-parse', 'FETCH_HEAD^{commit}']) !== selected.head ||
          git(['rev-parse', 'HEAD']) !== before || !clean(git)) deny('CANDIDATE_CHECKOUT_CHANGED');
    }
    if (git(['rev-parse', 'HEAD']) !== before || !clean(git)) deny('CANDIDATE_CHECKOUT_CHANGED');
    try { checkLiveSourceTree(ROOT, selected.base, selected.head, selected.mergeBase); }
    catch { deny('CANDIDATE_SOURCE_TREE_DENIED'); }
    console.log('LIVE_SOURCE_TREE_PASS: immutable source-only regular-file trees verified.');
    selectOwnerPreview(Number(pr), sourceApi, selected);
    requireDedicatedPreviewCodespace(api('/user/codespaces/' + name), name, id);

    console.log('Owner-local candidate ' + candidate + '; PR #' + pr + ' source ' + selected.head);
    if (activation !== '--activate-only') {
      run(ownership, ['--manual'], 60000);
      run(starter, ['--sync-selected', before, selected.head, '--manual'], 15 * 60000);
    } else {
      console.log('CANDIDATE_ACTIVATE_ONLY: preserving the current managed Metro.');
    }
    selectOwnerPreview(Number(pr), sourceApi, selected);
    run(starter, ['--status'], 60000);
    run(probe, ['--', selected.head, platform, selected.mergeBase], 5 * 60000);
    selectOwnerPreview(Number(pr), sourceApi, selected);
    if (git(['rev-parse', 'HEAD']) !== selected.head || !clean(git)) deny('CANDIDATE_FINAL_STATE_DENIED');
    if (activation) {
      run(activeProgram, ['activate', name, id, pr, selected.head, selected.base, selected.mergeBase, platform], 5 * 60000, true);
      console.log('CANDIDATE_ACTIVE_SESSION_ARMED: observe real new pushes while the Codespace runs.');
    }
    console.log('CANDIDATE_LOCAL_LIVE_PASS: exact selected source and requested platform maps verified.');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

main().catch((error) => {
  const code = /^CANDIDATE_[A-Z_]+$/.test(error?.message ?? '') ? error.message : 'CANDIDATE_IDENTITY_OR_POLICY_DENIED';
  console.error(code);
  process.exitCode = 1;
});
