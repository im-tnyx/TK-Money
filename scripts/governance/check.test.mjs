import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync, chmodSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { placeTaskTemplate, audit, checkDocs, checkSnapshot, checkProjectReconciliations, gitReader } from './check.mjs';

const cli = fileURLToPath(new URL('./check.mjs', import.meta.url));
const A = 'a'.repeat(40), B = 'b'.repeat(40), D = 'd'.repeat(40);
let dir, git, main, headA, headB, input, baseSnapshot;
const run = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
function put(path, content) {
  const file = join(dir, path);
  mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, content);
}
function commit(message, executable) {
  run('add', '.');
  if (executable) run('update-index', '--chmod=+x', '--', executable);
  run('commit', '-qm', message);
  return run('rev-parse', 'HEAD');
}
const codes = report => report.issues.map(x => x.code);
const mutated = fn => { const s = structuredClone(baseSnapshot); fn(s); return checkSnapshot(git, s); };
const finding = (fn, code) => assert.ok(codes(mutated(fn)).includes(code), `expected ${code}`);
const cliRun = (...args) => spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8' });
const transition = (to, evidence = {}, extra = {}) => ({ taskId: 'task-a', from: 'In Progress', to,
  projectSync: 'PENDING_SYNC', applied: false, evidence: { source: 'synthetic receipt', disposition: 'open', ...evidence }, ...extra });
const ready = { scopeApproved: true, prerequisitesChecked: true, acceptanceDefined: true, implementationStarted: true };

const projectRecord = () => ({
  taskId: 'task-a', resource: { kind: 'pr', key: 'https://github.com/im-tnyx/TK-Money/pull/45' },
  discovery: { activeComplete: true, archivedComplete: true, creationPlanned: false,
    matches: [{ resourceKey: 'https://github.com/im-tnyx/TK-Money/pull/45', itemAlias: 'PR 45 tracking item', archived: false }] },
  lifecycle: { from: 'In Review', to: 'In Review', reviewHead: A, reviewableCandidate: true },
  fields: { risk: 'Medium', approval: 'Pending', evidence: 'Local verified' },
  sync: { state: 'SYNCED', desired: { Status: 'In Review', Risk: 'Medium' },
    observed: { Status: 'In Review', Risk: 'Medium' }, pendingFields: [],
    latestAttemptAt: '2026-12-23T10:00:00Z', latestAttemptResult: 'SUCCESS',
    readBackAt: '2026-12-23T10:01:00Z', lastSuccessfulAt: '2026-12-23T10:01:00Z' },
  publicReceipt: 'PR 45 tracking item; fields compared after read-back',
  externalVerification: 'REPORTED',
});
const projectFinding = (change, code) => {
  const record = projectRecord(); change(record);
  assert.ok(codes({ issues: checkProjectReconciliations([record]) }).includes(code), code);
};

function putGovernance() {
  put('AGENTS.md', `## Start or resume a task
## Git and publication
[context](.ai/README.md) [router](.ai/current.md) [workflow](.ai/core/workflow.md)
[task](.ai/tasks/TEMPLATE.md) [security](SECURITY.md)`);
  put('.ai/current.md', '# Current task\n[workflow](core/workflow.md) [A](tasks/a.md#task-a) [B](tasks/b.md)\n');
  put('.ai/README.md', '# TK Money AI context\n[root](../AGENTS.md) [router](current.md) [guide](core/workflow.md) [template](tasks/TEMPLATE.md)');
  put('.ai/core/workflow.md', `### Startup discovery and checkpoint sync
### Transfer acceptance evidence
### Status and required-check mapping
## Merge authorization
[root](../../AGENTS.md) [template](../tasks/TEMPLATE.md)`);
  put('README.md', '## Project vision');
  put('SECURITY.md', '## Report a vulnerability');
  put('.ai/core/finance.md', '# Finance rules');
  put('.github/REVIEW_GUIDE.md', '## Pre-PR owner confirmation\n## Pre-merge owner confirmation');
  put('.github/PROJECTS.md', '## Status mapping\n## Tracking and checkpoints');
  put('.github/POST-MERGE-SYNC.md', '## Non-merge completion');
  put('.github/PULL_REQUEST_TEMPLATE.md', '## Purpose and scope\n## Validation\n## Review and merge');
  put('docs/commit-attribution-guard.md', '## Changes to protected files');
  put('scripts/governance/README.md', '## Assignment snapshot (version 2)\n## Results and trust boundary');
  put('src/data/AGENTS.md', '# Data boundary instructions');
  put('src/features/AGENTS.md', '# Feature implementation instructions');
  put('src/shared/AGENTS.md', '# Shared UI and preference instructions');
  put('.ai/tasks/TEMPLATE.md', `# Brief
[workflow](../core/workflow.md) [review](../../.github/REVIEW_GUIDE.md) [delivery](../../.github/POST-MERGE-SYNC.md)
| Field | Value |
| --- | --- |
| Task phase | Blocked / Ready |
| Objective | Outcome |
| Task / assignment ID | Identifiers |
| Planning / review agent | Reviewer |
| Current implementation agent / coordinator | Owner |
| Previous agent / handoff state | Released |
| Previous agent work | Prior |
| Current agent work | Prepared |
| Pending work / next action | Review |
| Context / Development / Publication / Security | State |
| Approval evidence | Owner instruction |
| Branch / base SHA / observed HEAD | Exact revisions |
| Last commit agent / SHA | Revision |
| PR / canonical tracker | URL |
| Checkpoint publication sync | Status |
| PR creation decision | Existing |
| Project status / metadata | Status |
| Project sync | PENDING_SYNC |
## Required context
## Scope and decisions
- Acceptance criteria
## Current checkpoint
| Agent / session | Contribution / completed work | State | Commit / evidence |
| --- | --- | --- | --- |
| Agent | Work | State | Evidence |
## Validation and review
| Criterion / check | Actual outcome | Tested SHA / environment | Evidence or gap |
| --- | --- | --- | --- |
| Check | Outcome | SHA | Evidence |
## Handoff`);
}

before(() => {
  dir = mkdtempSync(join(tmpdir(), 'governance-fixture-'));
  run('init', '-q', '-b', 'main'); run('config', 'user.name', 'Fixture Runner');
  run('config', 'user.email', 'fixture@example.invalid'); run('config', 'commit.gpgsign', 'false');
  putGovernance();
  put('.ai/tasks/a.md', '# Task A\n'); put('.ai/tasks/b.md', '# Task B\n');
  put('docs/space name.md', '# Same\n## Same\n<a id="custom"></a>\n');
  put('src/[id].ts', '// fixture\n');
  put('src/a/item.txt', 'a0\n'); put('src/ab/item.txt', 'ab0\n');
  put('package-lock.json', '{}\n');
  // The checker consumes Git objects. A Windows runner can store the exact
  // symlink blob in this disposable index without host symlink privileges.
  if (process.platform === 'win32') {
    run('config', 'core.symlinks', 'false');
    put('docs/symbolic.md', '/outside-repository');
    const blob = run('hash-object', '-w', '--no-filters', 'docs/symbolic.md');
    run('update-index', '--add', '--cacheinfo', '120000', blob, 'docs/symbolic.md');
  } else {
    symlinkSync('/outside-repository', join(dir, 'docs', 'symbolic.md'));
  }
  main = commit('fixture base');
  assert.match(run('ls-tree', main, '--', 'docs/symbolic.md'), /^120000 blob /);
  assert.equal(run('show', main + ':docs/symbolic.md'), '/outside-repository');
  run('update-ref', 'refs/remotes/origin/main', main);
  run('switch', '-qc', 'slice-a'); put('.ai/tasks/a.md', '# Task A\nCheckpoint A\n'); headA = commit('fixture a');
  run('update-ref', 'refs/remotes/origin/slice-a', headA);
  run('switch', '-q', 'main'); run('switch', '-qc', 'slice-b'); put('.ai/tasks/b.md', '# Task B\nCheckpoint B\n'); headB = commit('fixture b');
  run('update-ref', 'refs/remotes/origin/slice-b', headB); run('switch', '-q', 'main');
  git = gitReader(dir);
  const assignment = (suffix, head, branch, writePath) => ({ taskId: `task-${suffix}`, assignmentId: `session-${suffix}`, owner: `writer-${suffix}`,
    mode: 'write', state: 'Active', branch, head, base: main, brief: `.ai/tasks/${suffix}.md`,
    briefBlob: git.tree(head).get(`.ai/tasks/${suffix}.md`).sha, approvalEvidence: 'synthetic scope receipt',
    allowedPaths: [writePath, `.ai/tasks/${suffix}.md`], deliveryPaths: ['src/', `.ai/tasks/${suffix}.md`],
    assignmentBase: main, assignmentBaseEvidence: 'synthetic initial head',
    ownership: { kind: 'initial', evidence: 'synthetic assignment', workspace: 'clear', workspaceEvidence: 'isolated fixture' },
    outcome: 'REVIEW', acceptanceVerified: false,
    validationPolicyEvidence: 'synthetic policy receipt', requiredChecks: ['fixture'], checks: [{ name: 'fixture', result: 'PASS', head, base: main, evidence: 'synthetic check receipt' }] });
  baseSnapshot = { version: 2, main, source: 'synthetic coordinator inventory', inventoryComplete: true,
    coordination: { coordinator: 'fixture coordinator', evidence: 'synthetic complete inventory', shared: [] },
    assignments: [assignment('a', headA, 'slice-a', 'src/a/'), assignment('b', headB, 'slice-b', 'src/b/')], transitions: [] };
  input = join(dir, '.git', 'snapshot.json'); writeFileSync(input, JSON.stringify(baseSnapshot));
});
after(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

test('clean local objects and complete supplied snapshot', () => {
  const r = audit(git, { ref: main, snapshot: baseSnapshot });
  assert.equal(r.status, 'PASS'); assert.equal(r.assignments, 2); assert.equal(r.docs, 19);
  assert.equal(r.links, 20); assert.equal(r.anchors, 1); assert.deepEqual(r.issues, []);
});
test('docs-only explicitly omits snapshot validation', () => {
  const r = audit(git, { ref: main, docsOnly: true }); assert.equal(r.status, 'PASS'); assert.equal(r.assignments, null);
});
test('incomplete inventory cannot produce full PASS', () => {
  const s = structuredClone(baseSnapshot); s.inventoryComplete = false;
  assert.equal(audit(git, { ref: main, snapshot: s }).status, 'INCOMPLETE');
});
test('missing or malformed snapshot fails', () => {
  assert.ok(codes(checkSnapshot(git, undefined)).includes('INVALID_SNAPSHOT'));
  finding(s => { s.version = 1; }, 'INVALID_SNAPSHOT');
});
test('missing task record at assignment HEAD', () => finding(s => {
  s.assignments[0].brief = '.ai/tasks/missing.md'; s.assignments[0].allowedPaths.push(s.assignments[0].brief);
}, 'MISSING_TASK_RECORD'));
test('stale task blob detected independently from HEAD', () => finding(s => { s.assignments[0].briefBlob = A; }, 'BRIEF_BLOB_MISMATCH'));
test('duplicate task and assignment identities', () => {
  const r = mutated(s => { s.assignments[1].taskId = s.assignments[0].taskId; s.assignments[1].assignmentId = s.assignments[0].assignmentId; });
  assert.ok(codes(r).includes('DUPLICATE_TASK')); assert.ok(codes(r).includes('DUPLICATE_ASSIGNMENT'));
});
test('same branch has multiple writers even with disjoint paths', () => finding(s => { s.assignments[1].branch = 'slice-a'; }, 'MULTIPLE_BRANCH_WRITERS'));
test('parent and child scopes overlap, including blocked reservations', () => finding(s => {
  s.assignments[0].allowedPaths[0] = 'src/'; s.assignments[0].state = 'Blocked'; s.assignments[0].outcome = 'BLOCKED';
}, 'OVERLAPPING_WRITE_SCOPE'));
test('similarly prefixed directory names do not overlap', () => {
  assert.deepEqual(mutated(s => { s.assignments[1].allowedPaths[0] = 'src/ab/'; }).issues, []);
});
test('read-only assignment may not claim write scope', () => {
  finding(s => { s.assignments[1].mode = 'read-only'; }, 'INVALID_WRITE_SCOPE');
  assert.deepEqual(mutated(s => { s.assignments[1].mode = 'read-only'; s.assignments[1].allowedPaths = []; }).issues, []);
});
test('write paths are literal repository paths, not traversal or glob', () => {
  for (const p of ['../outside', '/tmp/x', 'src//a', 'src/../a', 'src/*', 'src/?.ts', 'src\\x']) {
    finding(s => { s.assignments[0].allowedPaths[0] = p; }, 'INVALID_ASSIGNMENT');
  }
  assert.deepEqual(mutated(s => { s.assignments[0].allowedPaths[0] = 'src/[id].ts'; }).issues, []);
});
test('writer scope must include its brief and cannot target main', () => {
  finding(s => { s.assignments[0].allowedPaths.pop(); }, 'INVALID_WRITE_SCOPE');
  finding(s => { s.assignments[0].branch = 'main'; }, 'INVALID_WRITE_SCOPE');
});
// Candidate commits exist only in this disposable repository. Restore the tracking ref after each check.
function candidate(parent, edit, executable) {
  run('switch', '-q', '--detach', parent);
  try { edit(); return commit('synthetic scope candidate', executable); }
  finally { run('switch', '-q', 'main'); }
}
function inspectCandidate(head, edit = () => {}) {
  const s = structuredClone(baseSnapshot), a = s.assignments[0];
  a.head = head; a.briefBlob = git.tree(head).get(a.brief).sha; a.checks[0].head = head;
  edit(s, a);
  run('update-ref', 'refs/remotes/origin/slice-a', head, headA);
  try { return checkSnapshot(gitReader(dir), s); }
  finally { run('update-ref', 'refs/remotes/origin/slice-a', headA, head); }
}
const pathsFor = (report, code) => report.issues.filter(x => x.code === code).map(x => x.path).sort();
test('actual net committed additions and component-prefix escapes are detected', () => {
  const h = candidate(headA, () => { put('outside.txt', 'x'); put('src/ab/escape.txt', 'x'); put('src/a/inside space.txt', 'x'); });
  const r = inspectCandidate(h);
  assert.deepEqual(pathsFor(r, 'OUTSIDE_DELIVERY_SCOPE'), ['outside.txt']);
  assert.deepEqual(pathsFor(r, 'OUTSIDE_ASSIGNMENT_SCOPE'), ['outside.txt', 'src/ab/escape.txt']);
});
test('actual deletion, mode change and both rename endpoints are checked', () => {
  const h = candidate(headA, () => {
    renameSync(join(dir, 'src/a/item.txt'), join(dir, 'src/a/renamed.txt'));
    rmSync(join(dir, 'src/ab/item.txt'));
    if (process.platform !== 'win32') chmodSync(join(dir, 'src/[id].ts'), 0o755);
  }, process.platform === 'win32' ? 'src/[id].ts' : undefined);
  assert.equal(git.tree(h).get('src/[id].ts').mode, '100755');
  const r = inspectCandidate(h, (s, a) => { a.allowedPaths = ['src/a/renamed.txt', a.brief]; });
  assert.deepEqual(pathsFor(r, 'OUTSIDE_ASSIGNMENT_SCOPE'), ['src/[id].ts', 'src/a/item.txt', 'src/ab/item.txt']);
  assert.deepEqual(git.changedPaths(main, h).sort(), ['.ai/tasks/a.md', 'src/[id].ts', 'src/a/item.txt', 'src/a/renamed.txt', 'src/ab/item.txt']);
});
// Materialize the exact invalid Git name without asking Win32 to create an
// illegal filename. Leave every other entry in the disposable parent intact.
function windowsPathCandidate(name) {
  const input = (args, bytes) => execFileSync('git', args, { cwd: dir, input: bytes, encoding: 'utf8' }).trim();
  const blob = input(['hash-object', '-w', '--stdin'], 'x');
  const tree = (path, replace, entry) => {
    const rows = run('ls-tree', '-z', headA + ':' + path).split('\0').filter(Boolean)
      .filter(row => !replace || !row.endsWith('\t' + replace)).map(row => Buffer.from(row + '\0'));
    return input(['mktree', '-z'], Buffer.concat([...rows, entry, Buffer.from([0])]));
  };
  const sub = tree('src/a', null, Buffer.concat([Buffer.from('100644 blob ' + blob + '\t'), name]));
  const src = tree('src', 'a', Buffer.from('040000 tree ' + sub + '\ta'));
  const root = tree('', 'src', Buffer.from('040000 tree ' + src + '\tsrc'));
  const h = run('commit-tree', root, '-p', headA, '-m', 'synthetic path fixture');
  const changed = execFileSync('git', ['diff', '--name-only', '-z', headA, h], { cwd: dir });
  assert.deepEqual(changed, Buffer.concat([Buffer.from('src/a/'), name, Buffer.from([0])]));
  return h;
}

test('invalid changed path is rejected even under an allowed directory', () => {
  const h = process.platform === 'win32' ? windowsPathCandidate(Buffer.from('line\nbreak.txt')) :
    candidate(headA, () => put('src/a/line\nbreak.txt', 'x'));
  assert.ok(codes(inspectCandidate(h)).includes('INVALID_CHANGED_PATH'));
});
test('non-UTF8 Git paths fail closed rather than matching replacement characters', () => {
  const h = process.platform === 'win32' ? windowsPathCandidate(Buffer.from([0xff])) :
    candidate(headA, () => writeFileSync(Buffer.concat([Buffer.from(join(dir, 'src/a') + '/'), Buffer.from([0xff])]), 'x'));
  assert.ok(codes(inspectCandidate(h)).includes('DIFF_EVIDENCE_UNAVAILABLE'));
});
test('unavailable diff evidence fails closed', () => {
  assert.ok(codes(checkSnapshot({ ...git, changedPaths: () => { throw new Error('missing object'); } }, baseSnapshot)).includes('DIFF_EVIDENCE_UNAVAILABLE'));
});
test('current assignment baseline permits earlier authorized delivery changes', () => {
  const earlier = candidate(headA, () => put('src/ab/older.txt', 'prior authorized work'));
  const h = candidate(earlier, () => put('src/a/new.txt', 'current work'));
  const r = inspectCandidate(h, (s, a) => { a.assignmentBase = earlier; a.assignmentBaseEvidence = 'prior reviewed checkpoint'; });
  assert.deepEqual(r.issues, []);
  assert.ok(codes(inspectCandidate(h)).includes('OUTSIDE_ASSIGNMENT_SCOPE'));
});
test('assignment baseline cannot hide an out-of-delivery path', () => {
  const h = candidate(headA, () => put('outside.txt', 'x'));
  const r = inspectCandidate(h, (s, a) => { a.assignmentBase = h; });
  assert.deepEqual(pathsFor(r, 'OUTSIDE_DELIVERY_SCOPE'), ['outside.txt']);
  assert.deepEqual(pathsFor(r, 'OUTSIDE_ASSIGNMENT_SCOPE'), []);
});
test('writer needs a revision-bound baseline, delivery scope and ownership evidence', () => {
  for (const key of ['assignmentBase', 'assignmentBaseEvidence', 'deliveryPaths', 'ownership']) {
    finding(s => { delete s.assignments[0][key]; }, 'INVALID_WRITER_EVIDENCE');
  }
  finding(s => { s.assignments[0].assignmentBase = headB; }, 'INVALID_ASSIGNMENT_BASE');
  finding(s => { s.assignments[0].deliveryPaths = ['src/a/']; }, 'WRITE_SCOPE_OUTSIDE_DELIVERY');
});
test('shared router, package files and CI require designated coordinator reservations', () => {
  for (const path of ['.ai/current.md', 'package.json', 'package-lock.json', '.github/workflows']) {
    const change = s => { const a = s.assignments[0]; a.allowedPaths.push(path); a.deliveryPaths.push(path); };
    finding(change, 'MISSING_SHARED_RESERVATION');
    assert.deepEqual(mutated(s => { change(s); s.coordination.shared.push({ path, assignmentId: 'session-a', evidence: 'fixture coordinator decision' }); }).issues, []);
  }
});
test('shared reservations must be exclusive and match a current writer', () => {
  const row = { path: 'src/a', assignmentId: 'session-a', evidence: 'fixture' };
  finding(s => { s.coordination.shared.push(row, row); }, 'OVERLAPPING_SHARED_RESERVATION');
  finding(s => { s.coordination.shared.push({ ...row, assignmentId: 'absent' }); }, 'ORPHAN_SHARED_RESERVATION');
  finding(s => { s.coordination.shared.push({ ...row, assignmentId: 'session-b' }); }, 'SHARED_WRITER_CONFLICT');
});
test('overlapping cumulative delivery diffs are distinct from current writer overlap', () => {
  const h = candidate(headA, () => put('.ai/tasks/b.md', '# Task B\nEarlier branch-local update\n'));
  const r = inspectCandidate(h, (s, a) => { a.assignmentBase = h; a.deliveryPaths.push('.ai/tasks/b.md'); });
  assert.deepEqual(pathsFor(r, 'DELIVERY_PATH_OVERLAP'), ['.ai/tasks/b.md']);
  assert.ok(!codes(r).includes('OVERLAPPING_WRITE_SCOPE'));
});
test('cumulative file-directory collisions are reported across delivery trees', () => {
  const a = candidate(headA, () => put('src/new/child.txt', 'directory side'));
  const b = candidate(headB, () => put('src/new', 'file side'));
  run('update-ref', 'refs/remotes/origin/slice-b', b, headB);
  try {
    const r = inspectCandidate(a, (s, x) => {
      x.assignmentBase = a;
      const y = s.assignments[1]; y.head = b; y.assignmentBase = b;
      y.briefBlob = git.tree(b).get(y.brief).sha; y.checks[0].head = b;
    });
    assert.deepEqual(pathsFor(r, 'DELIVERY_PREFIX_CONFLICT'), ['src/new/child.txt']);
    assert.ok(!codes(r).includes('OVERLAPPING_WRITE_SCOPE'));
  } finally { run('update-ref', 'refs/remotes/origin/slice-b', headB, b); }
});
test('unreconciled workspace cannot claim an active writer', () => {
  for (const workspace of ['unknown', 'conflict']) {
    finding(s => { s.assignments[0].ownership.workspace = workspace; }, 'UNRESOLVED_WRITER_STATE');
    assert.deepEqual(mutated(s => { const a = s.assignments[0]; a.ownership.workspace = workspace; a.state = 'Blocked'; a.outcome = 'BLOCKED'; }).issues, []);
  }
});
test('transfer requires prior release or owner replacement and no current old assignment', () => {
  const transfer = s => { const a = s.assignments[0]; a.ownership.kind = 'transfer'; a.ownership.previous = { assignmentId: 'old-session', owner: 'old writer', disposition: 'Replaced', evidence: 'fixture owner decision' }; };
  assert.deepEqual(mutated(transfer).issues, []);
  finding(s => { transfer(s); s.assignments[0].ownership.previous.disposition = 'Unknown'; }, 'INVALID_WRITER_EVIDENCE');
  finding(s => { transfer(s); s.assignments[0].ownership.previous.assignmentId = 'session-b'; }, 'PREVIOUS_ASSIGNMENT_STILL_PRESENT');
  finding(s => { transfer(s); s.assignments[0].ownership.previous.assignmentId = 'session-a'; }, 'INVALID_TRANSFER');
});
test('stale expected-head non-force compare and swap preserves the winner', () => {
  const h = candidate(headA, () => put('src/a/item.txt', 'winner'));
  run('update-ref', 'refs/remotes/origin/slice-a', h, headA);
  try {
    assert.throws(() => run('update-ref', 'refs/remotes/origin/slice-a', headA, headA));
    assert.equal(run('rev-parse', 'refs/remotes/origin/slice-a'), h);
  } finally { run('update-ref', 'refs/remotes/origin/slice-a', headA, h); }
});
test('stale HEAD and missing local tracking ref are distinct', () => {
  finding(s => { s.assignments[0].head = main; }, 'STALE_HEAD');
  finding(s => { s.assignments[0].branch = 'absent'; }, 'BRANCH_REF_UNAVAILABLE');
});
test('ref movement during the audit is detected', () => {
  let reads = 0;
  const changing = { ...git, resolve: ref => ref === 'refs/remotes/origin/slice-a' && ++reads > 1 ? main : git.resolve(ref) };
  assert.ok(codes(checkSnapshot(changing, baseSnapshot)).includes('REF_MOVED'));
});
test('stale main and invalid branch ancestry', () => {
  finding(s => { s.main = headA; }, 'STALE_MAIN');
  finding(s => { s.assignments[0].base = headB; }, 'INVALID_BASE_ANCESTRY');
});
test('check head and base must match current assignment', () => {
  finding(s => { s.assignments[0].checks[0].head = main; }, 'STALE_VALIDATION');
  finding(s => { s.assignments[0].checks[0].base = headB; }, 'STALE_VALIDATION');
});
test('required check must be represented and unique', () => {
  finding(s => { s.assignments[0].checks = []; }, 'MISSING_REQUIRED_CHECK');
  finding(s => { s.assignments[0].checks.push(s.assignments[0].checks[0]); }, 'DUPLICATE_CHECK');
  finding(s => { s.assignments[0].requiredChecks.push('fixture'); }, 'DUPLICATE_REQUIRED_CHECK');
});
test('empty required-check inventory needs explicit rationale', () => {
  finding(s => { s.assignments[0].requiredChecks = []; }, 'INVALID_ASSIGNMENT');
  assert.deepEqual(mutated(s => { s.assignments[0].requiredChecks = []; s.assignments[0].noRequiredChecksReason = 'synthetic non-merge inspection'; }).issues, []);
});
test('failed or unavailable required gates cannot be REVIEW or PARTIAL', () => {
  for (const result of ['FAIL', 'UNAVAILABLE', 'SKIPPED', 'N/A']) finding(s => { s.assignments[0].checks[0].result = result; }, 'MISLEADING_OUTCOME');
  finding(s => { s.assignments[0].outcome = 'PARTIAL'; s.assignments[0].checks[0].result = 'PENDING'; }, 'MISLEADING_OUTCOME');
  assert.deepEqual(mutated(s => { s.assignments[0].outcome = 'BLOCKED'; s.assignments[0].checks[0].result = 'FAIL'; }).issues, []);
});
test('required NOT_RUN is BLOCKED, not pending review', () => {
  for (const outcome of ['REVIEW', 'PARTIAL', 'PASS']) {
    finding(s => { s.assignments[0].outcome = outcome; s.assignments[0].checks[0].result = 'NOT_RUN'; }, 'MISLEADING_OUTCOME');
  }
  assert.deepEqual(mutated(s => { s.assignments[0].outcome = 'BLOCKED'; s.assignments[0].checks[0].result = 'NOT_RUN'; }).issues, []);
});
test('known pending required check can await review but cannot be partial or pass', () => {
  assert.deepEqual(mutated(s => { s.assignments[0].checks[0].result = 'PENDING'; }).issues, []);
  for (const outcome of ['PARTIAL', 'PASS']) {
    finding(s => { s.assignments[0].outcome = outcome; s.assignments[0].acceptanceVerified = true; s.assignments[0].checks[0].result = 'PENDING'; }, outcome === 'PASS' ? 'UNSUPPORTED_PASS' : 'MISLEADING_OUTCOME');
  }
});
test('supplemental NOT_RUN remains explicit without blocking required-check success', () => {
  assert.deepEqual(mutated(s => {
    const a = s.assignments[0]; a.outcome = 'PARTIAL';
    a.checks.push({ ...a.checks[0], name: 'optional', result: 'NOT_RUN' });
  }).issues, []);
});
test('PASS needs acceptance and required checks', () => {
  finding(s => { s.assignments[0].outcome = 'PASS'; }, 'UNSUPPORTED_PASS');
  finding(s => { s.assignments[0].outcome = 'PASS'; s.assignments[0].acceptanceVerified = true; s.assignments[0].checks[0].result = 'PENDING'; }, 'UNSUPPORTED_PASS');
  assert.deepEqual(mutated(s => { s.assignments[0].outcome = 'PASS'; s.assignments[0].acceptanceVerified = true; }).issues, []);
});
test('lifecycle status and duplicate transition validation', () => {
  finding(s => { s.transitions.push(transition('Unknown')); }, 'INVALID_TRANSITION');
  finding(s => { s.transitions.push(transition('Backlog'), transition('Backlog')); }, 'DUPLICATE_TRANSITION');
});
test('reopened work must route to Backlog', () => {
  finding(s => { s.transitions.push(transition('Ready', { ...ready, disposition: 'reopened' })); }, 'REOPEN_NOT_BACKLOG');
  assert.deepEqual(mutated(s => { s.transitions.push(transition('Backlog', { disposition: 'reopened' })); }).issues, []);
});
test('closed-unmerged, canceled and deferred work stays Backlog or Blocked', () => {
  for (const disposition of ['closed-unmerged', 'canceled', 'deferred']) {
    finding(s => { s.transitions.push(transition('In Progress', { ...ready, disposition })); }, 'INVALID_CLOSED_TRANSITION');
    assert.deepEqual(mutated(s => { s.transitions.push(transition('Backlog', { disposition })); }).issues, []);
  }
});
test('Ready and In Progress require scoped evidence', () => {
  finding(s => { s.transitions.push(transition('Ready')); }, 'MISSING_SCOPE_EVIDENCE');
  finding(s => { s.transitions.push(transition('In Progress', { ...ready, implementationStarted: false })); }, 'MISSING_IMPLEMENTATION_EVIDENCE');
  assert.deepEqual(mutated(s => { s.transitions.push(transition('In Progress', ready)); }).issues, []);
});
test('In Review needs exact reviewed HEAD and no blocking outcome', () => {
  finding(s => { s.transitions.push(transition('In Review', { ...ready, reviewableCandidate: true, reviewedHead: main, reviewDispositionRecorded: true })); }, 'INVALID_REVIEW_TRANSITION');
  assert.deepEqual(mutated(s => { s.transitions.push(transition('In Review', { ...ready, reviewableCandidate: true, reviewedHead: headA, reviewDispositionRecorded: true })); }).issues, []);
});
test('Blocked requires reason, responsible owner and next action', () => {
  finding(s => { s.transitions.push(transition('Blocked')); }, 'MISSING_BLOCKER_EVIDENCE');
  assert.deepEqual(mutated(s => { s.transitions.push(transition('Blocked', { blockerReason: 'fixture', responsibleOwner: 'owner', nextAction: 'recheck' })); }).issues, []);
});
test('Done must not infer acceptance from merge or cancellation', () => {
  finding(s => { s.transitions.push(transition('Done', { disposition: 'canceled', mergeRequired: true, mergeAuthorized: true, mergedSha: main })); }, 'INVALID_DONE_TRANSITION');
  finding(s => { s.transitions.push(transition('Done', { acceptanceVerified: true, outstandingAcceptance: false, mergeRequired: false, terminalEvidence: 'fixture' })); }, 'INVALID_DONE_TRANSITION');
});
test('Done requires terminal or delivered merge evidence', () => {
  const complete = { acceptanceVerified: true, outstandingAcceptance: false, disposition: 'completed' };
  finding(s => { s.transitions.push(transition('Done', { ...complete, mergeRequired: false }, { taskId: 'finished' })); }, 'MISSING_TERMINAL_EVIDENCE');
  finding(s => { s.transitions.push(transition('Done', { ...complete, mergeRequired: true, mergeAuthorized: true, mergedSha: headA }, { taskId: 'finished' })); }, 'UNDELIVERED_MERGE');
  assert.deepEqual(mutated(s => { s.transitions.push(transition('Done', { ...complete, mergeRequired: true, mergeAuthorized: true, mergedSha: main }, { taskId: 'finished' })); }).issues, []);
  assert.deepEqual(mutated(s => { s.transitions.push(transition('Done', { ...complete, mergeRequired: false, terminalEvidence: 'synthetic terminal receipt' }, { taskId: 'finished' })); }).issues, []);
});
test('claimed applied Project transition requires verified read-back', () => finding(s => { s.transitions.push(transition('Backlog', {}, { applied: true })); }, 'UNVERIFIED_PROJECT_WRITE'));

test('Stage 3 optional receipt preserves ordinary Snapshot v2', () => {
  assert.deepEqual(checkProjectReconciliations([projectRecord()]), []);
  assert.deepEqual(mutated(s => { const r = projectRecord(); r.lifecycle.reviewHead = headA; s.projectReconciliations = [r]; }).issues, []);
});
test('Stage 3 rejects duplicate canonical resources', () => {
  const a = projectRecord(), b = projectRecord(); b.taskId = 'task-b';
  assert.ok(codes({ issues: checkProjectReconciliations([a, b]) }).includes('DUPLICATE_PROJECT_RECORD'));
});
test('Stage 3 accepts only canonical resources in this repository', () => {
  projectFinding(r => { r.resource.key = 'https://github.com/im-tnyx/Other/pull/45'; }, 'INVALID_PROJECT_RECORD');
  projectFinding(r => { r.resource.kind = 'issue'; }, 'INVALID_PROJECT_RECORD');
});
test('Stage 3 rejects incomplete active or archived discovery', () => {
  projectFinding(r => { r.discovery.activeComplete = false; }, 'INCOMPLETE_PROJECT_DISCOVERY');
  projectFinding(r => { r.discovery.archivedComplete = false; }, 'INCOMPLETE_PROJECT_DISCOVERY');
});
test('Stage 3 prevents archived recreation and ambiguous matches', () => {
  projectFinding(r => { r.discovery.matches[0].archived = true; r.discovery.creationPlanned = true; }, 'UNSAFE_PROJECT_CREATION');
  projectFinding(r => { r.discovery.matches.push({ ...r.discovery.matches[0], itemAlias: 'duplicate' }); }, 'UNSAFE_PROJECT_CREATION');
  projectFinding(r => { r.discovery.matches = []; }, 'UNVERIFIED_PROJECT_SYNC');
});
test('Stage 3 validates lifecycle and preserves Blocked', () => {
  projectFinding(r => { r.lifecycle.from = 'Backlog'; r.lifecycle.to = 'Done'; }, 'MISSING_PROJECT_PREREQUISITES');
  projectFinding(r => { r.lifecycle.from = 'Blocked'; r.lifecycle.to = 'In Review'; }, 'BLOCKED_OVERWRITE');
  const r = projectRecord(); r.lifecycle = { from: 'Blocked', to: 'In Review', blockerResolved: true,
    previousStatus: 'In Review', reviewHead: A, reviewableCandidate: true };
  assert.deepEqual(checkProjectReconciliations([r]), []);
});
test('CB45-01 permits direct forward jumps only with omitted prerequisites', () => {
  const direct = (from, to, evidence) => {
    const r = projectRecord();
    r.lifecycle = { from, to, ...evidence };
    r.sync.desired.Status = to; r.sync.observed.Status = to;
    return checkProjectReconciliations([r]).map(issue => issue.code);
  };
  const scope = { scopeApproved: true, prerequisitesChecked: true, acceptanceDefined: true };
  const implementation = { ...scope, implementationStarted: true };
  const review = { ...implementation, reviewHead: A, reviewableCandidate: true };
  assert.deepEqual(direct('Backlog', 'In Progress', implementation), []);
  assert.deepEqual(direct('Ready', 'In Review', review), []);
  const complete = projectRecord();
  Object.assign(complete.lifecycle, { ...review, from: 'Backlog', to: 'Done',
    implementationComplete: true, technicalAccepted: true,
    technicalReview: 'independent exact-head review receipt', securityAccepted: true,
    acceptanceComplete: true, outstandingAcceptance: false, operationalRequired: false,
    mergeRequired: false, terminalEvidence: 'authorized terminal receipt' });
  complete.fields.approval = 'Not required';
  complete.sync.desired.Status = 'Done'; complete.sync.observed.Status = 'Done';
  assert.deepEqual(checkProjectReconciliations([complete]), []);
  complete.lifecycle.acceptanceDefined = false;
  assert.ok(checkProjectReconciliations([complete]).some(issue => issue.code === 'MISSING_PROJECT_PREREQUISITES'));
  assert.ok(direct('Backlog', 'In Progress', { ...implementation, prerequisitesChecked: false }).includes('MISSING_PROJECT_PREREQUISITES'));
  assert.ok(direct('Ready', 'In Review', { ...review, implementationStarted: false }).includes('MISSING_PROJECT_IMPLEMENTATION'));
  assert.ok(direct('In Progress', 'Done', implementation).includes('MISSING_PROJECT_REVIEW'));
  assert.ok(direct('Blocked', 'Done', review).includes('INVALID_PROJECT_LIFECYCLE'));
  assert.ok(direct('Done', 'Blocked', review).includes('INVALID_PROJECT_LIFECYCLE'));
});
test('Stage 3 requires lifecycle prerequisites and blocker ownership', () => {
  projectFinding(r => { r.lifecycle.to = 'Blocked'; }, 'MISSING_PROJECT_BLOCKER');
  projectFinding(r => { r.lifecycle.to = 'Ready'; }, 'MISSING_PROJECT_PREREQUISITES');
  projectFinding(r => { r.lifecycle.to = 'In Progress'; }, 'MISSING_PROJECT_IMPLEMENTATION');
  projectFinding(r => { r.lifecycle.reviewHead = undefined; }, 'MISSING_PROJECT_REVIEW');
});
test('Stage 3 rejects unsupported approval and evidence classifications', () => {
  projectFinding(r => { r.fields.approval = 'Approved'; }, 'UNSUPPORTED_PROJECT_APPROVAL');
  projectFinding(r => { r.fields.evidence = 'Operational verified'; }, 'UNSUPPORTED_PROJECT_EVIDENCE');
  projectFinding(r => { r.fields.approval = 'Rejected'; }, 'INVALID_PROJECT_FIELDS');
});
test('Stage 3 rejects unsupported external verification and risk downgrade', () => {
  projectFinding(r => { r.externalVerification = 'AUTHENTICATED'; }, 'UNSUPPORTED_EXTERNAL_VERIFICATION');
  projectFinding(r => { r.previousRisk = 'Critical'; r.fields.risk = 'Low'; }, 'UNAUTHORIZED_RISK_DOWNGRADE');
});
test('Stage 3 does not treat incomplete acceptance as Done', () => {
  projectFinding(r => { r.lifecycle.to = 'Done'; }, 'PREMATURE_PROJECT_DONE');
  projectFinding(r => { r.lifecycle.to = 'Done'; r.sync.state = 'PENDING'; }, 'PROJECT_SYNC_PENDING_COMPLETION');
});
test('Stage 3 accepts evidenced non-merge completion without post-merge claims', () => {
  const r = projectRecord();
  Object.assign(r.lifecycle, { to: 'Done', implementationComplete: true, technicalAccepted: true,
    technicalReview: 'independent exact-head review receipt', securityAccepted: true,
    acceptanceComplete: true, outstandingAcceptance: false, operationalRequired: false,
    mergeRequired: false, terminalEvidence: 'authorized terminal receipt' });
  r.fields.approval = 'Not required'; r.sync.desired.Status = 'Done'; r.sync.observed.Status = 'Done';
  assert.deepEqual(checkProjectReconciliations([r]), []);
});
test('CB45-02 Project Done cannot contradict assignment acceptance without a transition', () => {
  const r = projectRecord();
  Object.assign(r.lifecycle, { to: 'Done', implementationComplete: true, technicalAccepted: true,
    technicalReview: 'independent exact-head review receipt', securityAccepted: true,
    acceptanceComplete: true, outstandingAcceptance: false, operationalRequired: false,
    mergeRequired: false, terminalEvidence: 'authorized terminal receipt', reviewHead: headA });
  r.fields.approval = 'Not required'; r.sync.desired.Status = 'Done'; r.sync.observed.Status = 'Done';
  const report = change => mutated(s => { s.projectReconciliations = [r]; change(s.assignments[0]); });
  assert.ok(codes(report(a => { a.state = 'Blocked'; a.outcome = 'BLOCKED';
    a.checks[0].result = 'FAIL'; })).includes('PREMATURE_PROJECT_DONE'));
  assert.ok(codes(report(a => { a.outcome = 'PASS'; a.acceptanceVerified = false; })).includes('PREMATURE_PROJECT_DONE'));
  assert.ok(codes(report(a => { a.outcome = 'PASS'; a.acceptanceVerified = true;
    a.checks[0].result = 'FAIL'; })).includes('PREMATURE_PROJECT_DONE'));
  assert.deepEqual(report(a => { a.outcome = 'PASS'; a.acceptanceVerified = true; }).issues, []);
});
test('Stage 3 partial write records exactly remaining fields', () => {
  projectFinding(r => { r.sync.observed.Risk = 'High'; }, 'INVALID_PROJECT_PENDING_FIELDS');
  const r = projectRecord(); r.sync.state = 'FAILED'; r.sync.latestAttemptResult = 'FAILED';
  r.sync.observed.Risk = 'High'; r.sync.pendingFields = ['Risk']; r.sync.readBackAt = '2026-12-23T10:01:00Z';
  r.sync.lastSuccessfulAt = '2026-12-22T10:00:00Z';
  assert.deepEqual(checkProjectReconciliations([r]), []);
});
test('Stage 3 ambiguous or failed attempt cannot claim verified sync', () => {
  projectFinding(r => { r.sync.latestAttemptResult = 'UNKNOWN'; }, 'UNVERIFIED_PROJECT_SYNC');
  projectFinding(r => { r.sync.latestAttemptResult = 'FAILED'; }, 'UNVERIFIED_PROJECT_SYNC');
});
test('Stage 3 retry is idempotent against current observed fields', () => {
  const r = projectRecord(); r.sync.state = 'PENDING'; r.sync.latestAttemptResult = 'UNKNOWN';
  r.sync.lastSuccessfulAt = '2026-12-22T10:00:00Z';
  r.sync.observed.Risk = 'High'; r.sync.pendingFields = ['Risk'];
  assert.deepEqual(checkProjectReconciliations([r]), []);
  // A matching value after an ambiguous attempt remains pending only while
  // the current read-back itself is unavailable, not by assertion alone.
  r.sync.observed.Risk = 'Medium'; r.sync.pendingFields = [];
  r.sync.readBackAt = null; r.sync.pendingReason = 'READBACK_UNAVAILABLE';
  assert.deepEqual(checkProjectReconciliations([r]), []);
});
test('Stage 3 rejects stale read-back and invalid attempt chronology', () => {
  projectFinding(r => { r.sync.readBackAt = '2026-12-23T09:59:00Z'; }, 'STALE_PROJECT_READBACK');
  projectFinding(r => { r.sync.state = 'FAILED'; r.sync.latestAttemptAt = '2026-12-23T09:00:00Z'; }, 'INVALID_PROJECT_SYNC_TIME');
});
test('Stage 3 read-only observations cannot imply a write', () => {
  projectFinding(r => { r.sync.state = 'READ_ONLY'; }, 'INVALID_READ_ONLY_SYNC');
  const r = projectRecord(); r.sync = { state: 'READ_ONLY', desired: {}, observed: {}, pendingFields: [],
    lastSuccessfulAt: null, latestAttemptAt: null, latestAttemptResult: null, readBackAt: null };
  assert.deepEqual(checkProjectReconciliations([r]), []);
});
test('Stage 3 pending sync can mean no write attempted', () => {
  const r = projectRecord(); r.sync.state = 'PENDING'; r.sync.observed.Status = 'Blocked';
  r.sync.pendingFields = ['Status']; r.sync.lastSuccessfulAt = null;
  r.sync.latestAttemptAt = null; r.sync.latestAttemptResult = null; r.sync.readBackAt = null;
  assert.deepEqual(checkProjectReconciliations([r]), []);
  r.sync.state = 'FAILED';
  assert.ok(codes({ issues: checkProjectReconciliations([r]) }).includes('INVALID_PROJECT_ATTEMPT'));
});
test('Stage 3 rejects known unsafe public receipt forms', () => {
  projectFinding(r => { r.publicReceipt = 'Item PVTI_lAHOEDS0mc4BuGYZzhUQDrk'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.publicReceipt = 'Bearer secret'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.publicReceipt = 'https://github.com/users/im-tnyx/projects/3/views/4'; }, 'UNSAFE_PUBLIC_RECEIPT');
});
test('Stage 3 supplied receipt cannot invent an assignment', () => {
  finding(s => { const r = projectRecord(); r.taskId = 'absent-task'; s.projectReconciliations = [r]; }, 'PROJECT_TASK_NOT_IN_INVENTORY');
});
test('Stage 3 supplied receipt must agree with the current assignment and transition', () => {
  finding(s => { s.projectReconciliations = [projectRecord()]; }, 'STALE_PROJECT_REVIEW_HEAD');
  finding(s => { const r = projectRecord(); r.lifecycle.reviewHead = headA; s.projectReconciliations = [r];
    s.transitions.push(transition('Blocked', { blockerReason: 'fixture', responsibleOwner: 'owner', nextAction: 'recheck' }));
  }, 'PROJECT_TRANSITION_MISMATCH');
});
test('Stage 3 checks intended fields against classifications and status', () => {
  projectFinding(r => { r.sync.desired.Risk = 'Low'; }, 'INVALID_PROJECT_FIELD_DELTA');
  projectFinding(r => { r.sync.observed.Risk = 'Low'; }, 'INVALID_PROJECT_PENDING_FIELDS');
});

test('IR3-F1 rejects SYNCED without consistent current Status read-back', () => {
  projectFinding(r => { r.sync.desired = {}; r.sync.observed = { Status: 'Backlog' }; }, 'UNVERIFIED_PROJECT_SYNC');
  projectFinding(r => { r.sync.desired = {}; r.sync.observed = {}; }, 'UNVERIFIED_PROJECT_SYNC');
  projectFinding(r => { r.sync.desired = {}; r.sync.observed = { Status: 'In Review', Risk: 'High' }; }, 'UNVERIFIED_PROJECT_SYNC');
  const r = projectRecord(); r.sync.desired = {}; r.sync.observed = { Status: 'In Review' };
  assert.deepEqual(checkProjectReconciliations([r]), []);
});
test('IR3-F2 rejects encoded receipts, unsafe aliases and extra nested fields', () => {
  projectFinding(r => { r.publicReceipt = 'PVTI%5Fsynthetic123'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.publicReceipt = 'Z2hwX3N5bnRoZXRpYw=='; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.discovery.matches[0].itemAlias = 'PVTI_synthetic123'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.metadata = { credential: 'ghp_synthetic123' }; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.discovery.matches[0].extra = { internal: 'synthetic' }; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.publicReceipt = 'PR 45 %50%56%54%49 tracking item'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.publicReceipt = 'PR 45 \\u0050VTI tracking item'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.publicReceipt = 'A'.repeat(241); }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.lifecycle.ownerDecision = { hidden: 'synthetic' }; }, 'UNSAFE_PUBLIC_RECEIPT');
  const privateLike = projectRecord(); privateLike.publicReceipt = 'PVTI%5Fsynthetic123';
  assert.equal(JSON.stringify(checkProjectReconciliations([privateLike])).includes('synthetic123'), false);
  assert.deepEqual(checkProjectReconciliations([projectRecord()]), []);
});
test('F2 P3 rejects unsafe identifiers and mismatched public aliases', () => {
  projectFinding(r => { r.taskId = 'PVTI_private'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.discovery.matches[0].itemAlias = 'PR ghp-synthetic tracking item'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.discovery.matches[0].itemAlias = 'PR 46 tracking item'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.discovery.matches[0].resourceKey = 'PVTI_private'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => {
    r.resource = { kind: 'draft', key: 'github_pat_private' };
    r.discovery.matches = [{ resourceKey: r.resource.key, itemAlias: 'Task task-a tracking item', archived: false }];
  }, 'UNSAFE_PUBLIC_RECEIPT');
});
test('F2 P3 validates each optional public narrative and lifecycle scalar', () => {
  for (const key of ['blockerReason', 'nextAction', 'ownerDecision', 'technicalReview', 'terminalEvidence']) {
    projectFinding(r => { r.lifecycle[key] = 'Bearer synthetic'; }, 'UNSAFE_PUBLIC_RECEIPT');
  }
  projectFinding(r => { r.lifecycle.responsibleOwner = 'ghp_synthetic'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.lifecycle.responsibleOwner = 'Bearer synthetic'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.ownerRiskDecision = { private: 'synthetic' }; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.lifecycle.ownerDecision = 'https://other.example/review/1'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.previousRisk = 'ghp_synthetic'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.lifecycle.securityAccepted = 'ghp_synthetic'; }, 'UNSAFE_PUBLIC_RECEIPT');
  projectFinding(r => { r.lifecycle.approvedHead = 'ghp_synthetic'; }, 'UNSAFE_PUBLIC_RECEIPT');
});
test('F2 P3 retains legitimate public identifiers and evidence', () => {
  const pr = projectRecord();
  pr.discovery.matches[0].itemAlias = 'PR #45 tracking item';
  pr.lifecycle.technicalReview = 'https://github.com/im-tnyx/TK-Money/pull/45#issuecomment-123';
  assert.deepEqual(checkProjectReconciliations([pr]), []);

  const issue = projectRecord();
  issue.resource = { kind: 'issue', key: 'https://github.com/im-tnyx/TK-Money/issues/7' };
  issue.discovery.matches = [{ resourceKey: issue.resource.key, itemAlias: 'Issue 7 tracking item', archived: false }];
  assert.deepEqual(checkProjectReconciliations([issue]), []);

  const draft = projectRecord();
  draft.resource = { kind: 'draft', key: 'task-a' };
  draft.discovery.matches = [{ resourceKey: 'task-a', itemAlias: 'Task task-a tracking item', archived: false }];
  draft.lifecycle.responsibleOwner = '@im-tnyx';
  draft.lifecycle.nextAction = 'review exact check receipt';
  assert.deepEqual(checkProjectReconciliations([draft]), []);
});
test('IR3-F3 requires actual pending work or a typed unresolved condition', () => {
  projectFinding(r => { r.sync = { state: 'PENDING', desired: {}, observed: {}, pendingFields: [],
    lastSuccessfulAt: null, latestAttemptAt: null, latestAttemptResult: null, readBackAt: null }; }, 'UNJUSTIFIED_PROJECT_PENDING');
  const r = projectRecord(); r.sync = { state: 'PENDING', desired: {}, observed: {}, pendingFields: [],
    pendingReason: 'SCHEMA_UNAVAILABLE', lastSuccessfulAt: null, latestAttemptAt: null,
    latestAttemptResult: null, readBackAt: null };
  assert.deepEqual(checkProjectReconciliations([r]), []);
  r.sync.pendingReason = 'anything';
  assert.ok(codes({ issues: checkProjectReconciliations([r]) }).includes('UNJUSTIFIED_PROJECT_PENDING'));
  r.sync.pendingReason = 'DISCOVERY_INCOMPLETE';
  assert.ok(codes({ issues: checkProjectReconciliations([r]) }).includes('UNJUSTIFIED_PROJECT_PENDING'));
});
test('IR3-F4 enforces terminal Done and complete six-state transition matrix', () => {
  const allowed = {
    Backlog: ['Backlog', 'Ready', 'In Progress', 'In Review', 'Done', 'Blocked'],
    Ready: ['Ready', 'In Progress', 'In Review', 'Done', 'Backlog', 'Blocked'],
    'In Progress': ['In Progress', 'In Review', 'Done', 'Ready', 'Blocked'],
    'In Review': ['In Review', 'In Progress', 'Blocked', 'Done'],
    Blocked: ['Blocked', 'Backlog', 'Ready', 'In Progress', 'In Review'], Done: ['Done', 'Backlog'],
  };
  for (const from of Object.keys(allowed)) for (const to of Object.keys(allowed)) {
    const r = projectRecord(); r.lifecycle.from = from; r.lifecycle.to = to;
    const found = codes({ issues: checkProjectReconciliations([r]) });
    assert.equal(found.includes('INVALID_PROJECT_LIFECYCLE'), !allowed[from].includes(to), `${from} -> ${to}`);
  }
  projectFinding(r => { r.lifecycle.from = 'Done'; r.lifecycle.to = 'Backlog'; }, 'INVALID_PROJECT_REOPEN');
  const r = projectRecord(); r.lifecycle = { from: 'Done', to: 'Backlog', reopened: true,
    scopeReassessed: true, ownershipReassessed: true }; r.sync.desired.Status = 'Backlog'; r.sync.observed.Status = 'Backlog';
  assert.deepEqual(checkProjectReconciliations([r]), []);
});
test('IR3-F5 rejects malformed observed classifications', () => {
  for (const value of [null, '', 17, { nested: 'Done' }, ['Done'], 'Unknown']) {
    projectFinding(r => { r.sync.desired = {}; r.sync.observed.Status = value; }, 'INVALID_PROJECT_OBSERVED_FIELD');
  }
  for (const key of ['Risk', 'Approval', 'Evidence']) {
    projectFinding(r => { r.sync.observed[key] = { nested: 'synthetic' }; }, 'INVALID_PROJECT_OBSERVED_FIELD');
  }
});

function docFixture(content, path = '.ai/sample.md') {
  const tree = new Map(git.tree(main));
  tree.set(path, { mode: '100644', type: 'blob', sha: D });
  return checkDocs({ tree: () => tree, read: (ref, p) => p === path ? content : git.read(main, p) }, main, [path]);
}
test('relative links, encoded names, bracket names and duplicate anchors', () => {
  const r = docFixture('[x](../docs/space%20name.md#same-1) [y](<../docs/space name.md#custom>) [z](../src/[id].ts)');
  assert.deepEqual(r.issues, []); assert.equal(r.links, 3); assert.equal(r.anchors, 2);
});
test('a relative link to the repository root is a directory link', () => {
  assert.deepEqual(docFixture('[root](../)').issues, []);
});
test('missing files and missing supported heading anchors', () => {
  const r = docFixture('[x](tasks/missing.md) [y](tasks/a.md#absent)');
  assert.deepEqual(codes(r), ['BROKEN_LINK', 'BROKEN_ANCHOR']);
});
test('invalid relative escape and invalid URL encoding', () => {
  const r = docFixture('[x](../../outside) [y](%zz) [z](/absolute)');
  assert.deepEqual(codes(r), ['INVALID_LINK', 'INVALID_LINK', 'INVALID_LINK']);
});
test('symlink targets are not followed', () => assert.deepEqual(codes(docFixture('[x](../docs/symbolic.md)')), ['BROKEN_LINK']));
test('external and code example links are excluded', () => {
  const r = docFixture('`[sample](missing.md)` [web](https://example.invalid/x)\n~~~md\n[x](missing.md)\n~~~\n[real](tasks/a.md)');
  assert.deepEqual(r.issues, []); assert.equal(r.links, 1);
});
test('default scan requires root policy and router records', () => {
  const tree = new Map(git.tree(main)); tree.delete('AGENTS.md');
  const r = checkDocs({ tree: () => tree, read: (ref, path) => git.read(main, path) }, main);
  assert.ok(codes(r).includes('MISSING_DOC'));
});
test('missing explicit Markdown input is reported', () => assert.deepEqual(codes(checkDocs(git, main, ['.ai/missing.md'])), ['MISSING_DOC']));
test('actual Git object reader ignores dirty worktree and preserves refs', () => {
  put('.ai/current.md', '[dirty](missing.md)\n');
  const before = run('status', '--porcelain');
  assert.equal(audit(gitReader(dir), { docsOnly: true }).status, 'PASS');
  assert.equal(run('status', '--porcelain'), before); assert.equal(run('rev-parse', 'HEAD'), main);
  run('restore', '--', '.ai/current.md');
});
test('CLI docs-only and snapshot modes return structured reports', () => {
  const d = cliRun('--docs-only', '--ref', main); assert.equal(d.status, 0); assert.equal(JSON.parse(d.stdout).mode, 'docs-only');
  const s = cliRun('--snapshot', input, '--ref', main); assert.equal(s.status, 0); assert.equal(JSON.parse(s.stdout).assignments, 2);
});
test('CLI findings return exit 1; missing mode or invalid ref returns exit 2', () => {
  const f = cliRun('--docs-only', '--path', '.ai/missing.md'); assert.equal(f.status, 1); assert.equal(JSON.parse(f.stdout).status, 'FAIL');
  for (const args of [[], ['--docs-only', '--snapshot', input], ['--docs-only', '--ref', '--evil'], ['--docs-only', '--ref', B]]) {
    const r = cliRun(...args); assert.equal(r.status, 2); assert.equal(JSON.parse(r.stdout).status, 'INCOMPLETE');
  }
});
test('CLI partial inventory returns exit 2, with no claim of full verification', () => {
  const path = join(dir, 'incomplete.json'); writeFileSync(path, JSON.stringify({ ...baseSnapshot, inventoryComplete: false }));
  const r = cliRun('--snapshot', path); assert.equal(r.status, 2); assert.equal(JSON.parse(r.stdout).status, 'INCOMPLETE');
});

const template = '.ai/tasks/TEMPLATE.md';
const editTemplate = (pattern, value) => docFixture(git.read(main, template).replace(pattern, value), template);
test('default inventory detects missing, symlinked and unsupported contracts', () => {
  const tree = new Map(git.tree(main));
  tree.delete('.github/PROJECTS.md');
  tree.set('src/data/AGENTS.md', tree.get('docs/symbolic.md'));
  tree.set('other/AGENTS.md', { type: 'commit', mode: '160000', sha: A });
  const r = checkDocs({ ...git, tree: () => tree }, main);
  assert.deepEqual(r.issues.map(i => i.path), ['.github/PROJECTS.md', 'other/AGENTS.md', 'src/data/AGENTS.md']);
});
test('fenced headings and links cannot substitute for authority routes', () => {
  const r = docFixture('~~~\n# Current task\n[x](core/workflow.md)\n~~~\n[x](tasks/a.md)', '.ai/current.md');
  assert.deepEqual(codes(r), ['MISSING_HEADING', 'MISSING_AUTHORITY_LINK']);
});
test('template requires distinct, populated metadata rows', () => {
  for (const [pattern, value] of [['Approval evidence', 'Other'], ['Prior', ' '], ['Objective', 'Task phase'],
    ['Branch / base SHA / observed HEAD', 'Branch'], ['Task / assignment ID', 'ID']]) {
    assert.ok(codes(editTemplate(pattern, value)).includes('INVALID_TEMPLATE_FIELD'));
  }
});
test('template requires contribution and validation tables in their sections', () => {
  for (const header of ['Agent / session', 'Tested SHA / environment']) {
    assert.ok(codes(editTemplate(header, 'Other')).includes('MISSING_TABLE'));
  }
  assert.ok(codes(editTemplate('| Check | Outcome', '| Check | ')).includes('INVALID_TEMPLATE_ROW'));
});
test('template requires lifecycle, scope and handoff markers', () => {
  assert.deepEqual(codes(editTemplate('Blocked', 'Waiting')), ['MISSING_BLOCKED_PHASE']);
  assert.deepEqual(codes(editTemplate('- Acceptance criteria', 'Example')), ['MISSING_ACCEPTANCE']);
  assert.deepEqual(codes(editTemplate('## Handoff', '### Handoff')), ['MISSING_HEADING']);
});
test('template copies resolve from the intended task location without writing', () => {
  const runAt = path => JSON.parse(cliRun('--docs-only', '--path', template, '--template-at', path).stdout);
  assert.equal(runAt('.ai/tasks/new.md').status, 'PASS');
  const r = runAt('.ai/tasks/active/new.md');
  assert.equal(r.status, 'FAIL');
  assert.equal(r.issues[0].target, '.ai/tasks/core/workflow.md');
  assert.equal(r.issues[0].source, template);
  for (const path of [template, '../a.md', '.ai/tasks/../a.md', 'docs/example.md']) {
    assert.deepEqual(codes(runAt(path)), ['INVALID_TASK_LOCATION']);
  }
});
test('encoded traversal, backslashes, file as directory and query fragments', () => {
  const r = docFixture('[a](%2e%2e/%2E%2E/README.md) [b](tasks%5Ca.md) [c](tasks/a.md/) [d](tasks/a.md?x=1#task%2Da)');
  assert.deepEqual(codes(r), ['INVALID_LINK', 'INVALID_LINK', 'BROKEN_LINK']);
  assert.equal(r.anchors, 1);
});
test('additional nested policy links and relocated records are checked', () => {
  assert.deepEqual(codes(docFixture('[old](../../.ai/tasks/archived.md)', 'src/new/AGENTS.md')), ['BROKEN_LINK']);
});
test('consistent snapshot reports blocked and unavailable separately from audit findings', () => {
  const snapshot = structuredClone(baseSnapshot);
  const a = snapshot.assignments[0];
  a.outcome = 'BLOCKED'; a.state = 'Blocked'; a.checks[0].result = 'UNAVAILABLE';
  const r = audit(git, { snapshot, ref: main });
  assert.equal(r.status, 'PASS');
  assert.deepEqual(r.blockedAssignments, [0]);
  assert.deepEqual(r.unavailableChecks, ['assignments[0].checks[0]']);
});
test('help and deterministic focused output', () => {
  assert.match(cliRun('--help').stdout, /--template-at/);
  const args = ['--docs-only', '--path', template];
  assert.equal(cliRun(...args).stdout, cliRun(...args).stdout);
});
test('task copy rejects an existing non-directory parent and validates local anchors', () => {
  const tree = new Map(git.tree(main));
  tree.set('.ai/tasks/redirect', tree.get('docs/symbolic.md'));
  const r = checkDocs({ ...git, tree: () => tree }, main, [template], '.ai/tasks/redirect/task.md');
  assert.deepEqual(codes(r), ['INVALID_TASK_LOCATION']);
  const linked = editTemplate('## Handoff', '## Handoff\n[steps](#handoff)');
  assert.equal(linked.anchors, 2);
  assert.deepEqual(linked.issues, []);
});
test('empty nested instructions and image-only authority are findings', () => {
  assert.deepEqual(codes(docFixture('  ', 'other/AGENTS.md')), ['EMPTY_DOC']);
  assert.deepEqual(codes(docFixture('# Current task\n![guide](core/workflow.md)', '.ai/current.md')), ['MISSING_AUTHORITY_LINK']);
});

test('comments cannot supply mandatory headings, links or template fields', () => {
  assert.ok(codes(docFixture('<!--\n# Current task\n[x](core/workflow.md)\n-->\nVisible', '.ai/current.md')).includes('MISSING_HEADING'));
  assert.deepEqual(codes(docFixture('# Current task\n<!-- [x](core/workflow.md) -->', '.ai/current.md')), ['MISSING_AUTHORITY_LINK']);
  assert.ok(codes(editTemplate('| Approval evidence | Owner instruction |', '<!-- | Approval evidence | Owner instruction | -->')).includes('INVALID_TEMPLATE_FIELD'));
});
test('indented examples and raw HTML code cannot supply authority', () => {
  for (const body of ['    [x](core/workflow.md)', '\t[x](core/workflow.md)', '<pre>\n[x](core/workflow.md)\n</pre>',
    '<script>\n[x](core/workflow.md)\n</script>']) {
    assert.deepEqual(codes(docFixture('# Current task\n' + body, '.ai/current.md')), ['MISSING_AUTHORITY_LINK']);
  }
});
test('comment and code state preserve real links and finding line numbers', () => {
  const r = docFixture('<!-- [hidden](missing)\n-->\n    [example](missing)\n[bad](missing)\n[good](tasks/a.md)');
  assert.deepEqual(codes(r), ['BROKEN_LINK']);
  assert.equal(r.issues[0].line, 4);
  assert.equal(r.links, 2);
});
test('commented headings do not create target anchors', () => {
  assert.ok(codes(docFixture('<!--\n## Hidden\n-->\n[x](#hidden)')).includes('BROKEN_ANCHOR'));
});
test('explicit current task validation leaves historical records compatible', () => {
  const path = '.ai/tasks/a.md';
  assert.deepEqual(checkDocs(git, main, [path]).issues, []);
  const r = checkDocs(git, main, [path], undefined, [path]);
  assert.ok(codes(r).includes('MISSING_TASK_SECTION'));
  assert.ok(codes(r).includes('INVALID_TASK_FIELD'));
  const tree = new Map(git.tree(main)); tree.set('.ai/tasks/modern.md', tree.get(template));
  const modern = { ...git, tree: () => tree, read: (ref, p) => git.read(ref, p === '.ai/tasks/modern.md' ? template : p) };
  assert.deepEqual(checkDocs(modern, main, ['.ai/tasks/modern.md'], undefined, ['.ai/tasks/modern.md']).issues, []);
});
test('escaped Markdown links cannot satisfy authority', () => {
  assert.deepEqual(codes(docFixture('# Current task\n\\[guide](core/workflow.md)', '.ai/current.md')), ['MISSING_AUTHORITY_LINK']);
});

test('inline code comment markers do not hide following rendered authority', () => {
  for (const sample of ['`<!--`', '``<!--``', '`-->`']) {
    assert.deepEqual(docFixture('# Current task\n' + sample + '\n[guide](core/workflow.md)', '.ai/current.md').issues, []);
  }
});
test('raw and indented code comment markers cannot leak into subsequent prose', () => {
  for (const sample of ['<pre>\n<!--\n</pre>', '<script>\n<!--\n</script>', '    <!--']) {
    assert.deepEqual(docFixture('# Current task\n' + sample + '\n[guide](core/workflow.md)', '.ai/current.md').issues, []);
  }
});
test('placement-aware copies preserve policy links at both supported depths', () => {
  const source = readFileSync(new URL('../../.ai/tasks/TEMPLATE.md', import.meta.url), 'utf8');
  for (const destination of ['.ai/tasks/new.md', '.ai/tasks/active/new.md']) {
    const content = placeTaskTemplate(source, destination);
    const tree = new Map(git.tree(main)); tree.set(destination, tree.get(template));
    const reader = { ...git, tree: () => tree, read: (ref, p) => p === destination ? content : git.read(ref, p) +
      (p === '.ai/core/workflow.md' ? '\n### Untrusted input and authority boundary' :
        p === 'scripts/governance/README.md' ? '\n## Placement-aware task copies' : '') };
    assert.deepEqual(checkDocs(reader, main, [destination], undefined, [destination]).issues, []);
    assert.equal(placeTaskTemplate(source, '.ai/tasks/new.md'), source);
    assert.match(content, /workflow\.md#transfer-acceptance-evidence/);
  }
});

const irMarker = '<!-- placement-aware-task-template -->\n';
const irTransform = value => placeTaskTemplate(irMarker + value, '.ai/tasks/active/new.md').slice(irMarker.length);
for (const [name, input, expected] of [
  ['fenced literal', '```md\n[x](../core/workflow.md)\n```', '```md\n[x](../core/workflow.md)\n```'],
  ['inline literal', '`[x](../core/workflow.md)`', '`[x](../core/workflow.md)`'],
  ['comment literal', '<!-- [x](../core/workflow.md) -->', '<!-- [x](../core/workflow.md) -->'],
  ['escaped literal', '\\[x](../core/workflow.md)', '\\[x](../core/workflow.md)'],
  ['angle', '[x](<../core/workflow.md>)', '[x](<../../core/workflow.md>)'],
  ['title', '[x](../core/workflow.md "Guide")', '[x](../../core/workflow.md "Guide")'],
  ['comment opener in quoted title', '[x](../core/workflow.md "<!--")\n[y](../core/workflow.md)',
    '[x](../../core/workflow.md "<!--")\n[y](../../core/workflow.md)'],
  ['query only', '[x](?view=1#handoff)', '[x](?view=1#handoff)'],
  ['plain', '[x](../core/workflow.md)', '[x](../../core/workflow.md)'],
  ['external', '[x](https://example.invalid/a)', '[x](https://example.invalid/a)'],
  ['fragment', '[x](#handoff)', '[x](#handoff)'],
]) test('IR45 shared extraction ' + name, () => assert.equal(irTransform(input), expected));
test('CB45-03 quoted link titles cannot hide subsequent rendered links', () => {
  for (const title of ['"<!--"', "'<!--'"]) {
    const result = docFixture(`[guide](core/workflow.md ${title})\n[bad](missing.md)`);
    assert.equal(result.links, 2);
    assert.deepEqual(codes(result), ['BROKEN_LINK']);
    assert.equal(result.issues[0].line, 2);
  }
  const hidden = docFixture('<!-- [hidden](core/workflow.md "<!--")\n[bad](missing.md)');
  assert.equal(hidden.links, 0);
  assert.deepEqual(codes(hidden), ['EMPTY_DOC']);
  const realComment = docFixture('[guide](core/workflow.md "<!--") <!--\n[hidden](missing.md)');
  assert.equal(realComment.links, 1);
  assert.deepEqual(realComment.issues, []);
  const escaped = docFixture('\\[guide](core/workflow.md "<!--")\n[hidden](missing.md)');
  assert.equal(escaped.links, 0);
  assert.deepEqual(escaped.issues, []);
});
test('IR45 valid fence info comments cannot consume following authority or broken links', () => {
  for (const delimiter of ['```', '~~~~']) {
    const prefix = '# Current task\n' + delimiter + 'md <!--\n<!--\n' + delimiter + '\n';
    assert.deepEqual(docFixture(prefix + '[guide](core/workflow.md)', '.ai/current.md').issues, []);
    assert.ok(codes(docFixture(prefix + '[guide](core/workflow.md) [bad](missing.md)', '.ai/current.md')).includes('BROKEN_LINK'));
  }
});
test('IR45 fences inside comments remain comments and invalid backtick info is prose', () => {
  assert.deepEqual(codes(docFixture('# Current task\n<!--\n```md\n-->\n[guide](core/workflow.md)', '.ai/current.md')), []);
  assert.ok(codes(docFixture('# Current task\n```a` <!--\n[guide](core/workflow.md)', '.ai/current.md')).includes('MISSING_AUTHORITY_LINK'));
});
test('IR45 exact CRLF and literal preservation around targeted destination edits', () => {
  const source = '  [ Label ]( <../core/workflow.md#merge-authorization>  \'title\' )\r\n' +
    '`[code](../literal.md)`\r\n    [indent](../literal.md)\r\n<pre>\r\n[raw](../literal.md)\r\n</pre>\r\n' +
    '<!-- [comment](../literal.md) -->\r\n\\[escape](../literal.md)\r\n[ref][id]\r\n';
  const expected = source.replace('../core/workflow.md', '../../core/workflow.md');
  assert.deepEqual(Buffer.from(irTransform(source)), Buffer.from(expected));
});
test('IR45 single and double titles, images, encoded paths and directory semantics', () => {
  for (const title of ['"one"', "'two'"]) {
    assert.equal(irTransform('![label](../space%20name.md?q=1#anchor ' + title + ')'),
      '![label](../../space%20name.md?q=1#anchor ' + title + ')');
  }
  assert.equal(irTransform('[dir](../core/)'), '[dir](../../core/)');
  assert.ok(codes(docFixture('[bad](tasks/a.md/)')).includes('BROKEN_LINK'));
  assert.deepEqual(docFixture('[ok](<../docs/space name.md#same> "Title")').issues, []);
  assert.deepEqual(docFixture('# Same\n[ok](?view=1#same)', 'docs/space name.md').issues, []);
});
test('IR45 malformed and unsafe destinations remain unchanged for validation', () => {
  for (const value of ['[bad](<../core/workflow.md)', '[bad](../../../../outside)', '[bad](../%zz)', '[bad](../a%5Cb)', '[ref][id]', '[nested [label]](../core/workflow.md)']) {
    assert.equal(irTransform(value), value);
  }
  assert.ok(codes(docFixture('[bad](%zz)')).includes('INVALID_LINK'));
});
test('IR45-05 matches complete code-span delimiter runs', () => {
  const source = '``literal ``` text`` [bad](missing.md) `';
  const r = docFixture('# Current task\n[guide](core/workflow.md)\n' + source, '.ai/current.md');
  assert.equal(r.links, 2);
  assert.deepEqual(codes(r), ['BROKEN_LINK']);
  for (const body of ['`` [hidden](missing.md) `` [shown](missing.md)',
    '`literal `` text` [shown](missing.md)', '`` [hidden](missing.md) ``` [still hidden](missing.md) ``']) {
    const result = docFixture('# Current task\n[guide](core/workflow.md)\n' + body, '.ai/current.md');
    assert.equal(result.issues.filter(i => i.code === 'BROKEN_LINK').length, body.includes('[still hidden]') ? 0 : 1);
  }
});
test('IR45-06 retains encoded delimiter identity and valid Markdown syntax', () => {
  const marker = '<!-- placement-aware-task-template -->\n';
  const destination = '.ai/tasks/active/new.md';
  for (const encoded of ['%29', '%28', '%2A', '%2529']) {
    const input = marker + '[bad](../core/workflow.md' + encoded + 'missing.md)';
    const output = placeTaskTemplate(input, destination);
    assert.match(output, new RegExp(encoded + 'missing\\.md\\)$', 'i'));
    assert.equal((output.match(/\[bad\]\(/g) ?? []).length, 1);
  }
  assert.equal(placeTaskTemplate(marker + '[x](<../core/a%29b.md?q=1#part> "title")', destination),
    marker + '[x](<../../core/a%29b.md?q=1#part> "title")');
  assert.equal(placeTaskTemplate(marker + '[x](../core/a%2529b.md)', destination),
    marker + '[x](../../core/a%2529b.md)');
});

test('Project receipt migration keeps legacy evidence, rejects mixed names and duplicate resources', () => {
  const legacy = projectRecord();
  const renamed = projectRecord();
  renamed.taskId = 'task-b';
  const key = 'https://github.com/im-tnyx/tnik/pull/45';
  renamed.resource = { kind: 'pr', key, repositoryId: 1475367706, ownerId: 271889561 };
  renamed.discovery.matches[0].resourceKey = key;
  renamed.lifecycle.technicalReview = key + '#discussion_r7';
  assert.deepEqual(checkProjectReconciliations([legacy]), []);
  assert.deepEqual(checkProjectReconciliations([renamed]), []);
  assert.ok(checkProjectReconciliations([legacy, renamed]).some(x => x.code === 'DUPLICATE_PROJECT_RECORD'));
  for (const override of [{ ownerId: undefined }, { repositoryId: '1475367706' }, { ownerId: 0 },
    { repositoryId: 1 }, { key: key.replace('/tnik/', '/other/') }]) {
    assert.ok(checkProjectReconciliations([{ ...renamed, resource: { ...renamed.resource, ...override } }]).length);
  }
  renamed.lifecycle.technicalReview = legacy.resource.key;
  assert.ok(checkProjectReconciliations([renamed]).some(x => x.code === 'UNSAFE_PUBLIC_RECEIPT'));
});
