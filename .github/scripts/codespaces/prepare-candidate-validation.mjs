// Repair-branch eligibility is independent of production authorization.
// No credential is used here except read-only PR API access. An explicitly
// opted-in candidate live job uses the same policy in a separate Environment.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectOwnerPreview } from './authorize-codespaces-preview.mjs';

const REPO = 'im-tnyx/TK-Money';
const REF = 'refs/heads/fix/codespaces-preview-reliability';
const owner = (value) => value?.login === 'im-tnyx' && value.id === 271889561;
const sha = /^[0-9a-f]{40}$/;

export function authorizeCandidateValidation(event, context, api, expected) {
  if (context.event !== 'workflow_dispatch' || context.ref !== REF ||
      context.attempt !== '1' || context.actor !== 'im-tnyx' ||
      context.triggeringActor !== 'im-tnyx' || !sha.test(context.sha ?? '') ||
      event?.repository?.full_name !== REPO || event.repository.id !== 1475367706 ||
      !owner(event.repository.owner) || !owner(event.sender) ||
      event.inputs?.operation !== 'codespaces_live' ||
      !['all', 'android', 'ios'].includes(event.inputs.platform) ||
      typeof event.inputs.pr_number !== 'string' || !/^[1-9][0-9]*$/.test(event.inputs.pr_number)) {
    throw Error('CANDIDATE_DISPATCH_DENIED');
  }
  return selectOwnerPreview(Number(event.inputs.pr_number), api, expected);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const env = process.env;
    const gitHead = execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000,
    }).trim();
    if (env.GITHUB_ACTIONS !== 'true' || gitHead !== env.GITHUB_SHA) throw Error('CANDIDATE_SHA_DENIED');
    const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
    const expected = process.argv[2] === '--revalidate' ? {
      number: Number(env.APPROVED_PR), head: env.APPROVED_HEAD,
      base: env.APPROVED_BASE, mergeBase: env.APPROVED_MERGE_BASE,
    } : undefined;
    const api = (path) => JSON.parse(execFileSync('gh', ['api', 'repos/' + REPO + '/' + path], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 20000, maxBuffer: 16 * 1024 * 1024,
    }));
    const selected = authorizeCandidateValidation(event, {
      event: env.GITHUB_EVENT_NAME, ref: env.GITHUB_REF, sha: env.GITHUB_SHA,
      attempt: env.GITHUB_RUN_ATTEMPT, actor: env.GITHUB_ACTOR, triggeringActor: env.TRIGGERING_ACTOR,
    }, api, expected);
    console.log('Candidate ' + gitHead + '; selected PR #' + selected.number + ' source ' + selected.head);
    if (expected) {
      writeFileSync(join(env.RUNNER_TEMP, 'preview-pr.json'), JSON.stringify(selected.captured), { mode: 0o600 });
      writeFileSync(join(env.RUNNER_TEMP, 'immutable-pr-compare.json'), JSON.stringify(selected.compare), { mode: 0o600 });
    }
    appendFileSync(env.GITHUB_OUTPUT, [
      'approved=true', 'pr_number=' + selected.number, 'head_sha=' + selected.head,
      'base_sha=' + selected.base, 'merge_base=' + selected.mergeBase, '',
    ].join('\n'));
  } catch {
    console.error('CANDIDATE_SELECTION_DENIED: dispatch, owner, immutable PR or API verification failed.');
    process.exitCode = 1;
  }
}
