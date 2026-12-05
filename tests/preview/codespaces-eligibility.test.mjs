import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { authorizePreview, selectOwnerPreview } from '../../.github/scripts/codespaces/authorize-codespaces-preview.mjs';

const owner = { login: 'im-tnyx', id: 271889561 };
const repo = { full_name: 'im-tnyx/TK-Money', id: 1475367706, owner };
const head = 'a'.repeat(40);
const base = 'b'.repeat(40);
const mergeBase = 'c'.repeat(40);
const branch = 'feat/owner-preview';
const comparePath = `compare/${base}...${head}?per_page=100`;
function fixture(manual = true) {
  const pr = structuredClone({
    number: 97, state: 'open', changed_files: 1, user: owner,
    head: { sha: head, ref: branch, repo }, base: { sha: base, ref: 'main', repo },
    labels: [],
  });
  const current = structuredClone(pr);
  const event = structuredClone(manual
    ? { repository: repo, sender: owner, inputs: { operation: 'codespaces_live', pr_number: '97', platform: 'all' } }
    : { repository: repo, sender: owner, action: 'synchronize', pull_request: pr });
  const context = {
    event: manual ? 'workflow_dispatch' : 'pull_request_target', attempt: '1',
    ref: 'refs/heads/main', actor: owner.login, triggeringActor: owner.login,
  };
  const compare = {
    base_commit: { sha: base }, merge_base_commit: { sha: mergeBase },
    total_commits: 1, commits: [{ sha: head }], files: [{ filename: 'src/preview.ts', status: 'modified' }],
  };
  const responses = { [comparePath]: compare };
  let seen = 0;
  const api = (path) => {
    if (path === 'pulls/97') return seen++ === 0 ? pr : current;
    assert.ok(Object.hasOwn(responses, path), path);
    return responses[path];
  };
  return { event, context, pr, compare, current, api, responses };
}
const approved = { number: 97, head, base, mergeBase };
const evaluate = (f, expected) => authorizePreview(f.event, f.context, f.api, expected);

test('owner manual preview approves and revalidates exact SHA tuple without labels', () => {
  for (const expected of [undefined, approved]) {
    for (const draft of [true, false]) {
      for (const labels of [[], [{ name: 'tk-preview' }], undefined]) {
        const f = fixture();
        f.pr.draft = f.current.draft = draft;
        f.pr.labels = labels;
        f.current.labels = [];
        const { captured, compare, ...tuple } = evaluate(f, expected);
        assert.deepEqual(tuple, { approved: true, ...approved });
        assert.equal(captured.number, 97);
        assert.equal(compare.base_commit.sha, base);
      }
    }
  }
});

test('automatic PR events cannot select or revalidate the privileged preview', () => {
  for (const action of ['synchronize', 'labeled', 'opened']) {
    for (const expected of [undefined, approved]) {
      const f = fixture(false);
      f.event.action = action;
      f.event.label = { name: 'tk-preview' };
      f.api = () => assert.fail('automatic event must be denied before API access');
      assert.throws(() => evaluate(f, expected), /Manual preview request denied/);
    }
  }
});

test('CLI distinguishes label-free approval and safe API failure in job outputs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-preview-eligibility-'));
  try {
    const eventFile = join(dir, 'event.json');
    const output = join(dir, 'output');
    const script = fileURLToPath(new URL('../../.github/scripts/codespaces/authorize-codespaces-preview.mjs', import.meta.url));
    writeFileSync(join(dir, 'gh'), `#!${process.execPath}
const path = process.argv.at(-1).replace('repos/im-tnyx/TK-Money/', '');
const responses = JSON.parse(process.env.TEST_RESPONSES);
if (!Object.hasOwn(responses, path)) process.exit(1);
const value = responses[path];
process.stdout.write(JSON.stringify(process.argv.includes('--slurp') ? [value] : value));
`, { mode: 0o700 });
    for (const outcome of ['approved', 'error']) {
      const f = fixture();
      if (outcome !== 'error') f.responses['pulls/97'] = f.pr;
      writeFileSync(eventFile, JSON.stringify(f.event));
      writeFileSync(output, '');
      const result = spawnSync(process.execPath, [script], { env: {
        PATH: dir + delimiter + process.env.PATH,
        GITHUB_EVENT_PATH: eventFile, GITHUB_OUTPUT: output,
        GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_ACTOR: 'im-tnyx', TRIGGERING_ACTOR: 'im-tnyx', GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ATTEMPT: '1',
        TEST_RESPONSES: JSON.stringify(f.responses),
      } });
      assert.equal(result.status, outcome === 'error' ? 1 : 0, outcome);
      const actual = readFileSync(output, 'utf8');
      if (outcome === 'approved') assert.match(actual, /^approved=true\npr_number=97\n/);
      else {
        assert.equal(actual, '');
        assert.match(result.stderr.toString(), /PREVIEW_API_FAILED/);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const denials = {
  'Dependabot PR': f => { f.pr.user = { login: 'dependabot[bot]', id: 123 }; },
  'malformed PR': f => { f.pr.changed_files = null; },
  'security workflow change': f => { f.compare.files[0].filename = '.github/workflows/signal.yml'; },
  'maintenance lockfile change': f => { f.compare.files[0].filename = 'package-lock.json'; },
  'fork PR': f => { f.pr.head.repo.id = 123; },
  'foreign base repository': f => { f.pr.base.repo = { ...repo, id: 123 }; },
  'non-main base': f => { f.pr.base.ref = 'release'; },
  'unauthorized sender': f => { f.event.sender.id = 1; },
  'unauthorized actor': f => { f.context.actor = 'other'; },
  'unauthorized triggering actor': f => { f.context.triggeringActor = 'other'; },
  'untrusted PR event origin': f => { f.context.event = 'pull_request'; },
  'receiver rerun': f => { f.context.attempt = '2'; },
  'untrusted ref': f => { f.context.ref = 'refs/heads/feature'; },
  'wrong operation': f => { f.event.inputs.operation = 'build_preview'; },
  'invalid platform': f => { f.event.inputs.platform = 'web'; },
  'invalid PR number': f => { f.event.inputs.pr_number = '0'; },
  'owner changes after comparison': f => { f.current.user.id = 1; },
  'truncated comparison': f => { f.compare.total_commits = 2; },
  'rename from disallowed path': f => {
    Object.assign(f.compare.files[0], { status: 'renamed', previous_filename: '.github/config.yml' });
  },
  'PR closed after comparison': f => { f.current.state = 'closed'; },
  'head moves after comparison': f => { f.current.head.sha = 'd'.repeat(40); },
  'base moves after comparison': f => { f.current.base.sha = 'd'.repeat(40); },
};
for (const [name, change] of Object.entries(denials)) {
  test(`${name} cannot approve the privileged job`, () => {
    const f = fixture();
    change(f);
    assert.throws(() => evaluate(f));
  });
}

for (const reason of ['403', '500', 'timeout', 'malformed response']) {
  test(`API failure (${reason}) fails closed`, () => {
    const f = fixture();
    const query = f.api;
    f.api = (path, paginate) => {
      if (path === comparePath) throw new Error(reason);
      return query(path, paginate);
    };
    assert.throws(() => evaluate(f), { message: reason });
  });
}

test('manual triggering actor must be the owner', () => {
  const f = fixture(true);
  f.context.triggeringActor = 'other';
  assert.throws(() => evaluate(f), /Manual preview request denied/);
});

test('revalidation rejects drift from the approved tuple', () => {
  for (const field of ['number', 'head', 'base', 'mergeBase']) {
    assert.throws(() => evaluate(fixture(true), { ...approved, [field]: 'stale' }));
  }
});

test('owner-run source policy shares immutable PR checks without depending on labels', () => {
  assert.equal(selectOwnerPreview(97, fixture().api, approved).approved, true);
  const unsafe = fixture();
  unsafe.compare.files[0].filename = '.github/workflows/mobile.yml';
  assert.throws(() => selectOwnerPreview(97, unsafe.api, approved), /Disallowed preview path/);
  assert.throws(() => selectOwnerPreview(97, fixture().api, { ...approved, head: base }), /Approved PR moved/);
});


test('candidate CI allows only owner first-attempt dispatch on the exact repair branch', async () => {
  const { authorizeCandidateValidation } = await import('../../.github/scripts/codespaces/prepare-candidate-validation.mjs');
  const f = fixture();
  const context = { ...f.context, ref: 'refs/heads/fix/codespaces-preview-reliability', sha: head };
  assert.equal(authorizeCandidateValidation(f.event, context, f.api, approved).approved, true);
  for (const change of [
    { ref: 'refs/heads/main' }, { ref: 'refs/heads/feat/currency-settings' },
    { attempt: '2' }, { actor: 'another-user' }, { triggeringActor: 'another-user' },
    { event: 'pull_request_target' }, { sha: 'bad' },
  ]) assert.throws(() => authorizeCandidateValidation(f.event, { ...context, ...change }, f.api), /CANDIDATE_DISPATCH_DENIED/);
});
