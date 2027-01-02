import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireImmutablePRChangedPaths } from './verify-pr-preview-pr-snapshot.mjs';
import { isAllowedPreviewPath } from './verify-preview-source-tree.mjs';

import { actionsRepository, matchesRepository, OWNER as owner, OWNER_ID as ownerId } from '../../../scripts/native/repository-identity.mjs';
const sha = /^[0-9a-f]{40}$/;
const positive = /^[1-9][0-9]*$/;
const isOwner = (user) => user?.id === ownerId && user.login === owner;
const isSha = (value) => typeof value === 'string' && sha.test(value);

class PreviewAuthorizationError extends Error {}

function requireCondition(condition, reason) {
  if (!condition) throw new PreviewAuthorizationError(reason);
}

function requirePR(pr, number, repository) {
  requireCondition(pr?.number === number && pr.state === 'open' &&
    Number.isSafeInteger(pr.user?.id) && pr.user.id > 0 &&
    typeof pr.user.login === 'string' && pr.user.login &&
    matchesRepository(pr.head?.repo, repository) && matchesRepository(pr.base?.repo, repository) && pr.base.ref === 'main' &&
    typeof pr.head.ref === 'string' && pr.head.ref && pr.head.ref !== 'main' &&
    isSha(pr.head.sha) && isSha(pr.base.sha) &&
    Number.isSafeInteger(pr.changed_files) && pr.changed_files >= 0,
  'PR metadata denied.');
}

export function authorizePreview(event, context, api, expected) {
  const repository = event?.repository?.full_name;
  requireCondition(matchesRepository(event?.repository, repository) && isOwner(event.repository.owner) &&
    context.ref === 'refs/heads/main' && context.attempt === '1',
  'Repository, trusted ref or attempt denied.');

  // Explicit owner dispatch replaces label-based authorization. Never let an
  // unlabeled PR event select the privileged preview Codespace.
  requireCondition(context.event === 'workflow_dispatch' &&
    isOwner(event.sender) && context.actor === owner &&
    context.triggeringActor === owner && event.inputs?.operation === 'codespaces_live' &&
    typeof event.inputs.pr_number === 'string' && positive.test(event.inputs.pr_number) &&
    ['all', 'ios', 'android'].includes(event.inputs.platform),
  'PREVIEW_DISPATCH_DENIED: Manual preview request denied.');
  return selectOwnerPreview(Number(event.inputs.pr_number), api, expected, repository);
}

// Shared immutable source policy. Production must first establish trusted
// dispatch; the owner-run candidate tester separately verifies its actual
// authenticated owner and dedicated Codespace identity.
export function selectOwnerPreview(number, api, expected, repository) {
  requireCondition(Number.isSafeInteger(number) && number > 0, 'Invalid PR number.');
  const captured = api(`pulls/${number}`);
  const name = repository ?? captured?.base?.repo?.full_name;
  requirePR(captured, number, name);
  const { head, base } = captured;
  requireCondition(isOwner(captured.user), 'PR identity denied.');
  requireCondition(!expected || (expected.number === number && expected.head === head.sha &&
    expected.base === base.sha), 'Approved PR moved.');
  const compare = api(`compare/${base.sha}...${head.sha}?per_page=100`);
  requireCondition(isSha(compare?.merge_base_commit?.sha) &&
    (!expected || expected.mergeBase === compare.merge_base_commit.sha), 'Merge base mismatch.');
  const current = api(`pulls/${number}`);
  requirePR(current, number, name);
  requireCondition(isOwner(current.user), 'PR identity changed.');
  let paths;
  try {
    paths = requireImmutablePRChangedPaths(captured, compare, current, head.sha, base.sha);
  } catch {
    throw new PreviewAuthorizationError('PREVIEW_SNAPSHOT_DENIED: Immutable PR comparison or snapshot verification failed.');
  }
  requireCondition(paths.every(isAllowedPreviewPath), 'Disallowed preview path.');

  return { approved: true, number, head: head.sha, base: base.sha, mergeBase: compare.merge_base_commit.sha, captured, compare };
}

if (import.meta.url.startsWith('file:') && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const env = process.env;
    const repository = actionsRepository(env);
    const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
    requireCondition(matchesRepository(event?.repository, repository), 'Repository context mismatch.');
    const expected = process.argv[2] === '--revalidate' ? {
      number: Number(env.APPROVED_PR), head: env.APPROVED_HEAD,
      base: env.APPROVED_BASE, mergeBase: env.APPROVED_MERGE_BASE,
    } : undefined;
    const api = (path) => {
      try {
        return JSON.parse(execFileSync('gh', ['api', '--hostname', 'github.com', `repos/${repository}/${path}`], {
          encoding: 'utf8', timeout: 20_000, maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
        }));
      } catch {
        throw new PreviewAuthorizationError('PREVIEW_API_FAILED: GitHub metadata request failed.');
      }
    };
    const result = authorizePreview(event, {
      event: env.GITHUB_EVENT_NAME, ref: env.GITHUB_REF, attempt: env.GITHUB_RUN_ATTEMPT,
      actor: env.GITHUB_ACTOR, triggeringActor: env.TRIGGERING_ACTOR,
    }, api, expected);
    {
      if (expected) {
        writeFileSync(join(env.RUNNER_TEMP, 'preview-pr.json'), JSON.stringify(result.captured), { mode: 0o600 });
        writeFileSync(join(env.RUNNER_TEMP, 'immutable-pr-compare.json'), JSON.stringify(result.compare), { mode: 0o600 });
      }
      appendFileSync(env.GITHUB_OUTPUT, [
        'approved=true', `pr_number=${result.number}`, `head_sha=${result.head}`,
        `base_sha=${result.base}`, `merge_base=${result.mergeBase}`, '',
      ].join('\n'));
    }
  } catch (error) {
    const reason = error instanceof PreviewAuthorizationError ? error.message : 'PREVIEW_AUTHORIZATION_INTERNAL_ERROR';
    console.error('::error::Codespaces preview authorization failed: ' + reason);
    process.exitCode = 1;
  }
}
