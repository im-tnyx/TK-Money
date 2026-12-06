// E1 reference contract, NOT a deployed receiver or transport.
// All API responses, machine state, generation records and side effects are
// synthetic. Only existing immutable PR/path policy is actual shared code.
// The fake atomic no-wake offer is a required property, not a provider API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authorizePreview, selectOwnerPreview } from '../../.github/scripts/codespaces/authorize-codespaces-preview.mjs';
import { requireSourceDiff } from '../../.github/scripts/codespaces/verify-preview-source-tree.mjs';

const owner = { id: 271889561, login: 'im-tnyx' };
const repo = { id: 1475367706, full_name: 'im-tnyx/TK-Money', owner };
const head = 'a'.repeat(40), base = 'b'.repeat(40), mergeBase = 'c'.repeat(40);
const before = 'd'.repeat(40), blob = 'e'.repeat(40);
const branch = 'feat/fixture-preview';
// Synthetic workflow identifier and proposed path, not deployed configuration.
const signal = { workflow_id: 7001, path: '.github/workflows/tk-money-preview-push-signal.yml' };
const sha = value => typeof value === 'string' && /^[0-9a-f]{40}$/u.test(value);
const sameRepo = value => value?.id === repo.id && value.full_name === repo.full_name;
const sameOwner = value => value?.id === owner.id && value.login === owner.login;
const requireFixture = (ok, code) => { if (!ok) throw Error('E1_' + code); };
const clone = structuredClone;
const comparePath = 'compare/' + base + '...' + head + '?per_page=100';
const associationPath = 'commits/' + head + '/pulls?per_page=100';
const runPath = 'actions/runs/7002';

function fixture() {
  const run = { ...signal, id: 7002, event: 'push', status: 'completed', conclusion: 'success',
    run_attempt: 1, repository: repo, head_repository: repo, actor: owner,
    triggering_actor: owner, head_branch: branch, head_sha: head };
  const pr = { number: 97, state: 'open', user: owner, changed_files: 1,
    head: { sha: head, ref: branch, repo }, base: { sha: base, ref: 'main', repo } };
  const tree = '100644 blob ' + blob + '\tsrc/preview.ts\0';
  const f = {
    event: clone({ repository: repo, action: 'completed', workflow_run: run }),
    context: { event: 'workflow_run', ref: 'refs/heads/main', attempt: '1' },
    run: clone(run), pr: clone(pr),
    // Explicit completeness supplied by a hypothetical pagination adapter.
    // Not the shape of GitHub's raw associated-PR response.
    associations: { complete: true, pulls: [{ number: 97, state: 'open' }] },
    compare: { base_commit: { sha: base }, merge_base_commit: { sha: mergeBase },
      total_commits: 1, commits: [{ sha: head }], files: [{ filename: 'src/preview.ts', status: 'modified' }] },
    source: { diff: 'src/preview.ts\0', baseTree: tree, headTree: tree },
    machine: { state: 'Available', boot: 'fixture-boot-1', healthy: true, clean: true,
      dependenciesComplete: true, checkout: before, verified: true, pending: null,
      session: { number: 97, branch, generation: 'fixture-generation-1', boot: 'fixture-boot-1',
        head: before, base, mergeBase, pid: 1234, tunnel: 'synthetic-tunnel' } },
    transport: false, reads: [], effects: [], step: () => {}, onRead: () => {},
  };
  f.api = path => {
    f.reads.push(path);
    f.onRead(path, f);
    if (path === runPath) return clone(f.run);
    if (path === associationPath) return clone(f.associations);
    if (path === 'pulls/97') return clone(f.pr);
    if (path === comparePath) return clone(f.compare);
    assert.fail('Unexpected synthetic API route');
  };
  return f;
}

function requireSignal(run) {
  requireFixture(run?.id === 7002 && run.workflow_id === signal.workflow_id &&
    run.path === signal.path && run.event === 'push' && run.status === 'completed' &&
    run.conclusion === 'success' && run.run_attempt === 1 &&
    sameRepo(run.repository) && sameRepo(run.head_repository) &&
    sameOwner(run.actor) && sameOwner(run.triggering_actor) &&
    typeof run.head_branch === 'string' && run.head_branch !== '' && run.head_branch !== 'main' &&
    sha(run.head_sha), 'SIGNAL_DENIED');
}

function notification(f) {
  const { event, context, api } = f;
  requireFixture(context.event === 'workflow_run' && context.ref === 'refs/heads/main' &&
    context.attempt === '1' && event.action === 'completed' &&
    sameRepo(event.repository) && sameOwner(event.repository.owner), 'CONTEXT_DENIED');
  requireSignal(event.workflow_run);
  const run = api('actions/runs/' + event.workflow_run.id);
  requireSignal(run);
  requireFixture(run.head_sha === event.workflow_run.head_sha &&
    run.head_branch === event.workflow_run.head_branch, 'SIGNAL_MISMATCH');
  const associated = api('commits/' + run.head_sha + '/pulls?per_page=100');
  requireFixture(associated?.complete === true && Array.isArray(associated.pulls) &&
    associated.pulls.length <= 100 && associated.pulls.every(p =>
      Number.isSafeInteger(p?.number) && p.number > 0 && ['open', 'closed'].includes(p.state)),
  'ASSOCIATION_DENIED');
  const open = associated.pulls.filter(p => p.state === 'open');
  if (open.length === 0) return null;
  requireFixture(open.length === 1, 'AMBIGUOUS_PR');
  // Real existing policy validates immutable compare and current PR snapshot.
  // This is a read-only notification candidate, not activation authority.
  const selected = selectOwnerPreview(open[0].number, api);
  requireFixture(selected.head === run.head_sha && selected.captured.head.ref === run.head_branch,
    'STALE_NOTIFICATION');
  // Real existing path/tree predicate, fed synthetic records rather than
  // claiming these are verified Git objects. Full Git-object tests are separate.
  requireSourceDiff(f.source.diff, f.source.baseTree);
  requireSourceDiff(f.source.diff, f.source.headTree);
  return { number: selected.number, branch: selected.captured.head.ref,
    head: selected.head, base: selected.base, mergeBase: selected.mergeBase };
}

const sameTuple = (a, b) => a.head === b.head && a.base === b.base && a.mergeBase === b.mergeBase;
function active(f, selected, bound) {
  const m = f.machine, s = m.session;
  return Boolean(bound && s && m.state === 'Available' && m.boot === bound.boot &&
    m.healthy && m.clean && m.dependenciesComplete &&
    s.number === selected.number && s.branch === selected.branch &&
    s.number === bound.number && s.branch === bound.branch &&
    s.generation === bound.generation && s.boot === bound.boot &&
    s.pid === bound.pid && s.tunnel === bound.tunnel && sameTuple(s, bound));
}

function current(f, selected) {
  try {
    return selectOwnerPreview(selected.number, f.api, selected).captured.head.ref === selected.branch;
  } catch {
    return false;
  }
}

// Model the required atomic admission contract; there is no real provider
// implementation here. Ordinary SSH/CP must not be substituted for it.
function fakeNoWakeOffer(f, selected, bound) {
  if (!active(f, selected, bound)) return false;
  f.effects.push('connect');
  return true;
}

function refreshFixture(f) {
  const selected = notification(f);
  if (!selected) return 'no-pr';
  if (!f.transport) return 'transport-blocked';
  const bound = clone(f.machine.session);
  if (!active(f, selected, bound) || f.machine.checkout !== bound.head) return 'inactive';
  if (f.machine.pending) return 'interrupted';
  if (sameTuple(selected, bound)) return 'unchanged';

  f.step('before-offer', f);
  if (!fakeNoWakeOffer(f, selected, bound)) return 'inactive';
  f.step('before-journal', f);
  if (!active(f, selected, bound) || !current(f, selected) ||
      f.machine.pending || f.machine.checkout !== bound.head) return 'inactive';

  f.machine.pending = { generation: bound.generation, boot: bound.boot,
    before: bound.head, target: selected.head };
  f.effects.push('journal');
  f.step('after-journal', f);
  if (!active(f, selected, bound) || !current(f, selected) ||
      f.machine.checkout !== bound.head) return 'interrupted';

  f.machine.checkout = selected.head;
  f.effects.push('import');
  f.step('after-import', f);
  if (!active(f, selected, bound) || !current(f, selected) ||
      f.machine.checkout !== selected.head) return 'interrupted';

  f.effects.push('verify');
  f.step('after-verify', f);
  if (!active(f, selected, bound) || !current(f, selected) ||
      !f.machine.verified || f.machine.checkout !== selected.head) return 'interrupted';
  f.machine.session = { ...bound, ...selected };
  f.effects.push('ack');
  f.machine.pending = null;
  return 'refreshed';
}

test('E1 valid signal is notification only while no-wake transport is unverified', () => {
  const f = fixture(), initial = clone(f.machine);
  assert.equal(refreshFixture(f), 'transport-blocked');
  assert.deepEqual(f.reads, [runPath, associationPath, 'pulls/97', comparePath, 'pulls/97']);
  assert.deepEqual(f.effects, []);
  assert.deepEqual(f.machine, initial);
  // The actual production dispatcher continues to reject automatic events.
  assert.throws(() => authorizePreview(f.event, f.context,
    () => assert.fail('production auto event must not read API')), /Manual preview request denied/);
});

test('E1 rejects foreign, rerun, unsuccessful and spoofed push evidence', () => {
  const mutations = [
    f => { f.context.ref = 'refs/heads/other'; },
    f => { f.context.attempt = '2'; },
    f => { f.context.event = 'pull_request_target'; },
    f => { f.event.action = 'requested'; },
    f => { f.event.repository.id++; },
    f => { f.run.workflow_id++; },
    f => { f.run.path = '.github/workflows/other.yml'; },
    f => { f.run.event = 'workflow_dispatch'; },
    f => { f.run.status = 'in_progress'; },
    f => { f.run.conclusion = 'failure'; },
    f => { f.run.run_attempt = 2; },
    f => { f.run.head_repository.id++; },
    f => { f.run.actor.id++; },
    f => { f.run.triggering_actor.login = 'other'; },
    f => { f.event.workflow_run.head_sha = before; },
    f => { f.event.workflow_run.head_branch = 'feat/other'; },
    f => { f.event.workflow_run.head_branch = 'main'; },
  ];
  for (const mutate of mutations) {
    const f = fixture();
    f.transport = true;
    mutate(f);
    assert.throws(() => refreshFixture(f), /E1_/);
    assert.ok(f.reads.every(path => path === runPath), 'invalid event cannot reach PR reads');
    assert.deepEqual(f.effects, []);
  }
});

test('E1 rejects ambiguous, stale, moved, closed and unsafe source candidates', () => {
  const mutations = [
    f => { f.associations.complete = false; },
    f => { f.associations.pulls.push({ number: 98, state: 'open' }); },
    f => { f.associations.pulls.push({ number: 97, state: 'open' }); },
    f => { f.pr.head.ref = 'feat/other'; },
    f => { f.pr.user.id++; },
    f => { f.pr.state = 'closed'; },
    f => { f.pr.head.sha = before; f.compare.commits[0].sha = before; },
    f => { f.onRead = path => { if (path === comparePath) f.pr.base.sha = before; }; },
    f => { f.compare.files[0].filename = 'src/nested/.babelrc.cjs'; },
    f => { f.compare.files[0].filename = 'src/nested/package.json'; },
    f => { Object.assign(f.compare.files[0], { status: 'renamed', previous_filename: 'package.json' }); },
    f => { f.source.headTree += '100644 blob ' + blob + '\tsrc/nested/.babelrc.cjs\0'; },
    f => { f.source.baseTree += '120000 blob ' + blob + '\tsrc/link\0'; },
  ];
  for (const mutate of mutations) {
    const f = fixture();
    f.transport = true;
    mutate(f);
    assert.throws(() => refreshFixture(f));
    assert.deepEqual(f.effects, []);
  }
  const f = fixture();
  f.associations.pulls = [{ number: 97, state: 'closed' }];
  assert.equal(refreshFixture(f), 'no-pr');
  assert.deepEqual(f.effects, []);
});

test('E1 hypothetical running-only refresh preserves selected generation, PID and tunnel', () => {
  const f = fixture(), old = clone(f.machine.session);
  f.transport = true;
  assert.equal(refreshFixture(f), 'refreshed');
  assert.deepEqual(f.effects, ['connect', 'journal', 'import', 'verify', 'ack']);
  assert.deepEqual(f.machine.session, { ...old, head });
  assert.equal(f.machine.checkout, head);
  assert.equal(f.machine.pending, null);
});

test('E1 stopped, stopping, inactive, wrong-boot and unhealthy sessions have no transport effects', () => {
  const mutations = [
    f => { f.machine.state = 'Shutdown'; },
    f => { f.machine.state = 'ShuttingDown'; },
    f => { f.machine.state = 'Starting'; },
    f => { f.machine.session = null; },
    f => { f.machine.boot = 'fixture-new-boot'; },
    f => { f.machine.session.number = 98; },
    f => { f.machine.session.branch = 'feat/other'; },
    f => { f.machine.healthy = false; },
    f => { f.machine.clean = false; },
    f => { f.machine.dependenciesComplete = false; },
    f => { f.machine.checkout = blob; },
  ];
  for (const mutate of mutations) {
    const f = fixture();
    f.transport = true;
    mutate(f);
    const initial = clone(f.machine);
    assert.equal(refreshFixture(f), 'inactive');
    assert.deepEqual(f.effects, []);
    assert.deepEqual(f.machine, initial);
  }
});

test('E1 duplicate healthy head is a no-op and existing interrupted journal blocks refresh', () => {
  const f = fixture();
  f.transport = true;
  f.machine.session.head = f.machine.checkout = head;
  assert.equal(refreshFixture(f), 'unchanged');
  assert.deepEqual(f.effects, []);
  f.machine.pending = { generation: f.machine.session.generation };
  assert.equal(refreshFixture(f), 'interrupted');
  assert.deepEqual(f.effects, []);
  assert.notEqual(f.machine.pending, null);
});

test('E1 Available snapshot followed by shutdown cannot use a waking transport', () => {
  const f = fixture();
  f.transport = true;
  f.step = stage => { if (stage === 'before-offer') f.machine.state = 'Shutdown'; };
  assert.equal(refreshFixture(f), 'inactive');
  assert.deepEqual(f.effects, []);
  assert.equal(f.machine.state, 'Shutdown');
  // Counterexample from inspected gh connection-readiness implementation:
  // a stale Available snapshot does not constrain a later connection retry.
  // This is a model of the source, never an actual start request.
  const snapshot = 'Available';
  const laterState = 'Shutdown';
  const legacyWouldRequestStart = snapshot === 'Available' && laterState === 'Shutdown';
  assert.equal(legacyWouldRequestStart, true);
});

test('E1 Stop at every modeled phase denies stale acknowledgement and preserves interrupted journal', () => {
  const cases = [
    ['before-offer', 'inactive', []],
    ['before-journal', 'inactive', ['connect']],
    ['after-journal', 'interrupted', ['connect', 'journal']],
    ['after-import', 'interrupted', ['connect', 'journal', 'import']],
    ['after-verify', 'interrupted', ['connect', 'journal', 'import', 'verify']],
  ];
  for (const [phase, outcome, effects] of cases) {
    const f = fixture(), initial = clone(f.machine.session);
    f.transport = true;
    f.step = stage => { if (stage === phase) f.machine.state = 'Shutdown'; };
    assert.equal(refreshFixture(f), outcome);
    assert.deepEqual(f.effects, effects);
    assert.equal(f.machine.state, 'Shutdown');
    assert.deepEqual(f.machine.session, initial);
    assert.equal(Boolean(f.machine.pending), effects.includes('journal'));
    // No retry, cleanup connection, re-arm or new start after shutdown.
    const observed = clone(f.effects);
    assert.equal(refreshFixture(f), 'inactive');
    assert.deepEqual(f.effects, observed);
  }
});

test('E1 manual generation switch or new boot during refresh cannot re-arm the old selection', () => {
  for (const phase of ['before-offer', 'before-journal', 'after-journal', 'after-import', 'after-verify']) {
    for (const switchBoot of [true, false]) {
      const f = fixture();
      f.transport = true;
      f.step = stage => {
        if (stage === phase) {
          f.machine.session.generation = 'fixture-generation-2';
          if (switchBoot) f.machine.boot = f.machine.session.boot = 'fixture-boot-2';
        }
      };
      const interrupted = phase.startsWith('after-');
      assert.equal(refreshFixture(f), interrupted ? 'interrupted' : 'inactive');
      assert.equal(f.machine.session.generation, 'fixture-generation-2');
      assert.ok(!f.effects.includes('ack'));
      assert.equal(Boolean(f.machine.pending), interrupted);
    }
  }
});

test('E1 late PR close, head/base movement or verification failure denies successful refresh', () => {
  for (const phase of ['before-journal', 'after-journal', 'after-import', 'after-verify']) {
    for (const mutate of [
      f => { f.pr.state = 'closed'; },
      f => { f.pr.head.sha = blob; },
      f => { f.pr.base.sha = blob; },
      f => { f.pr.head.ref = 'feat/other'; },
    ]) {
      const f = fixture();
      f.transport = true;
      f.step = stage => { if (stage === phase) mutate(f); };
      assert.equal(refreshFixture(f), phase === 'before-journal' ? 'inactive' : 'interrupted');
      assert.ok(!f.effects.includes('ack'));
      assert.equal(Boolean(f.machine.pending), phase !== 'before-journal');
    }
  }
  const f = fixture();
  f.transport = true;
  f.machine.verified = false;
  assert.equal(refreshFixture(f), 'interrupted');
  assert.notEqual(f.machine.pending, null);
  assert.ok(!f.effects.includes('ack'));
});
