// Synthetic GitHub documents only. No live rename, API access, keys or publication.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { actionsRepository, matchesRepository, repositoryFromRemote, publicRepository }
  from '../../scripts/native/repository-identity.mjs';
import { selectMobileQaSource } from '../../scripts/native/select-mobile-qa-source.mjs';
import { requireBuildProfile } from '../../scripts/native/google-dev-profile-policy.mjs';
import { verifyMainSource } from '../../scripts/expo-go/main-source.mjs';
import { pullLatestPR, validatePR } from '../../scripts/codespaces/pull-latest-pr.mjs';
import { selectEasPreview } from '../../.github/scripts/eas/select-eas-preview.mjs';
import { requireDraftSnapshot } from '../../.github/scripts/eas/draft-eas-update.mjs';
import { authorizePreview } from '../../.github/scripts/codespaces/authorize-codespaces-preview.mjs';
import { requireDedicatedPreviewCodespace } from '../../.github/scripts/codespaces/verify-pr-preview-codespace.mjs';
import { buildActivePreviewProgram } from '../../.github/scripts/codespaces/build-active-preview-program.mjs';
import { parseHint } from '../../.github/scripts/codespaces/event-relay/protocol.mjs';

const original = 'im-tnyx/TK-Money', proposed = 'im-tnyx/tnik';
const owner = { id: 271889561, login: 'im-tnyx' };
const base = 'a'.repeat(40), head = 'b'.repeat(40);
const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const repository = full_name => ({ id: 1475367706, owner, full_name });
const context = name => ({
  GITHUB_REPOSITORY: name, GITHUB_REPOSITORY_ID: '1475367706', GITHUB_REPOSITORY_OWNER_ID: '271889561',
  GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main',
  GITHUB_ACTOR: 'im-tnyx', GITHUB_TRIGGERING_ACTOR: 'im-tnyx', GITHUB_ACTOR_ID: '271889561',
  GITHUB_SHA: base, GITHUB_RUN_ATTEMPT: '1',
  QA_PLATFORM: 'android', QA_SIGNING: 'ephemeral', QA_MODE: 'build', QA_SOURCE: 'main',
});
const pull = name => ({
  number: 51, state: 'open', draft: false, user: owner, changed_files: 1, merged: false,
  head: { sha: head, ref: 'feat/example', repo: repository(name) },
  base: { sha: base, ref: 'main', repo: repository(name) }, updated_at: '2027-01-01T00:00:00Z',
});
const api = pr => path => {
  if (path === 'git/ref/heads/main') return { ref: 'refs/heads/main', object: { type: 'commit', sha: base } };
  if (path === 'pulls/51') return pr;
  if (path === 'git/commits/' + base) return { sha: base, tree: { sha: head } };
  assert.ok(['1', '100'].some(size => path === 'compare/' + base + '...' + head + '?per_page=' + size));
  return { base_commit: { sha: base }, merge_base_commit: { sha: base }, status: 'ahead',
    ahead_by: 1, behind_by: 0, total_commits: 1, commits: [{ sha: head }],
    files: [{ filename: 'src/example.ts', status: 'modified' }] };
};
const git = name => (bin, args) => {
  assert.equal(bin, 'git');
  const value = {
    'remote get-url origin': 'https://github.com/' + name + '.git',
    'rev-parse HEAD': base, 'status --porcelain=v1 --untracked-files=normal': '',
    '-c http.followRedirects=false ls-remote --refs origin refs/heads/main': base + '\trefs/heads/main\n',
  }[args.join(' ')];
  assert.notEqual(value, undefined);
  return value;
};

for (const [name, other] of [[original, proposed], [proposed, original]]) {
  test(name + ' requires immutable identities and a direct canonical response', async () => {
    const env = context(name);
    assert.equal(actionsRepository(env), name);
    for (const prefix of ['https://github.com/', 'git@github.com:', 'ssh://git@github.com/']) {
      for (const suffix of ['', '.git']) assert.equal(repositoryFromRemote(prefix + name + suffix), name);
    }
    const metadata = await publicRepository(async (url, options) => {
      assert.equal(url, 'https://api.github.com/repositories/1475367706');
      assert.equal(options.redirect, 'error');
      assert.equal(options.credentials, 'omit');
      assert.deepEqual(Object.keys(options.headers), ['Accept']);
      return Response.json({ ...repository(name), private: false, visibility: 'public',
        default_branch: 'main', archived: false, disabled: false });
    });
    assert.equal(metadata.full_name, name);
    assert.ok(!matchesRepository(metadata, other));
    for (const change of [{ id: '1475367706' }, { id: 0 }, { owner: null },
      { visibility: undefined }, { private: true }, { visibility: 'internal' }, { default_branch: 'other' },
      { archived: true }, { disabled: true }, { owner: { id: owner.id } }, { owner: { id: 1 } },
      { owner: { ...owner, login: 'other' } }, { full_name: name + '.git' }, { full_name: undefined }]) {
      await assert.rejects(publicRepository(async () => Response.json({ ...metadata, ...change })));
    }
    await assert.rejects(publicRepository(async () => Response.redirect('https://github.com/' + name)));
    await assert.rejects(publicRepository(async () => ({ status: 200, redirected: true, json: () => metadata })));
    for (const change of [{ GITHUB_REPOSITORY_ID: 1475367706 }, { GITHUB_REPOSITORY_ID: '01475367706' },
      { GITHUB_REPOSITORY_ID: undefined }, { GITHUB_REPOSITORY_OWNER_ID: '271889561 ' },
      { GITHUB_REPOSITORY_OWNER_ID: '9' }, { GITHUB_REPOSITORY_OWNER_ID: undefined }]) {
      assert.throws(() => actionsRepository({ ...env, ...change }));
      let touched = false;
      assert.throws(() => selectMobileQaSource({ ...env, ...change }, () => { touched = true; }));
      assert.equal(touched, false);
    }
  });

  test(name + ' tolerates only a single Git record terminator when checking origin', () => {
    const canonical = 'https://github.com/' + name + '.git';
    const push = { ...context(name), GITHUB_EVENT_NAME: 'push' };
    for (const ending of ['', '\n', '\r\n', ' \n', '\t\n', '\n\n', '\r\n\r\n', '\nother']) {
      const valid = ['', '\n', '\r\n'].includes(ending);
      let contacted = false;
      const run = (bin, args) => {
        if (bin === 'gh') {
          contacted = true;
          assert.equal(args.at(-1), 'repos/' + name + '/pulls/51');
          throw Error('fixture stopped at provider lookup');
        }
        if (args.join(' ') === 'remote get-url origin') return canonical + ending;
        return git(name)(bin, args);
      };
      if (valid) assert.equal(verifyMainSource(base, run, push), base);
      else assert.throws(() => verifyMainSource(base, run, push), /Unexpected origin/);
      assert.throws(() => pullLatestPR('51', run), valid ? /fixture stopped/ : /Unexpected origin/);
      assert.equal(contacted, valid);
    }
  });

  test(name + ' binds QA, the Google profile, Expo Go and EAS to one source', () => {
    const env = context(name), pr = pull(name);
    const main = selectMobileQaSource(env, api(pr));
    const google = { ...env, QA_EXPECTED_SHA: base, QA_BUILD_PROFILE: 'google-backup-dev' };
    assert.equal(requireBuildProfile(google, main, api(pr)).tree, head);
    assert.throws(() => requireBuildProfile({ ...google, GITHUB_REPOSITORY_OWNER_ID: '0' }, main, api(pr)));
    const selected = { ...env, QA_PR_NUMBER: '51', QA_SOURCE: 'pr', QA_EXPECTED_SHA: head };
    assert.equal(selectMobileQaSource(selected, api(pr)).head, head);
    assert.throws(() => selectMobileQaSource(selected, api(pull(other))));
    assert.throws(() => selectMobileQaSource({ ...selected, QA_SIGNING: 'persistent-test' }, api(pr)));
    const push = { ...env, GITHUB_EVENT_NAME: 'push' };
    assert.equal(verifyMainSource(base, git(name), push), base);
    assert.equal(verifyMainSource(base, git(name), {}, () => name), base);
    assert.throws(() => verifyMainSource(base, git(name), {}, () => other));
    assert.throws(() => verifyMainSource(base, git(other), push));
    assert.throws(() => verifyMainSource(base, git(name), { ...push, GITHUB_REPOSITORY_ID: '1' }));
    assert.throws(() => verifyMainSource(base, git(name), env));
    assert.equal(validatePR(pr, '51', name), head);
    assert.deepEqual(selectEasPreview('51', api(pr), head, base, 'publish_update', name), { head, base });
    requireDraftSnapshot({ ...pr, draft: true }, '51', name, head, base);
    assert.throws(() => requireDraftSnapshot({ ...pr, draft: true }, '51', other, head, base));
    pr.head.repo = repository(other);
    assert.throws(() => validatePR(pr, '51', name));
    assert.throws(() => selectEasPreview('51', api(pr), head, base, 'publish_update', name));
    assert.throws(() => selectMobileQaSource(selected, api(pr)));
  });

  test(name + ' requires matching preview dispatch, workspace, packed code and relay metadata', async t => {
    const pr = pull(name);
    const event = { repository: repository(name), sender: owner,
      inputs: { operation: 'codespaces_live', pr_number: '51', platform: 'all' } };
    const dispatch = { ref: 'refs/heads/main', attempt: '1', event: 'workflow_dispatch',
      actor: owner.login, triggeringActor: owner.login };
    assert.equal(authorizePreview(event, dispatch, api(pr)).head, head);
    assert.throws(() => authorizePreview(event, dispatch, api(pull(other))));
    const workspace = { name: 'example-preview', id: 55, display_name: 'TK Money PR Preview Only',
      repository: repository(name), owner };
    assert.equal(requireDedicatedPreviewCodespace(workspace, workspace.name, '55', name), workspace.name);
    assert.throws(() => requireDedicatedPreviewCodespace(workspace, workspace.name, '55', other));
    assert.throws(() => requireDedicatedPreviewCodespace({ ...workspace, owner: { ...owner, id: 1 } }, workspace.name, '55', name));
    const hint = () => parseHint(Buffer.from(JSON.stringify({ repository: repository(name),
      action: 'synchronize', number: 51, before: base, after: head, pull_request: pr })));
    assert.equal(hint()?.kind, 'synchronize');
    pr.head.repo = repository(other);
    assert.equal(hint(), null);
    pr.head.repo = { ...repository(name), owner: { id: 0 } };
    assert.equal(hint(), null);
    const publicFixture = {
      EXPO_OWNER: 'fixture-owner', EXPO_SLUG: 'fixture-slug',
      EAS_PROJECT_ID: '00000000-0000-4000-8000-000000000001',
    };
    const saved = Object.keys(publicFixture).map(key => [key, process.env[key]]);
    t.after(() => {
      for (const [key, value] of saved) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    });
    Object.assign(process.env, publicFixture);
    const program = buildActivePreviewProgram(read, context(name));
    const worker = program.match(/^import .* from "([^"]+)"/)[1];
    const controller = await import(worker);
    assert.equal(controller.publicApiUrl('pulls/51'), 'https://api.github.com/repos/' + name + '/pulls/51');
    assert.ok(controller.eligibleActivePR(pull(name), 51));
    assert.ok(!controller.eligibleActivePR(pull(other), 51));
    assert.throws(() => buildActivePreviewProgram(read, { ...context(name), GITHUB_REPOSITORY_ID: '0' }));
  });
}

test('aliases, lookalikes and foreign remotes are rejected before routing', () => {
  for (const name of ['im-tnyx/TNIK', 'im-tnyx/tNik', 'im-tnyx/tnik/', 'someone/tnik', 'im-tnyx/TK-Money\n']) {
    assert.throws(() => actionsRepository(context(name)));
    assert.throws(() => repositoryFromRemote('https://github.com/' + name));
  }
  for (const remote of ['https://github.com.example/im-tnyx/tnik', 'https://other@github.com/im-tnyx/tnik',
    'https://github.com/im-tnyx/tnik.git.git', 'https://github.com/im-tnyx/tnik?ref=main']) {
    assert.throws(() => repositoryFromRemote(remote));
  }
});

test('relay integration covers repository identity changes in the read-only PR job', () => {
  const yaml = createRequire(import.meta.url)('js-yaml');
  const workflow = yaml.load(read('.github/workflows/preview-relay-runtime.yml'));
  assert.deepEqual(Object.keys(workflow.on), ['pull_request']);
  assert.deepEqual(workflow.on.pull_request.branches, ['main']);
  assert.deepEqual(workflow.permissions, { contents: 'read' });
  assert.equal(workflow.jobs.workerd.permissions, undefined);
  assert.deepEqual(workflow.on.pull_request.paths, ['.github/scripts/codespaces/event-relay/**', 'scripts/native/repository-identity.mjs',
    'tests/preview-relay/**', '.github/workflows/preview-relay-runtime.yml', '.nvmrc']);
});

test('trusted attribution validates the exact base before minting for one repository', () => {
  const yaml = createRequire(import.meta.url)('js-yaml');
  const workflow = yaml.load(read('.github/workflows/commit-attribution-guard.yml'));
  assert.deepEqual(Object.keys(workflow.on), ['pull_request_target']);
  assert.deepEqual(workflow.on.pull_request_target.branches, ['main']);
  assert.deepEqual(workflow.permissions, { contents: 'read', 'pull-requests': 'read' });
  const [bind, mint, checkout] = workflow.jobs.guard.steps;
  assert.equal(bind.id, 'trusted_repository');
  for (const text of [original, proposed, '1475367706', '271889561', 'BASE_REPOSITORY', 'BASE_OWNER_ID', 'BASE_ID']) {
    assert.ok(bind.run.includes(text));
  }
  assert.equal(mint.with.repositories, '${{ steps.trusted_repository.outputs.name }}');
  assert.equal(mint.with['permission-checks'], 'write');
  assert.equal(checkout.with.ref, '${{ github.event.pull_request.base.sha }}');
});
