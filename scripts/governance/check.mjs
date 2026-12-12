import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const SHA = /^[0-9a-f]{40}$/;
const STATUSES = ['Backlog', 'Ready', 'In Progress', 'In Review', 'Blocked', 'Done'];
const RESULTS = ['PASS', 'FAIL', 'PENDING', 'UNAVAILABLE', 'NOT_RUN', 'SKIPPED', 'N/A'];
const text = v => typeof v === 'string' && v.trim().length > 0;
const sha = v => typeof v === 'string' && SHA.test(v);
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const regular = e => e?.type === 'blob' && ['100644', '100755'].includes(e.mode);
const list = v => Array.isArray(v) ? v : [];
const validPath = v => text(v) && !/[\\\x00-\x1f\x7f]/.test(v) &&
  !v.startsWith('/') && !v.replace(/\/$/, '').split('/').some(p => !p || p === '.' || p === '..');
const validScope = p => validPath(p) && !/[*?]/.test(p);
const scope = p => p.replace(/\/$/, '');
const overlaps = (a, b) => a === b || a.startsWith(b + '/') || b.startsWith(a + '/');
const covers = (paths, p) => paths.some(q => p === q || p.startsWith(q + '/'));
const pathList = v => Array.isArray(v) && v.length > 0 && v.every(validScope) && new Set(v.map(scope)).size === v.length;
const SHARED_PATHS = ['.ai/current.md', 'package.json', 'package-lock.json', '.github/workflows'];
const validOwnership = o => object(o) && ['initial', 'transfer'].includes(o.kind) && text(o.evidence) &&
  ['clear', 'preserved', 'unknown', 'conflict'].includes(o.workspace) && text(o.workspaceEvidence) &&
  (o.kind === 'initial' ? o.previous === undefined : object(o.previous) && text(o.previous.assignmentId) &&
    text(o.previous.owner) && ['Released', 'Replaced'].includes(o.previous.disposition) && text(o.previous.evidence));
const validBranch = v => text(v) && !/[\s~^:?*\[\\\x00-\x1f\x7f]/.test(v) &&
  v !== 'HEAD' && v !== '@' && !v.startsWith('-') && !v.endsWith('.') && !v.includes('..') && !v.includes('@{') &&
  v.split('/').every(p => p && !p.startsWith('.') && !p.endsWith('.lock'));

// Inspect committed Git objects only. No checkout, mutation, network or shell.
export function gitReader(cwd = process.cwd()) {
  const run = (args, encoding = 'utf8') => execFileSync('git', args, {
    cwd, encoding, maxBuffer: 32 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' },
  });
  const trees = new Map();
  const blobs = new Map();
  const resolve = ref => {
    if (!(ref === 'HEAD' || sha(ref) || (typeof ref === 'string' && ref.startsWith('refs/remotes/origin/') && validBranch(ref.slice(20))))) {
      throw new Error('Unsupported Git ref');
    }
    const value = run(['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`]).trim();
    if (!sha(value)) throw new Error('Invalid resolved commit');
    return value;
  };
  const tree = commit => {
    if (!sha(commit)) throw new Error('Expected full commit SHA');
    if (!trees.has(commit)) {
      const entries = new Map();
      for (const record of run(['ls-tree', '-r', '-t', '-z', '--full-tree', commit]).split('\0')) {
        if (!record) continue;
        const m = /^([0-7]+) (blob|tree|commit) ([0-9a-f]{40})\t([\s\S]+)$/.exec(record);
        if (!m) throw new Error('Invalid Git tree record');
        entries.set(m[4], { mode: m[1], type: m[2], sha: m[3] });
      }
      trees.set(commit, entries);
    }
    return trees.get(commit);
  };
  const read = (commit, path) => {
    const e = tree(commit).get(path);
    if (!regular(e)) throw new Error('Not a tracked regular file');
    if (!blobs.has(e.sha)) blobs.set(e.sha, run(['cat-file', 'blob', e.sha]));
    return blobs.get(e.sha);
  };
  const ancestor = (base, head) => {
    if (!sha(base) || !sha(head)) return false;
    try { run(['merge-base', '--is-ancestor', base, head]); return true; }
    catch (e) { if (e.status === 1) return false; throw e; }
  };
  const changedPaths = (base, head) => {
    if (!sha(base) || !sha(head)) throw new Error('Expected full commit SHAs');
    const raw = run(['diff', '--name-only', '-z', '--no-renames', '--no-ext-diff', '--no-textconv',
      '--no-relative', '--ignore-submodules=none', base, head, '--'], 'buffer');
    // Decode losslessly or fail closed; never treat malformed filenames as an authorized path.
    const decoded = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw);
    if (decoded && !decoded.endsWith('\0')) throw new Error('Invalid diff record');
    return decoded ? decoded.slice(0, -1).split('\0') : [];
  };
  return { resolve, tree, read, ancestor, changedPaths };
}

// A deliberately limited inline Markdown scanner, not a full Markdown parser.
function prose(source) {
  let fence;
  return source.split(/\r?\n/).map(line => {
    const m = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (m) {
      if (!fence) fence = m[1];
      else if (m[1][0] === fence[0] && m[1].length >= fence.length && /^\s*$/.test(line.slice(m.index + m[0].length))) fence = undefined;
      return '';
    }
    return fence ? '' : line;
  });
}
function headings(source) {
  const result = new Set();
  const used = new Set();
  for (const line of prose(source)) {
    const m = /^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) {
      const base = m[1].replace(/<[^>]+>/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .toLowerCase().replace(/[^\p{L}\p{N}\p{M} _-]/gu, '').replace(/ /g, '-');
      let id = base, n = 0;
      while (used.has(id)) id = `${base}-${++n}`;
      used.add(id); result.add(id);
    }
    for (const a of line.matchAll(/<(?:a|span)\s+(?:[^>]*\s)?(?:id|name)=["']([^"']+)["']/g)) result.add(a[1]);
  }
  return result;
}
const governanceDoc = p => p.endsWith('.md') && (p === 'AGENTS.md' || p.endsWith('/AGENTS.md') ||
  p.startsWith('.ai/') || p.startsWith('.github/'));
export function checkDocs(git, ref, requested = []) {
  const tree = git.tree(ref), issues = [], anchors = new Map();
  const paths = [...new Set(requested.length ? requested : ['AGENTS.md', '.ai/current.md', ...[...tree.keys()].filter(governanceDoc)])].sort();
  let links = 0, checkedAnchors = 0;
  for (const path of paths) {
    if (!validPath(path) || !path.endsWith('.md') || !regular(tree.get(path))) {
      issues.push({ code: 'MISSING_DOC', path }); continue;
    }
    const lines = prose(git.read(ref, path));
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].replace(/(`+)(.*?)\1/g, '');
      for (const m of line.matchAll(/!?\[[^\]]*\]\(\s*(?:<([^<>]+)>|([^\s()]+))(?:\s+["'][^"']*["'])?\s*\)/g)) {
        const raw = m[1] ?? m[2];
        if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith('//')) continue;
        links++;
        const finding = (code, target) => issues.push({ code, path, line: i + 1, target });
        let target, fragment;
        try {
          const hash = raw.indexOf('#');
          const part = decodeURIComponent(hash < 0 ? raw : raw.slice(0, hash));
          fragment = hash < 0 ? '' : decodeURIComponent(raw.slice(hash + 1));
          if (part.startsWith('/') || /[\\\x00-\x1f\x7f]/.test(part)) throw new Error('Invalid target');
          target = part ? posix.normalize(posix.join(posix.dirname(path), part)).replace(/\/$/, '') : path;
          if (target !== '.' && !validPath(target)) throw new Error('Invalid target');
        } catch { finding('INVALID_LINK'); continue; }
        const entry = target === '.' ? { type: 'tree' } : tree.get(target);
        if (!entry || (entry.type !== 'tree' && !regular(entry))) { finding('BROKEN_LINK', target); continue; }
        if (fragment && regular(entry) && target.endsWith('.md')) {
          if (!anchors.has(target)) anchors.set(target, headings(git.read(ref, target)));
          checkedAnchors++;
          if (!anchors.get(target).has(fragment)) finding('BROKEN_ANCHOR', `${target}#${fragment}`);
        }
      }
    }
  }
  return { docs: paths.length, links, anchors: checkedAnchors, issues };
}

// Snapshot assertions are supplied by the coordinator, never inferred from prose.
// Verify local Git facts; do not treat assertions as authorization or live evidence.
export function checkSnapshot(git, snapshot) {
  const issues = [];
  const add = (code, at, path) => issues.push(path === undefined ? { code, at } : { code, at, path });
  if (!object(snapshot) || snapshot.version !== 2 || !sha(snapshot.main) || !text(snapshot.source) ||
      typeof snapshot.inventoryComplete !== 'boolean' || !Array.isArray(snapshot.assignments) || !Array.isArray(snapshot.transitions) ||
      !object(snapshot.coordination) || !text(snapshot.coordination.coordinator) || !text(snapshot.coordination.evidence) ||
      !Array.isArray(snapshot.coordination.shared)) {
    return { assignments: 0, transitions: 0, incomplete: true, issues: [{ code: 'INVALID_SNAPSHOT', at: 'snapshot' }] };
  }
  const observations = new Map();
  const observe = (ref, at) => {
    const value = git.resolve(ref);
    if (observations.has(ref) && observations.get(ref).value !== value) add('REF_MOVED', at);
    else observations.set(ref, { value, at });
    return value;
  };
  let main;
  try { main = observe('refs/remotes/origin/main', 'snapshot.main'); } catch { add('MAIN_REF_UNAVAILABLE', 'snapshot.main'); }
  if (main && snapshot.main !== main) add('STALE_MAIN', 'snapshot.main');
  const ids = new Set(), tasks = new Map(), writers = [], deliveries = new Map();
  const reservations = [];
  for (const [i, r] of snapshot.coordination.shared.entries()) {
    const at = `coordination.shared[${i}]`;
    if (!object(r) || !validScope(r.path) || !text(r.assignmentId) || !text(r.evidence)) {
      add('INVALID_SHARED_RESERVATION', at); continue;
    }
    const path = scope(r.path);
    if (reservations.some(q => overlaps(q.path, path))) add('OVERLAPPING_SHARED_RESERVATION', at, path);
    reservations.push({ at, path, assignmentId: r.assignmentId });
  }
  for (const [i, a] of snapshot.assignments.entries()) {
    const at = `assignments[${i}]`;
    if (!object(a) || !text(a.taskId) || !text(a.assignmentId) || !text(a.owner) || !validBranch(a.branch) ||
        !sha(a.head) || !sha(a.base) || !validPath(a.brief) || !a.brief.startsWith('.ai/tasks/') ||
        !a.brief.endsWith('.md') || a.brief === '.ai/tasks/TEMPLATE.md' || !sha(a.briefBlob) || !text(a.approvalEvidence) ||
        !['write', 'read-only'].includes(a.mode) || !['Active', 'Blocked'].includes(a.state) ||
        !['PASS', 'REVIEW', 'PARTIAL', 'BLOCKED'].includes(a.outcome) || typeof a.acceptanceVerified !== 'boolean' ||
        !Array.isArray(a.allowedPaths) || !a.allowedPaths.every(validScope) || !Array.isArray(a.checks) ||
        !Array.isArray(a.requiredChecks) || !a.requiredChecks.every(text) || !text(a.validationPolicyEvidence) ||
        (!a.requiredChecks.length && !text(a.noRequiredChecksReason))) {
      add('INVALID_ASSIGNMENT', at); continue;
    }
    if (ids.has(a.assignmentId)) add('DUPLICATE_ASSIGNMENT', at);
    ids.add(a.assignmentId);
    if (tasks.has(a.taskId)) add('DUPLICATE_TASK', at);
    else tasks.set(a.taskId, a);
    const paths = a.allowedPaths.map(scope);
    if (new Set(paths).size !== paths.length || (a.mode === 'write' ? !paths.length : paths.length)) add('INVALID_WRITE_SCOPE', at);
    if (a.mode === 'write') {
      if (a.branch === 'main' || !paths.some(p => a.brief === p || a.brief.startsWith(p + '/'))) add('INVALID_WRITE_SCOPE', at);
      for (const w of writers) {
        if (a.branch === w.branch) add('MULTIPLE_BRANCH_WRITERS', `${w.at},${at}`);
        if (paths.some(p => w.paths.some(q => overlaps(p, q)))) add('OVERLAPPING_WRITE_SCOPE', `${w.at},${at}`);
      }
      const writer = { at, branch: a.branch, paths, assignmentId: a.assignmentId, ownership: a.ownership };
      writers.push(writer);
      if (!sha(a.assignmentBase) || !text(a.assignmentBaseEvidence) || !pathList(a.deliveryPaths) || !validOwnership(a.ownership)) {
        add('INVALID_WRITER_EVIDENCE', at);
      } else {
        const deliveryPaths = a.deliveryPaths.map(scope);
        if (!paths.every(p => covers(deliveryPaths, p))) add('WRITE_SCOPE_OUTSIDE_DELIVERY', at);
        if (['unknown', 'conflict'].includes(a.ownership.workspace) && (a.state !== 'Blocked' || a.outcome !== 'BLOCKED')) {
          add('UNRESOLVED_WRITER_STATE', at);
        }
        if (a.ownership.kind === 'transfer' && a.ownership.previous.assignmentId === a.assignmentId) add('INVALID_TRANSFER', at);
        try {
          if (!git.ancestor(a.base, a.assignmentBase) || !git.ancestor(a.assignmentBase, a.head)) {
            add('INVALID_ASSIGNMENT_BASE', at);
          } else {
            const inspect = (base, allowed, code, collect = false) => {
              for (const p of git.changedPaths(base, a.head)) {
                if (!validPath(p) || p.endsWith('/')) { add('INVALID_CHANGED_PATH', at); continue; }
                if (!covers(allowed, p)) add(code, at, p);
                if (collect) {
                  if (deliveries.has(p)) add('DELIVERY_PATH_OVERLAP', `${deliveries.get(p)},${at}`, p);
                  else deliveries.set(p, at);
                }
              }
            };
            inspect(a.base, deliveryPaths, 'OUTSIDE_DELIVERY_SCOPE', true);
            inspect(a.assignmentBase, paths, 'OUTSIDE_ASSIGNMENT_SCOPE');
          }
        } catch { add('DIFF_EVIDENCE_UNAVAILABLE', at); }
      }
    }
    try { if (observe(`refs/remotes/origin/${a.branch}`, at) !== a.head) add('STALE_HEAD', at); }
    catch { add('BRANCH_REF_UNAVAILABLE', at); }
    try {
      const entry = git.tree(a.head).get(a.brief);
      if (!regular(entry)) add('MISSING_TASK_RECORD', at);
      else if (entry.sha !== a.briefBlob) add('BRIEF_BLOB_MISMATCH', at);
      if (!git.ancestor(a.base, a.head) || (main && !git.ancestor(a.base, main))) add('INVALID_BASE_ANCESTRY', at);
    } catch { add('COMMIT_EVIDENCE_UNAVAILABLE', at); }
    const checks = new Map();
    for (const [j, c] of a.checks.entries()) {
      const where = `${at}.checks[${j}]`;
      if (!object(c) || !text(c.name) || !RESULTS.includes(c.result) || !sha(c.head) || !sha(c.base) || !text(c.evidence)) {
        add('INVALID_VALIDATION', where); continue;
      }
      if (checks.has(c.name)) add('DUPLICATE_CHECK', where);
      else checks.set(c.name, c);
      if (c.head !== a.head || c.base !== a.base) add('STALE_VALIDATION', where);
    }
    if (new Set(a.requiredChecks).size !== a.requiredChecks.length) add('DUPLICATE_REQUIRED_CHECK', at);
    const required = a.requiredChecks.map(name => checks.get(name));
    if (required.some(c => !c)) add('MISSING_REQUIRED_CHECK', at);
    // PENDING means a known queued/running check; NOT_RUN has no execution evidence.
    const failed = required.some(c => c && ['FAIL', 'UNAVAILABLE', 'NOT_RUN', 'SKIPPED', 'N/A'].includes(c.result));
    if ((failed || a.state === 'Blocked') && a.outcome !== 'BLOCKED') add('MISLEADING_OUTCOME', at);
    if (a.outcome === 'PARTIAL' && required.some(c => !c || c.result !== 'PASS')) add('MISLEADING_OUTCOME', at);
    if (a.outcome === 'PASS' && (!a.acceptanceVerified || a.base !== main || required.some(c => !c || c.result !== 'PASS'))) {
      add('UNSUPPORTED_PASS', at);
    }
  }
  // A file at one delivery path may conflict with a directory in another delivery.
  for (const [path, at] of deliveries) {
    let end = path.lastIndexOf('/');
    while (end !== -1) {
      const parent = path.slice(0, end), other = deliveries.get(parent);
      if (other && other !== at) add('DELIVERY_PREFIX_CONFLICT', `${other},${at}`, path);
      end = parent.lastIndexOf('/');
    }
  }
  for (const w of writers) {
    for (const path of SHARED_PATHS.filter(p => w.paths.some(q => overlaps(p, q)))) {
      if (!reservations.some(r => r.path === path && r.assignmentId === w.assignmentId)) add('MISSING_SHARED_RESERVATION', w.at, path);
    }
    for (const r of reservations.filter(r => w.paths.some(p => overlaps(p, r.path)))) {
      if (r.assignmentId !== w.assignmentId) add('SHARED_WRITER_CONFLICT', w.at, r.path);
    }
    if (validOwnership(w.ownership) && w.ownership.kind === 'transfer' && ids.has(w.ownership.previous.assignmentId)) {
      add('PREVIOUS_ASSIGNMENT_STILL_PRESENT', w.at);
    }
  }
  for (const r of reservations) {
    if (!writers.some(w => w.assignmentId === r.assignmentId && w.paths.some(p => overlaps(p, r.path)))) {
      add('ORPHAN_SHARED_RESERVATION', r.at, r.path);
    }
  }
  const transitions = new Set();
  for (const [i, t] of snapshot.transitions.entries()) {
    const at = `transitions[${i}]`;
    if (!object(t) || !text(t.taskId) || !STATUSES.includes(t.from) || !STATUSES.includes(t.to) ||
        !['VERIFIED', 'PENDING_SYNC'].includes(t.projectSync) || typeof t.applied !== 'boolean' ||
        !object(t.evidence) || !text(t.evidence.source) || !['open', 'reopened', 'closed-unmerged', 'canceled', 'deferred', 'completed'].includes(t.evidence.disposition)) {
      add('INVALID_TRANSITION', at); continue;
    }
    if (transitions.has(t.taskId)) add('DUPLICATE_TRANSITION', at);
    transitions.add(t.taskId);
    const a = tasks.get(t.taskId), e = t.evidence;
    if (t.applied && t.projectSync !== 'VERIFIED') add('UNVERIFIED_PROJECT_WRITE', at);
    if (e.disposition === 'reopened' && t.to !== 'Backlog') add('REOPEN_NOT_BACKLOG', at);
    if (['closed-unmerged', 'canceled', 'deferred'].includes(e.disposition) && !['Backlog', 'Blocked'].includes(t.to)) add('INVALID_CLOSED_TRANSITION', at);
    if (['Ready', 'In Progress', 'In Review'].includes(t.to) &&
        (!a || e.scopeApproved !== true || e.prerequisitesChecked !== true || e.acceptanceDefined !== true)) add('MISSING_SCOPE_EVIDENCE', at);
    if (['In Progress', 'In Review'].includes(t.to) && (!a || a.state !== 'Active' || e.implementationStarted !== true)) add('MISSING_IMPLEMENTATION_EVIDENCE', at);
    if (t.to === 'In Review' && (!a || a.outcome === 'BLOCKED' || a.base !== main || e.reviewableCandidate !== true || e.reviewedHead !== a.head || e.reviewDispositionRecorded !== true)) add('INVALID_REVIEW_TRANSITION', at);
    if (t.to === 'Blocked' && (!text(e.blockerReason) || !text(e.responsibleOwner) || !text(e.nextAction))) add('MISSING_BLOCKER_EVIDENCE', at);
    if (t.to === 'Done') {
      if (['reopened', 'closed-unmerged', 'canceled', 'deferred'].includes(e.disposition) ||
          e.acceptanceVerified !== true || e.outstandingAcceptance !== false || (a && (a.outcome !== 'PASS' || !a.acceptanceVerified)) ||
          typeof e.mergeRequired !== 'boolean') add('INVALID_DONE_TRANSITION', at);
      if (e.mergeRequired === true) {
        if (e.mergeAuthorized !== true || !sha(e.mergedSha) || !main) add('MISSING_MERGE_EVIDENCE', at);
        else { try { if (!git.ancestor(e.mergedSha, main)) add('UNDELIVERED_MERGE', at); } catch { add('MERGE_EVIDENCE_UNAVAILABLE', at); } }
      } else if (e.mergeRequired === false && !text(e.terminalEvidence)) add('MISSING_TERMINAL_EVIDENCE', at);
    }
  }
  for (const [ref, { value, at }] of observations) {
    try { if (git.resolve(ref) !== value) add('REF_MOVED', at); }
    catch { add('REF_EVIDENCE_UNAVAILABLE', at); }
  }
  return { assignments: snapshot.assignments.length, transitions: snapshot.transitions.length, incomplete: !snapshot.inventoryComplete, issues };
}

export function audit(git, { ref = 'HEAD', paths = [], docsOnly = false, snapshot } = {}) {
  const commit = git.resolve(ref);
  const docs = checkDocs(git, commit, paths);
  const evidence = docsOnly ? null : checkSnapshot(git, snapshot);
  const issues = [...docs.issues, ...list(evidence?.issues)];
  const status = issues.length ? 'FAIL' : evidence?.incomplete ? 'INCOMPLETE' : 'PASS';
  return { mode: docsOnly ? 'docs-only' : 'snapshot', ref: commit, status,
    coverage: 'Local Git objects, net committed path diffs and supplied assertions only; no live authority, inventory, exclusive lock or Project verification',
    docs: docs.docs, links: docs.links, anchors: docs.anchors, assignments: evidence?.assignments ?? null,
    transitions: evidence?.transitions ?? null, issues };
}

function cli() {
  try {
    const args = process.argv.slice(2), options = { paths: [] };
    let input;
    while (args.length) {
      const flag = args.shift();
      if (flag === '--docs-only' && !options.docsOnly) options.docsOnly = true;
      else if (flag === '--snapshot' && !input && args[0] && !args[0].startsWith('--')) input = args.shift();
      else if (flag === '--ref' && !options.ref && args[0] && !args[0].startsWith('--')) options.ref = args.shift();
      else if (flag === '--path' && args[0] && !args[0].startsWith('--')) options.paths.push(args.shift());
      else throw new Error('Invalid arguments');
    }
    if (Boolean(options.docsOnly) === Boolean(input)) throw new Error('Choose exactly one of --docs-only or --snapshot FILE');
    if (options.ref && options.ref !== 'HEAD' && !sha(options.ref)) throw new Error('Use HEAD or full commit SHA');
    if (input) {
      const st = lstatSync(input);
      if (!st.isFile() || st.size > 4 * 1024 * 1024) throw new Error('Expected regular snapshot file up to 4 MiB');
      options.snapshot = JSON.parse(readFileSync(input, 'utf8'));
    }
    const report = audit(gitReader(), options);
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    return report.status === 'PASS' ? 0 : report.status === 'FAIL' ? 1 : 2;
  } catch {
    // Do not echo arbitrary input or Git stderr (may contain sensitive content).
    process.stdout.write(JSON.stringify({ status: 'INCOMPLETE', issues: [{ code: 'INPUT_OR_GIT_ERROR' }], usage: 'node scripts/governance/check.mjs (--docs-only | --snapshot FILE) [--ref HEAD_OR_SHA] [--path MARKDOWN_PATH]' }) + '\n');
    return 2;
  }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = cli();
