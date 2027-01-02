import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const SHA = /^[0-9a-f]{40}$/;
const STATUSES = ['Backlog', 'Ready', 'In Progress', 'In Review', 'Blocked', 'Done'];
const RISKS = ['Unassessed', 'Low', 'Medium', 'High', 'Critical'];
const APPROVALS = ['Not required', 'Pending', 'Approved', 'Rejected'];
const EVIDENCE = ['Not run', 'Local verified', 'Hosted verified', 'Operational verified', 'Incomplete'];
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
const INLINE_LINK = /!?\[[^\[\]\n]*\]\(\s*(?:<([^<>\n]*)>|([^\s()<>]+))(?:[ \t]+(?<title>"[^"\n]*"|'[^'\n]*'))?[ \t]*\)/dg;
function prose(source) {
  let fence, comment = false, raw;
  return source.split(/\r?\n/).map(line => {
    if (fence) {
      const end = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
      if (end && end[1][0] === fence[0] && end[1].length >= fence.length) fence = undefined;
      return '';
    }
    if (raw) {
      if (new RegExp('</' + raw + '\\s*>', 'i').test(line)) raw = undefined;
      return '';
    }
    if (!comment && /^(?: {4}|\t)/.test(line)) return '';
    const rawStart = !comment && /^ {0,3}<(pre|script|style|textarea)(?:\s|>)/i.exec(line);
    if (rawStart) {
      if (!new RegExp('</' + rawStart[1] + '\\s*>', 'i').test(line)) raw = rawStart[1];
      return '';
    }
    // CommonMark 0.31.2 fences take precedence over prose/comment parsing.
    const opening = !comment && /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (opening && !(opening[1][0] === '`' && opening[2].includes('`'))) { fence = opening[1]; return ''; }
    // A comment opener inside a supported quoted link title is rendered title text.
    // Escaped links do not establish a title boundary.
    const titles = [...line.matchAll(INLINE_LINK)].filter(match =>
      (/\\+$/.exec(line.slice(0, match.index))?.[0].length ?? 0) % 2 === 0 && match.indices.groups.title)
      .map(match => match.indices.groups.title);
    // Preserve line numbers and columns while removing comments across lines.
    let visible = '', offset = 0;
    while (offset < line.length) {
      if (!comment && line[offset] === '`') {
        const run = /^`+/.exec(line.slice(offset))[0];
        let close = line.indexOf(run, offset + run.length);
        while (close >= 0 && (line[close - 1] === '`' || line[close + run.length] === '`')) close = line.indexOf(run, close + run.length);
        if (close >= 0) {
          visible += line.slice(offset, close + run.length);
          offset = close + run.length;
          continue;
        }
      }
      if (!comment && (!line.startsWith('<!--', offset) ||
          titles.some(([start, end]) => start <= offset && offset < end))) { visible += line[offset++]; continue; }
      const token = line.indexOf(comment ? '-->' : '<!--', offset);
      if (token < 0) { visible += comment ? ' '.repeat(line.length - offset) : line.slice(offset); break; }
      const end = token + (comment ? 3 : 4);
      visible += (comment ? ' '.repeat(token - offset) : line.slice(offset, token)) + ' '.repeat(end - token);
      comment = !comment; offset = end;
    }
    if (raw) {
      if (new RegExp('</' + raw + '\\s*>', 'i').test(visible)) raw = undefined;
      return '';
    }
    const html = /^ {0,3}<(pre|script|style|textarea)(?:\s|>)/i.exec(visible);
    if (html) {
      if (!new RegExp('</' + html[1] + '\\s*>', 'i').test(visible)) raw = html[1];
      return '';
    }
    if (/^(?: {4}|\t)/.test(visible)) return '';
    const start = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(visible);
    if (start && !(start[1][0] === '`' && start[2].includes('`'))) { fence = start[1]; return ''; }
    return visible;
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
const TEMPLATE = '.ai/tasks/TEMPLATE.md';
// Shared, source-offset extraction for the supported single-line inline grammar.
// Masking keeps UTF-16 offsets identical to source, including CRLF and code spans.
function supportedLinks(source) {
  const original = source.split(/\r?\n/), visible = prose(source);
  const result = [];
  let offset = 0;
  for (let lineNumber = 0; lineNumber < original.length; lineNumber++) {
    const line = original[lineNumber];
    let mask = (visible[lineNumber] ?? '').padEnd(line.length, ' ');
    // A code span closes only at a complete run of exactly the opening length.
    for (let i = 0; i < mask.length;) {
      if (mask[i] !== '`') { i++; continue; }
      let end = i + 1;
      while (mask[end] === '`') end++;
      const width = end - i;
      let close = end;
      while (close < mask.length) {
        if (mask[close] !== '`') { close++; continue; }
        let after = close + 1;
        while (mask[after] === '`') after++;
        if (after - close === width) break;
        close = after;
      }
      if (close === mask.length) { i = end; continue; }
      mask = mask.slice(0, i) + ' '.repeat(close + width - i) + mask.slice(close + width);
      i = close + width;
    }
    for (const match of mask.matchAll(INLINE_LINK)) {
      const prefix = mask.slice(0, match.index);
      if ((/\\+$/.exec(prefix)?.[0].length ?? 0) % 2) continue;
      const target = match[1] ?? match[2];
      const angle = match[1] !== undefined;
      const opening = match[0].indexOf('](') + 2;
      const leading = /^\s*/.exec(match[0].slice(opening))[0].length;
      const start = offset + match.index + opening + leading + (angle ? 1 : 0);
      result.push({ target, start, end: start + target.length, angle,
        image: match[0].startsWith('!'), line: lineNumber + 1 });
    }
    offset += line.length + (source.slice(offset + line.length, offset + line.length + 2) === '\r\n' ? 2 : 1);
  }
  return result;
}
function localTarget(raw) {
  const hash = raw.indexOf('#'), query = raw.indexOf('?');
  const stop = Math.min(...[hash, query, raw.length].filter(n => n >= 0));
  const part = decodeURIComponent(raw.slice(0, stop));
  const fragment = hash < 0 ? '' : decodeURIComponent(raw.slice(hash + 1));
  if (part.startsWith('/') || /[\\\x00-\x1f\x7f]/.test(part)) throw new Error('Invalid target');
  return { part, fragment, suffix: raw.slice(stop), directory: part.endsWith('/') || /(?:^|\/)\.\.?$/.test(part) };
}
const externalTarget = raw => /^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith('//');
export function placeTaskTemplate(source, destination) {
  if (!validPath(destination) || !destination.startsWith('.ai/tasks/') || !destination.endsWith('.md') || destination === TEMPLATE) throw new Error('Invalid task destination');
  if (!source.includes('<!-- placement-aware-task-template -->') || posix.dirname(destination) === posix.dirname(TEMPLATE)) return source;
  const edits = [];
  for (const link of supportedLinks(source)) {
    if (externalTarget(link.target)) continue;
    try {
      const { part, suffix, directory } = localTarget(link.target);
      if (!part) continue;
      const resolved = posix.normalize(posix.join(posix.dirname(TEMPLATE), part)).replace(/\/$/, '');
      if (resolved !== '.' && !validPath(resolved)) continue;
      const relative = posix.relative(posix.dirname(destination), resolved) || '.';
      const path = relative.split('/').map(segment => encodeURIComponent(segment)
        .replace(/[!'()*]/g, character => '%' + character.charCodeAt(0).toString(16).toUpperCase())).join('/');
      edits.push({ ...link, replacement: path + (directory && !path.endsWith('/') ? '/' : '') + suffix });
    } catch { /* Leave unsafe input visible for validation, without normalization. */ }
  }
  for (const edit of edits.reverse()) source = source.slice(0, edit.start) + edit.replacement + source.slice(edit.end);
  return source;
}
const WORKFLOW = '.ai/core/workflow.md';
const CONTRACTS = new Map(Object.entries({
  'AGENTS.md': ['## Start or resume a task', '## Git and publication'],
  'README.md': ['## Project vision'],
  'SECURITY.md': ['## Report a vulnerability'],
  '.ai/README.md': ['# TK Money AI context'],
  '.ai/current.md': ['# Current task'],
  '.ai/core/finance.md': ['# Finance rules'],
  [WORKFLOW]: ['### Startup discovery and checkpoint sync', '### Transfer acceptance evidence',
    '### Status and required-check mapping', '## Merge authorization'],
  [TEMPLATE]: ['## Required context', '## Scope and decisions', '## Current checkpoint', '## Validation and review', '## Handoff'],
  '.github/REVIEW_GUIDE.md': ['## Pre-PR owner confirmation', '## Pre-merge owner confirmation'],
  '.github/PROJECTS.md': ['## Status mapping', '## Tracking and checkpoints'],
  '.github/POST-MERGE-SYNC.md': ['## Non-merge completion'],
  '.github/PULL_REQUEST_TEMPLATE.md': ['## Purpose and scope', '## Validation', '## Review and merge'],
  'docs/commit-attribution-guard.md': ['## Changes to protected files'],
  'scripts/governance/README.md': ['## Assignment snapshot (version 2)', '## Results and trust boundary'],
  'src/data/AGENTS.md': ['# Data boundary instructions'],
  'src/features/AGENTS.md': ['# Feature implementation instructions'],
  'src/shared/AGENTS.md': ['# Shared UI and preference instructions'],
}));
// One code-owned inventory. Moving a required file requires a reviewed path,
// heading and inbound route update here plus corresponding regression fixtures.
for (const [path, headings] of CONTRACTS) CONTRACTS.set(path, { headings, targets: [] });
for (const [path, targets] of [
  ['AGENTS.md', ['.ai/README.md', '.ai/current.md', WORKFLOW, TEMPLATE, 'SECURITY.md']],
  ['.ai/README.md', ['AGENTS.md', '.ai/current.md', WORKFLOW, TEMPLATE]],
  [WORKFLOW, ['AGENTS.md', TEMPLATE]],
  ['.ai/current.md', [WORKFLOW]],
  [TEMPLATE, [WORKFLOW, '.github/REVIEW_GUIDE.md', '.github/POST-MERGE-SYNC.md']],
]) {
  CONTRACTS.set(path, { headings: CONTRACTS.get(path).headings, targets });
}

const fields = ['Task phase', 'Objective', 'Task / assignment ID', 'Planning / review agent',
  'Current implementation agent / coordinator', 'Previous agent / handoff state', 'Previous agent work',
  'Current agent work', 'Pending work / next action', 'Context / Development / Publication / Security',
  'Approval evidence', 'Branch / base SHA / observed HEAD', 'Last commit agent / SHA', 'PR / canonical tracker',
  'Checkpoint publication sync', 'PR creation decision', 'Project status / metadata', 'Project sync'];
const normalize = s => s.trim().replace(/\s+/g, ' ').toLowerCase();

// Optional Snapshot v2 assertions. These check a redacted coordinator receipt,
// never GitHub's Project, an owner decision, or the completeness of a live query.
export function checkProjectReconciliations(records) {
  const issues = [], add = (code, at) => issues.push({ code, at });
  if (!Array.isArray(records)) return [{ code: 'INVALID_PROJECT_RECONCILIATIONS', at: 'projectReconciliations' }];
  const seen = new Set();
  const allowed = {
    Backlog: ['Backlog', 'Ready', 'In Progress', 'In Review', 'Done', 'Blocked'],
    Ready: ['Ready', 'In Progress', 'In Review', 'Done', 'Backlog', 'Blocked'],
    'In Progress': ['In Progress', 'In Review', 'Done', 'Ready', 'Blocked'],
    'In Review': ['In Review', 'In Progress', 'Blocked', 'Done'],
    Blocked: ['Blocked', 'Backlog', 'Ready', 'In Progress', 'In Review'], Done: ['Done', 'Backlog'],
  };
  const time = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value) && !Number.isNaN(Date.parse(value));
  const publicUrl = value => typeof value === 'string' && /^https:\/\/github\.com\/im-tnyx\/(?:TK-Money|tnik)\/(?:issues|pull)\/[1-9]\d*$/.test(value);
  const onlyKeys = (value, keys) => Object.keys(value).every(key => keys.includes(key));
  // These are public assertions, not proof of semantic privacy or API provenance.
  // Validate each free-text field before it can enter a public coordinator receipt.
  const publicText = (value, limit) => text(value) && value.length <= limit &&
    /^[A-Za-z0-9 .,:;#()/+\-]+$/.test(value) &&
    !/https?:\/\//i.test(value) &&
    !/(?:PVT(?:I|F|SSF|IF)?_[A-Za-z0-9]+|github_pat_|gh[pousr]_[A-Za-z0-9]+|Bearer\s+\S+|https?:\/\/[^\s]*\/projects\/\d+\/(?:views|items)\/)/i.test(value);
  const safeReceipt = value => publicText(value, 240);
  const safeNarrative = value => publicText(value, 160);
  const publicEvidenceUrl = value => typeof value === 'string' &&
    /^https:\/\/github\.com\/im-tnyx\/(?:TK-Money|tnik)\/(?:issues|pull)\/[1-9]\d*(?:#(?:issuecomment-\d+|discussion_r\d+))?$/.test(value);
  const safeEvidence = value => publicText(value, 200) || publicEvidenceUrl(value);
  const safeTaskId = value => typeof value === 'string' && value.length <= 64 &&
    /^[A-Za-z][A-Za-z0-9]*(?:[.\-][A-Za-z0-9]+)*$/.test(value) &&
    !/^(?:PVT|gh[pousr](?:[.\-]|$)|github[.\-]pat)/i.test(value);
  const safeOwner = value => typeof value === 'string' && value.length <= 64 &&
    /^(?:@[A-Za-z0-9-]{1,39}|[A-Za-z][A-Za-z0-9-]*(?: [A-Za-z][A-Za-z0-9-]*){0,4})$/.test(value) &&
    !/^(?:PVT|gh[pousr](?:[.\-]|$)|github[.\-]pat|Bearer\s)/i.test(value);
  const safeAlias = (value, resource) => {
    if (typeof value !== 'string') return false;
    if (resource.kind === 'draft') return value === `Task ${resource.key} tracking item`;
    const number = resource.key.match(/\/(\d+)$/)?.[1];
    const label = resource.kind === 'pr' ? 'PR' : 'Issue';
    return Boolean(number && (value === `${label} ${number} tracking item` ||
      value === `${label} #${number} tracking item`));
  };
  const optional = (value, key, valid) => !Object.hasOwn(value, key) || valid(value[key]);
  const lifecyclePublic = l =>
    ['blockerReason', 'nextAction'].every(key => optional(l, key, safeNarrative)) &&
    ['ownerDecision', 'technicalReview', 'terminalEvidence'].every(key => optional(l, key, safeEvidence)) &&
    optional(l, 'responsibleOwner', safeOwner) &&
    ['reviewHead', 'approvedHead'].every(key => optional(l, key, sha)) &&
    optional(l, 'previousStatus', value => STATUSES.includes(value)) &&
    ['blockerResolved', 'scopeApproved', 'prerequisitesChecked', 'acceptanceDefined',
      'implementationStarted', 'reviewableCandidate', 'operationalVerified', 'hostedVerified',
      'implementationComplete', 'technicalAccepted', 'securityAccepted', 'acceptanceComplete',
      'outstandingAcceptance', 'operationalRequired', 'merged', 'ownerMergeAuthorized',
      'mergeRequired', 'postMergeVerified', 'reopened', 'scopeReassessed',
      'ownershipReassessed'].every(key => optional(l, key, value => typeof value === 'boolean'));
  // A receipt describes an observation. Even a well-formed receipt cannot
  // authorize a remote action. Preserve old records without reissuing them.
  const receiptIdentity = r => {
    const { key, repositoryId, ownerId } = r.resource;
    const names = new Set([key, r.ownerRiskDecision, r.lifecycle.ownerDecision,
      r.lifecycle.technicalReview, r.lifecycle.terminalEvidence]
      .filter(publicEvidenceUrl).map(url => url.split('/')[4]));
    if (names.size > 1) return false;
    if (!names.has('tnik') && repositoryId === undefined && ownerId === undefined) return true;
    return repositoryId === 1475367706 && ownerId === 271889561;
  };
  const publicShape = r => onlyKeys(r, ['taskId', 'resource', 'discovery', 'lifecycle', 'fields', 'sync',
    'publicReceipt', 'externalVerification', 'previousRisk', 'ownerRiskDecision']) &&
    safeTaskId(r.taskId) &&
    (r.resource.kind !== 'draft' || (safeTaskId(r.resource.key) && r.resource.key === r.taskId)) &&
    optional(r, 'previousRisk', value => RISKS.includes(value)) &&
    optional(r, 'ownerRiskDecision', safeEvidence) &&
    onlyKeys(r.resource, ['kind', 'key', 'repositoryId', 'ownerId']) && receiptIdentity(r) &&
    onlyKeys(r.discovery, ['activeComplete', 'archivedComplete', 'creationPlanned', 'matches']) &&
    r.discovery.matches.every(m => object(m) && onlyKeys(m, ['resourceKey', 'itemAlias', 'archived']) &&
      m.resourceKey === r.resource.key && safeAlias(m.itemAlias, r.resource)) &&
    onlyKeys(r.fields, ['risk', 'approval', 'evidence']) &&
    onlyKeys(r.sync, ['state', 'desired', 'observed', 'pendingFields', 'pendingReason',
      'lastSuccessfulAt', 'latestAttemptAt', 'latestAttemptResult', 'readBackAt']) &&
    r.sync.pendingFields.every(key => ['Status', 'Risk', 'Approval', 'Evidence'].includes(key)) &&
    onlyKeys(r.lifecycle, ['from', 'to', 'previousStatus', 'blockerResolved', 'blockerReason',
      'responsibleOwner', 'nextAction', 'scopeApproved', 'prerequisitesChecked',
      'acceptanceDefined', 'implementationStarted', 'reviewHead', 'reviewableCandidate',
      'ownerDecision', 'approvedHead', 'operationalVerified', 'hostedVerified',
      'implementationComplete', 'technicalAccepted', 'securityAccepted', 'acceptanceComplete',
      'outstandingAcceptance', 'operationalRequired', 'merged', 'ownerMergeAuthorized',
      'mergeRequired', 'postMergeVerified', 'technicalReview', 'terminalEvidence',
      'reopened', 'scopeReassessed', 'ownershipReassessed']) &&
    lifecyclePublic(r.lifecycle);
  for (const [i, r] of records.entries()) {
    const at = `projectReconciliations[${i}]`;
    if (!object(r) || !text(r.taskId) || !object(r.resource) || !['issue', 'pr', 'draft'].includes(r.resource.kind) ||
        !(r.resource.kind === 'draft' ? text(r.resource.key) && !r.resource.key.includes('/') :
          publicUrl(r.resource.key) && r.resource.key.includes(r.resource.kind === 'issue' ? '/issues/' : '/pull/')) ||
        !object(r.discovery) || typeof r.discovery.activeComplete !== 'boolean' || typeof r.discovery.archivedComplete !== 'boolean' ||
        !Array.isArray(r.discovery.matches) || typeof r.discovery.creationPlanned !== 'boolean' ||
        !object(r.lifecycle) || !STATUSES.includes(r.lifecycle.from) || !STATUSES.includes(r.lifecycle.to) ||
        !object(r.fields) || !RISKS.includes(r.fields.risk) || !APPROVALS.includes(r.fields.approval) ||
        !EVIDENCE.includes(r.fields.evidence) || !object(r.sync) ||
        !['READ_ONLY', 'PENDING', 'FAILED', 'SYNCED'].includes(r.sync.state) ||
        !object(r.sync.desired) || !object(r.sync.observed) || !Array.isArray(r.sync.pendingFields) ||
        !text(r.publicReceipt)) { add('INVALID_PROJECT_RECORD', at); continue; }
    const resourceKey = r.resource.key.replace('/im-tnyx/tnik/', '/im-tnyx/TK-Money/');
    if (seen.has(r.taskId) || seen.has(resourceKey)) add('DUPLICATE_PROJECT_RECORD', at);
    seen.add(r.taskId); seen.add(resourceKey);
    const d = r.discovery, l = r.lifecycle, f = r.fields, s = r.sync;
    if (!safeReceipt(r.publicReceipt) || !publicShape(r)) add('UNSAFE_PUBLIC_RECEIPT', at);
    if (!d.activeComplete || !d.archivedComplete) add('INCOMPLETE_PROJECT_DISCOVERY', at);
    if (d.matches.some(m => !object(m) || m.resourceKey !== r.resource.key || !text(m.itemAlias) || typeof m.archived !== 'boolean') ||
        d.matches.length > 1 || (d.matches.length && d.creationPlanned) ||
        (d.creationPlanned && (!d.activeComplete || !d.archivedComplete))) add('UNSAFE_PROJECT_CREATION', at);
    if (!allowed[l.from].includes(l.to)) add('INVALID_PROJECT_LIFECYCLE', at);
    if (l.from === 'Done' && l.to === 'Backlog' &&
        (l.reopened !== true || l.scopeReassessed !== true || l.ownershipReassessed !== true)) add('INVALID_PROJECT_REOPEN', at);
    if (l.from === 'Blocked' && l.to !== 'Blocked' &&
        (l.blockerResolved !== true || !STATUSES.includes(l.previousStatus) || ['Blocked', 'Done'].includes(l.previousStatus) ||
         (l.to !== l.previousStatus && l.to !== 'Backlog'))) add('BLOCKED_OVERWRITE', at);
    if (l.to === 'Blocked' && (!text(l.blockerReason) || !text(l.responsibleOwner) || !text(l.nextAction))) add('MISSING_PROJECT_BLOCKER', at);
    if (l.to === 'Ready' && (l.scopeApproved !== true || l.prerequisitesChecked !== true || l.acceptanceDefined !== true)) add('MISSING_PROJECT_PREREQUISITES', at);
    if (l.to === 'In Progress' && (l.scopeApproved !== true || l.implementationStarted !== true)) add('MISSING_PROJECT_IMPLEMENTATION', at);
    if (l.to === 'In Review' && (!sha(l.reviewHead) || l.reviewableCandidate !== true)) add('MISSING_PROJECT_REVIEW', at);
    // Direct forward jumps must carry the evidence of every omitted stage.
    if (l.from === 'Backlog' && ['In Progress', 'In Review', 'Done'].includes(l.to) &&
        (l.scopeApproved !== true || l.prerequisitesChecked !== true || l.acceptanceDefined !== true)) add('MISSING_PROJECT_PREREQUISITES', at);
    if (['Backlog', 'Ready'].includes(l.from) && ['In Review', 'Done'].includes(l.to) &&
        (l.scopeApproved !== true || l.implementationStarted !== true)) add('MISSING_PROJECT_IMPLEMENTATION', at);
    if (['Backlog', 'Ready', 'In Progress'].includes(l.from) && l.to === 'Done' &&
        (!sha(l.reviewHead) || l.reviewableCandidate !== true)) add('MISSING_PROJECT_REVIEW', at);
    if (f.approval === 'Approved' && (!text(l.ownerDecision) || !sha(l.approvedHead) || l.approvedHead !== l.reviewHead)) add('UNSUPPORTED_PROJECT_APPROVAL', at);
    if (f.approval === 'Rejected' && !['Blocked', 'Backlog'].includes(l.to)) add('INVALID_PROJECT_FIELDS', at);
    if (f.evidence === 'Operational verified' && l.operationalVerified !== true) add('UNSUPPORTED_PROJECT_EVIDENCE', at);
    if (f.evidence === 'Hosted verified' && l.hostedVerified !== true) add('UNSUPPORTED_PROJECT_EVIDENCE', at);
    if (RISKS.includes(r.previousRisk) && ['High', 'Critical'].includes(r.previousRisk) &&
        RISKS.indexOf(f.risk) < RISKS.indexOf(r.previousRisk) && !text(r.ownerRiskDecision)) add('UNAUTHORIZED_RISK_DOWNGRADE', at);
    if (r.externalVerification !== 'REPORTED') add('UNSUPPORTED_EXTERNAL_VERIFICATION', at);
    if (l.to === 'Done' && (l.implementationComplete !== true || l.technicalAccepted !== true ||
        l.securityAccepted !== true || l.acceptanceComplete !== true || l.outstandingAcceptance !== false ||
        (l.mergeRequired === true && l.postMergeVerified !== true) || (l.operationalRequired === true && l.operationalVerified !== true) ||
        !['Approved', 'Not required'].includes(f.approval) || ['Not run', 'Incomplete'].includes(f.evidence) ||
        !sha(l.reviewHead) || !text(l.technicalReview) ||
        (l.mergeRequired === false && !text(l.terminalEvidence)) ||
        (l.mergeRequired !== false && (l.mergeRequired !== true || l.merged !== true || l.ownerMergeAuthorized !== true)))) {
      add('PREMATURE_PROJECT_DONE', at);
    }
    const keys = Object.keys(s.desired);
    if (keys.some(k => !['Status', 'Risk', 'Approval', 'Evidence'].includes(k)) ||
        Object.keys(s.observed).some(k => !['Status', 'Risk', 'Approval', 'Evidence'].includes(k)) ||
        (s.desired.Status !== undefined && s.desired.Status !== l.to) ||
        (s.desired.Risk !== undefined && s.desired.Risk !== f.risk) ||
        (s.desired.Approval !== undefined && s.desired.Approval !== f.approval) ||
        (s.desired.Evidence !== undefined && s.desired.Evidence !== f.evidence) ||
        (l.to === 'Done' && s.desired.Status !== 'Done') ||
        keys.some(k => k === 'Status' && !STATUSES.includes(s.desired[k])) ||
        keys.some(k => k === 'Risk' && !RISKS.includes(s.desired[k])) ||
        keys.some(k => k === 'Approval' && !APPROVALS.includes(s.desired[k])) ||
        keys.some(k => k === 'Evidence' && !EVIDENCE.includes(s.desired[k]))) add('INVALID_PROJECT_FIELD_DELTA', at);
    for (const [key, value] of Object.entries(s.observed)) {
      const options = { Status: STATUSES, Risk: RISKS, Approval: APPROVALS, Evidence: EVIDENCE }[key];
      if (!options?.includes(value)) add('INVALID_PROJECT_OBSERVED_FIELD', at);
    }
    const pending = keys.filter(k => s.observed[k] !== s.desired[k]).sort();
    if (new Set(s.pendingFields).size !== s.pendingFields.length ||
        JSON.stringify([...s.pendingFields].sort()) !== JSON.stringify(pending)) add('INVALID_PROJECT_PENDING_FIELDS', at);
    if (s.lastSuccessfulAt !== null && !time(s.lastSuccessfulAt)) add('INVALID_PROJECT_SYNC_TIME', at);
    if (s.latestAttemptAt !== null && !time(s.latestAttemptAt)) add('INVALID_PROJECT_SYNC_TIME', at);
    if (s.readBackAt !== null && !time(s.readBackAt)) add('INVALID_PROJECT_SYNC_TIME', at);
    if (time(s.latestAttemptAt) && time(s.lastSuccessfulAt) && Date.parse(s.lastSuccessfulAt) > Date.parse(s.latestAttemptAt) && s.state !== 'SYNCED') add('INVALID_PROJECT_SYNC_TIME', at);
    if (s.state === 'READ_ONLY') {
      if (s.latestAttemptAt !== null || s.latestAttemptResult !== null || keys.length || s.readBackAt !== null) add('INVALID_READ_ONLY_SYNC', at);
    } else if (s.state === 'PENDING' && s.latestAttemptAt === null && s.latestAttemptResult === null) {
      if (s.readBackAt !== null) add('INVALID_PROJECT_ATTEMPT', at);
    } else if (!time(s.latestAttemptAt) || !['SUCCESS', 'FAILED', 'UNKNOWN'].includes(s.latestAttemptResult) ||
        (s.state === 'FAILED' && s.latestAttemptResult !== 'FAILED') ||
        (s.state === 'PENDING' && s.latestAttemptResult === 'FAILED')) add('INVALID_PROJECT_ATTEMPT', at);
    const pendingReasons = ['SCHEMA_UNAVAILABLE', 'ACCESS_UNAVAILABLE', 'DISCOVERY_INCOMPLETE', 'READBACK_UNAVAILABLE', 'CONFLICT'];
    if (s.pendingReason !== undefined && (s.state !== 'PENDING' || !pendingReasons.includes(s.pendingReason) ||
        (s.pendingReason === 'DISCOVERY_INCOMPLETE' && d.activeComplete && d.archivedComplete) ||
        (s.pendingReason === 'READBACK_UNAVAILABLE' && time(s.readBackAt)))) add('UNJUSTIFIED_PROJECT_PENDING', at);
    if (s.state === 'PENDING' && !pending.length && !pendingReasons.includes(s.pendingReason)) add('UNJUSTIFIED_PROJECT_PENDING', at);
    if (s.state === 'FAILED' && !pending.length) add('UNJUSTIFIED_PROJECT_PENDING', at);
    if (time(s.readBackAt) && time(s.latestAttemptAt) && Date.parse(s.readBackAt) < Date.parse(s.latestAttemptAt)) add('STALE_PROJECT_READBACK', at);
    if (s.state === 'SYNCED' && (pending.length || d.matches.length !== 1 || d.creationPlanned || !d.activeComplete || !d.archivedComplete ||
        !STATUSES.includes(s.observed.Status) || s.observed.Status !== l.to ||
        Object.entries(s.observed).some(([key, value]) =>
          ({ Risk: f.risk, Approval: f.approval, Evidence: f.evidence })[key] !== undefined &&
          ({ Risk: f.risk, Approval: f.approval, Evidence: f.evidence })[key] !== value) ||
        s.latestAttemptResult !== 'SUCCESS' || !time(s.readBackAt) || !time(s.lastSuccessfulAt) ||
        s.lastSuccessfulAt !== s.readBackAt || Date.parse(s.readBackAt) < Date.parse(s.latestAttemptAt))) add('UNVERIFIED_PROJECT_SYNC', at);
    if (s.state !== 'SYNCED' && l.to === 'Done') add('PROJECT_SYNC_PENDING_COMPLETION', at);
  }
  return issues;
}

function checkStructure(path, lines, issues) {
  const report = (code, expected) => issues.push({ code, path, expected });
  const titles = new Set(lines.filter(l => /^ {0,3}#{1,6}\s/.test(l))
    .map(l => normalize(l.replace(/\s+#+\s*$/, ''))));
  for (const title of CONTRACTS.get(path)?.headings ?? []) {
    if (!titles.has(normalize(title))) report('MISSING_HEADING', title);
  }
  if (path !== TEMPLATE) return;
  const tables = [
    ['', 'Field|Value'],
    ['## Current checkpoint', 'Agent / session|Contribution / completed work|State|Commit / evidence'],
    ['## Validation and review', 'Criterion / check|Actual outcome|Tested SHA / environment|Evidence or gap'],
  ];
  const cells = line => /^ {0,3}\|.*\|\s*$/.test(line)
    ? line.trim().slice(1, -1).split(/(?<!\\)\|/).map(normalize) : [];
  let section = '', rows = [], acceptance = false;
  const found = new Set();
  for (let i = 0; i < lines.length; i++) {
    if (/^ {0,3}##\s/.test(lines[i])) section = normalize(lines[i].replace(/\s+#+\s*$/, ''));
    if (section === '## scope and decisions' && /^ {0,3}- .*\bacceptance criteria\b/i.test(lines[i])) acceptance = true;
    const header = cells(lines[i]);
    if (!header.length) continue;
    const contract = tables.find(([title, labels]) => normalize(title) === section && normalize(labels) === header.join('|'));
    if (!contract) continue;
    const rule = cells(lines[i + 1] ?? '');
    if (rule.length !== header.length || !rule.every(cell => /^:?-{3,}:?$/.test(cell))) continue;
    const data = [];
    for (let j = i + 2; j < lines.length; j++) {
      const row = cells(lines[j]);
      if (!row.length) break;
      data.push(row);
    }
    if (!data.length || data.some(row => row.length !== header.length || !row.every(text))) {
      report('INVALID_TEMPLATE_ROW', contract[1]);
    }
    if (found.has(contract)) report('DUPLICATE_TABLE', contract[1]);
    found.add(contract);
    if (!section) rows = data;
  }
  for (const table of tables) if (!found.has(table)) report('MISSING_TABLE', table[1]);
  for (const field of fields) {
    const matches = rows.filter(row => row[0] === normalize(field));
    if (matches.length !== 1 || !matches[0][1]) report('INVALID_TEMPLATE_FIELD', field);
    if (field === 'Task phase' && !/\bblocked\b/.test(matches[0]?.[1] ?? '')) report('MISSING_BLOCKED_PHASE', field);
  }
  if (!acceptance) report('MISSING_ACCEPTANCE', 'Acceptance criteria');
}

const governanceDoc = p => p.endsWith('.md') && (p === 'AGENTS.md' || p.endsWith('/AGENTS.md') ||
  p.startsWith('.ai/') || p.startsWith('.github/'));
export function checkDocs(git, ref, requested = [], templateAt, tasks = []) {
  const tree = git.tree(ref), issues = [], anchors = new Map();
  const paths = [...new Set(requested.length ? requested : [...CONTRACTS.keys(), ...[...tree.keys()].filter(governanceDoc)])].sort();
  if (templateAt && !paths.includes(TEMPLATE)) paths.push(TEMPLATE);
  for (const task of tasks) if (!paths.includes(task)) paths.push(task);
  let links = 0, checkedAnchors = 0;
  for (const path of paths) {
    if (!validPath(path) || !path.endsWith('.md') || !regular(tree.get(path))) {
      issues.push({ code: 'MISSING_DOC', path, expected: 'regular committed Markdown blob' }); continue;
    }
    const lines = prose(git.read(ref, path));
    if (!lines.some(text)) issues.push({ code: 'EMPTY_DOC', path });
    checkStructure(path, lines, issues);
    if (tasks.includes(path)) {
      if (!path.startsWith('.ai/tasks/') || path === TEMPLATE) issues.push({ code: 'INVALID_ACTIVE_TASK', path });
      for (const title of ['## Scope and decisions', '## Current checkpoint', '## Validation and review', '## Handoff']) {
        if (!lines.some(line => normalize(line) === normalize(title))) issues.push({ code: 'MISSING_TASK_SECTION', path, expected: title });
      }
      // Modern records use the existing template's metadata prompts. This mode
      // checks presence only, never authenticity, freshness or authorization.
      for (const field of fields) {
        const rows = lines.filter(line => /^ {0,3}\|/.test(line)).map(line => line.trim().slice(1, -1).split(/(?<!\\)\|/));
        const matches = rows.filter(row => normalize(row[0]) === normalize(field));
        if (matches.length !== 1 || !text(matches[0][1])) issues.push({ code: 'INVALID_TASK_FIELD', path, expected: field });
      }
    }
    const routes = scan(path, lines);
    for (const target of CONTRACTS.get(path)?.targets ?? []) {
      if (!routes.has(target)) issues.push({ code: 'MISSING_AUTHORITY_LINK', path, target });
    }
    if (path === TEMPLATE) {
      const copy = templateAt ?? '.ai/tasks/example.md';
      const parents = copy.split('/').slice(0, -1);
      const unsafeParent = parents.some((_, i) => {
        const entry = tree.get(parents.slice(0, i + 1).join('/'));
        return entry && entry.type !== 'tree';
      });
      if (unsafeParent || !validPath(copy) || !copy.startsWith('.ai/tasks/') || !copy.endsWith('.md') || copy === TEMPLATE ||
          (tree.has(copy) && !regular(tree.get(copy)))) {
        issues.push({ code: 'INVALID_TASK_LOCATION', path: copy });
      } else scan(copy, prose(placeTaskTemplate(git.read(ref, path), copy)), true);
    }
  }
  return { docs: paths.length, links, anchors: checkedAnchors, issues };

  function scan(path, lines, copy = false) {
    const routes = new Set();
    const localAnchors = copy ? headings(lines.join('\n')) : null;
    for (const link of supportedLinks(lines.join('\n'))) {
        const raw = link.target;
        if (externalTarget(raw)) continue;
        links++;
        const finding = (code, target) => issues.push({ code, path, line: link.line, target, ...(copy ? { source: TEMPLATE } : {}) });
        let target, fragment, directory;
        try {
          const local = localTarget(raw);
          ({ fragment, directory } = local);
          target = local.part ? posix.normalize(posix.join(posix.dirname(path), local.part)).replace(/\/$/, '') : path;
          if (target !== '.' && !validPath(target)) throw new Error('Invalid target');
        } catch { finding('INVALID_LINK'); continue; }
        if (copy && target === path) {
          if (directory) finding('BROKEN_LINK', target);
          else if (fragment) {
            checkedAnchors++;
            if (!localAnchors.has(fragment)) finding('BROKEN_ANCHOR', target + '#' + fragment);
          }
          continue;
        }
        const entry = target === '.' ? { type: 'tree' } : tree.get(target);
        if (!entry || (directory && entry.type !== 'tree') || (entry.type !== 'tree' && !regular(entry))) { finding('BROKEN_LINK', target); continue; }
        if (!link.image) routes.add(target);
        if (fragment && regular(entry) && target.endsWith('.md')) {
          if (!anchors.has(target)) anchors.set(target, headings(git.read(ref, target)));
          checkedAnchors++;
          if (!anchors.get(target).has(fragment)) finding('BROKEN_ANCHOR', `${target}#${fragment}`);
        }
    }
    return routes;
  }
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
  if (snapshot.projectReconciliations !== undefined) {
    issues.push(...checkProjectReconciliations(snapshot.projectReconciliations));
    if (Array.isArray(snapshot.projectReconciliations)) {
      for (const [i, r] of snapshot.projectReconciliations.entries()) {
        if (object(r) && !tasks.has(r.taskId)) add('PROJECT_TASK_NOT_IN_INVENTORY', `projectReconciliations[${i}]`);
        const a = tasks.get(r?.taskId);
        if (a && r?.lifecycle?.reviewHead && r.lifecycle.reviewHead !== a.head) add('STALE_PROJECT_REVIEW_HEAD', `projectReconciliations[${i}]`);
        if (a && r?.lifecycle?.to === 'Done' && (a.state !== 'Active' || a.outcome !== 'PASS' ||
            a.acceptanceVerified !== true || a.base !== main || !Array.isArray(a.requiredChecks) ||
            !Array.isArray(a.checks) || a.requiredChecks.some(name =>
              !a.checks.some(check => check?.name === name && check.result === 'PASS')))) {
          add('PREMATURE_PROJECT_DONE', `projectReconciliations[${i}]`);
        }
        const t = snapshot.transitions.find(t => t?.taskId === r?.taskId);
        if (t && (t.from !== r.lifecycle?.from || t.to !== r.lifecycle?.to ||
            (t.applied && r.sync?.state !== 'SYNCED') ||
            (t.projectSync === 'VERIFIED' && r.sync?.state !== 'SYNCED'))) add('PROJECT_TRANSITION_MISMATCH', `projectReconciliations[${i}]`);
      }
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

export function audit(git, { ref = 'HEAD', paths = [], templateAt, tasks = [], docsOnly = false, snapshot } = {}) {
  const commit = git.resolve(ref);
  const docs = checkDocs(git, commit, paths, templateAt, tasks);
  const evidence = docsOnly ? null : checkSnapshot(git, snapshot);
  const issues = [...docs.issues, ...list(evidence?.issues)];
  const status = issues.length ? 'FAIL' : evidence?.incomplete ? 'INCOMPLETE' : 'PASS';
  return { mode: docsOnly ? 'docs-only' : 'snapshot', ref: commit, status,
    coverage: 'Local Git objects, net committed path diffs and supplied assertions only; no live authority, inventory, exclusive lock or Project verification',
    selection: paths.length ? 'focused' : 'inventory',
    blockedAssignments: list(snapshot?.assignments).flatMap((a, i) => a?.outcome === 'BLOCKED' ? [i] : []),
    unavailableChecks: list(snapshot?.assignments).flatMap((a, i) => list(a?.checks).flatMap((c, j) =>
      c?.result === 'UNAVAILABLE' ? [`assignments[${i}].checks[${j}]`] : [])),
    docs: docs.docs, links: docs.links, anchors: docs.anchors, assignments: evidence?.assignments ?? null,
    transitions: evidence?.transitions ?? null, issues };
}

function cli() {
  try {
    const args = process.argv.slice(2), options = { paths: [], tasks: [] };
    if (args.length === 1 && ['-h', '--help'].includes(args[0])) {
      console.log(`Usage: node scripts/governance/check.mjs (--docs-only | --snapshot FILE)
  [--ref HEAD_OR_FULL_SHA] [--path MARKDOWN ...] [--template-at TASK_PATH] [--task CURRENT_TASK_PATH ...]
Default: committed inventory. Repeat --path for a focused scan.
Example: node scripts/governance/check.mjs --docs-only --template-at .ai/tasks/example.md
Exit 0 consistent, 1 findings, 2 incomplete inventory or unavailable input/Git evidence.`);
      return 0;
    }
    let input;
    while (args.length) {
      const flag = args.shift();
      if (flag === '--docs-only' && !options.docsOnly) options.docsOnly = true;
      else if (flag === '--snapshot' && !input && args[0] && !args[0].startsWith('--')) input = args.shift();
      else if (flag === '--ref' && !options.ref && args[0] && !args[0].startsWith('--')) options.ref = args.shift();
      else if (flag === '--template-at' && !options.templateAt && args[0] && !args[0].startsWith('--')) options.templateAt = args.shift();
      else if (flag === '--task' && args[0] && !args[0].startsWith('--')) options.tasks.push(args.shift());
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
