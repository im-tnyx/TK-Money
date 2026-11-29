import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireImmutablePRChangedPaths } from './verify-pr-preview-pr-snapshot.mjs';

const repository = 'im-tnyx/TK-Money';
const repositoryId = 1475367706;
const owner = 'im-tnyx';
const ownerId = 271889561;
const sha = /^[0-9a-f]{40}$/;
const positive = /^[1-9][0-9]*$/;
const allowed = /^(?:(?:src|assets|tests|docs|\.ai)\/.+|README\.md|DESIGN\.md|CHANGELOG\.md)$/;
const sameRepo = (repo) => repo?.id === repositoryId && repo.full_name === repository;
const isOwner = (user) => user?.id === ownerId && user.login === owner;
const isSha = (value) => typeof value === 'string' && sha.test(value);
const hasPreviewLabel = (pr) => pr.labels.some((label) => label.name === 'tk-preview');

function requireCondition(condition, reason) {
  if (!condition) throw new Error(reason);
}

function requirePR(pr, number) {
  requireCondition(pr?.number === number && pr.state === 'open' &&
    Number.isSafeInteger(pr.user?.id) && pr.user.id > 0 &&
    typeof pr.user.login === 'string' && pr.user.login &&
    sameRepo(pr.head?.repo) && sameRepo(pr.base?.repo) && pr.base.ref === 'main' &&
    typeof pr.head.ref === 'string' && pr.head.ref && pr.head.ref !== 'main' &&
    isSha(pr.head.sha) && isSha(pr.base.sha) &&
    Array.isArray(pr.labels) && pr.labels.every((label) => typeof label?.name === 'string' && label.name) &&
    Number.isSafeInteger(pr.changed_files) && pr.changed_files >= 0,
  'PR metadata denied.');
}

export function authorizePreview(event, context, api, expected) {
  requireCondition(sameRepo(event?.repository) && isOwner(event.repository.owner) &&
    context.ref === 'refs/heads/main' && context.attempt === '1',
  'Repository, trusted ref or attempt denied.');

  let number;
  let pushed;
  if (context.event === 'workflow_dispatch') {
    requireCondition(isOwner(event.sender) && context.actor === owner &&
      context.triggeringActor === owner && event.inputs?.operation === 'codespaces_live' &&
      typeof event.inputs.pr_number === 'string' && positive.test(event.inputs.pr_number) && ['all', 'ios', 'android'].includes(event.inputs.platform),
    'Manual preview request denied.');
    number = Number(event.inputs.pr_number);
  } else {
    requireCondition(context.event === 'pull_request_target' &&
      ['synchronize', 'labeled'].includes(event.action) &&
      (event.action !== 'labeled' || event.label?.name === 'tk-preview') &&
      isOwner(event.sender) && context.actor === owner && context.triggeringActor === owner,
    'Automatic preview event denied.');
    number = event.pull_request?.number;
    requirePR(event.pull_request, number);
    requireCondition(isOwner(event.pull_request.user), 'Automatic preview author denied.');
    // This is also checked before GitHub allocates a runner. Retain the
    // read-only check for direct use and a label removal racing with delivery.
    if (!hasPreviewLabel(event.pull_request) && !expected) return { approved: false };
    pushed = event.pull_request.head;
  }
  requireCondition(Number.isSafeInteger(number) && number > 0, 'Invalid PR number.');
  const captured = api(`pulls/${number}`);
  requirePR(captured, number);
  const { head, base } = captured;
  requireCondition(!pushed || (pushed.sha === head.sha && pushed.ref === head.ref), 'Stale PR event.');
  requireCondition(!expected || (expected.number === number && expected.head === head.sha &&
    expected.base === base.sha), 'Approved PR moved.');
  if (pushed && !expected && !hasPreviewLabel(captured)) return { approved: false };
  requireCondition(isOwner(captured.user) && hasPreviewLabel(captured),
    'PR identity or label denied.');
  const compare = api(`compare/${base.sha}...${head.sha}?per_page=100`);
  requireCondition(isSha(compare?.merge_base_commit?.sha) &&
    (!expected || expected.mergeBase === compare.merge_base_commit.sha), 'Merge base mismatch.');
  const active = api('issues?state=open&labels=tk-preview&per_page=100', true)
    .filter((issue) => issue.pull_request);
  requireCondition(active.length === 1 && active[0].number === number, 'Active preview is ambiguous or missing.');
  const current = api(`pulls/${number}`);
  requirePR(current, number);
  requireCondition(isOwner(current.user) && hasPreviewLabel(current), 'PR identity or label changed.');
  const paths = requireImmutablePRChangedPaths(captured, compare, current, head.sha, base.sha);
  requireCondition(paths.every((path) => allowed.test(path)), 'Disallowed preview path.');

  return { approved: true, number, head: head.sha, base: base.sha, mergeBase: compare.merge_base_commit.sha, captured, compare };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const env = process.env;
    const expected = process.argv[2] === '--revalidate' ? {
      number: Number(env.APPROVED_PR), head: env.APPROVED_HEAD,
      base: env.APPROVED_BASE, mergeBase: env.APPROVED_MERGE_BASE,
    } : undefined;
    const api = (path, paginate) => {
      const args = paginate ? ['--paginate', '--slurp'] : [];
      const json = JSON.parse(execFileSync('gh', ['api', ...args, `repos/${repository}/${path}`], {
        encoding: 'utf8', timeout: 20_000, maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
      }));
      if (!paginate) return json;
      if (!Array.isArray(json) || json.length === 0 || !json.every(Array.isArray)) {
        throw new Error('Incomplete API pagination.');
      }
      return json.flat();
    };
    const result = authorizePreview(JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')), {
      event: env.GITHUB_EVENT_NAME, ref: env.GITHUB_REF, attempt: env.GITHUB_RUN_ATTEMPT,
      actor: env.GITHUB_ACTOR, triggeringActor: env.TRIGGERING_ACTOR,
    }, api, expected);
    if (!result.approved) {
      appendFileSync(env.GITHUB_OUTPUT, 'approved=false\n');
    } else {
      if (expected) {
        writeFileSync(join(env.RUNNER_TEMP, 'preview-pr.json'), JSON.stringify(result.captured), { mode: 0o600 });
        writeFileSync(join(env.RUNNER_TEMP, 'immutable-pr-compare.json'), JSON.stringify(result.compare), { mode: 0o600 });
      }
      appendFileSync(env.GITHUB_OUTPUT, [
        'approved=true', `pr_number=${result.number}`, `head_sha=${result.head}`,
        `base_sha=${result.base}`, `merge_base=${result.mergeBase}`, '',
      ].join('\n'));
    }
  } catch {
    console.error('::error::Codespaces preview authorization failed.');
    process.exitCode = 1;
  }
}
