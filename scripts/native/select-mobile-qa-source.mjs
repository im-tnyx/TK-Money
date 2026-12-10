import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = 'im-tnyx/TK-Money';
const REPO_ID = 1475367706;
const OWNER = 'im-tnyx';
const OWNER_ID = 271889561;

function requireSha(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]{40}$/.test(value)) throw Error('A full lowercase commit SHA is required.');
  return value;
}

function requireContext(env) {
  if (env.GITHUB_REPOSITORY !== REPO || env.GITHUB_REPOSITORY_ID !== String(REPO_ID) ||
      env.GITHUB_REPOSITORY_OWNER_ID !== String(OWNER_ID) || env.GITHUB_REF !== 'refs/heads/main' ||
      env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || env.GITHUB_ACTOR !== OWNER ||
      env.GITHUB_ACTOR_ID !== String(OWNER_ID) || env.GITHUB_TRIGGERING_ACTOR !== OWNER ||
      env.GITHUB_RUN_ATTEMPT !== '1') throw Error('Fresh owner-only dispatch from TK-Money main required.');
  return requireSha(env.GITHUB_SHA);
}

function requireMain(api, dispatchSha) {
  const main = api('git/ref/heads/main');
  if (main?.ref !== 'refs/heads/main' || main?.object?.type !== 'commit' ||
      requireSha(main.object.sha) !== dispatchSha) throw Error('Main moved; dispatch again from current main.');
}

function requireRepository(value) {
  return value?.id === REPO_ID && value.full_name === REPO && value.owner?.id === OWNER_ID;
}

function requirePr(pr, number, head, base) {
  if (pr?.number !== Number(number) || pr.state !== 'open' ||
      pr.user?.id !== OWNER_ID || pr.user.login !== OWNER ||
      typeof pr.draft !== 'boolean' ||
      !requireRepository(pr.head?.repo) || !requireRepository(pr.base?.repo) ||
      typeof pr.head.ref !== 'string' || !pr.head.ref || pr.head.ref === 'main' ||
      pr.base.ref !== 'main' ||
      pr.head.sha !== head || pr.base.sha !== base) {
    throw Error('PR is not the exact open same-repository owner PR targeting current main.');
  }
  return pr.draft;
}

export function selectMobileQaSource(env, api) {
  const base = requireContext(env);
  const source = env.QA_SOURCE;
  const platform = env.QA_PLATFORM;
  const mode = env.QA_MODE;
  const signing = env.QA_SIGNING;
  const number = env.QA_PR_NUMBER ?? '';
  const expected = env.QA_EXPECTED_SHA ?? '';
  if (!['android','ios','all'].includes(platform)) throw Error('Invalid platform selector.');
  if (!['build','release'].includes(mode)) throw Error('Invalid build mode.');
  if (source !== 'main' && source !== 'pr') throw Error('Invalid source selector.');
  if (signing !== 'ephemeral' && signing !== 'persistent-test') throw Error('Invalid signing selector.');
  if (signing === 'persistent-test' && (source !== 'main' || platform !== 'android' || mode !== 'build')) throw Error('Persistent test signing requires Android/build/main.');
  // Persistent requests are admitted only for exact main; the separate protected
  // job checks its Environment switch before key access. No ephemeral fallback.
  if (mode === 'release' && source !== 'main') throw Error('Release requires reviewed main.');
  // Planned choices fail before metadata requests or selected-source checkout.
  if (mode === 'release') throw Error('Release pipeline is not implemented; see QA8.');
  if (platform !== 'android') throw Error('Selected platform is not implemented; see QA6/QA7.');
  if (source === 'main') {
    if (number !== '' || (expected !== '' && requireSha(expected) !== base)) throw Error('Main selection does not accept a PR number or a different SHA.');
    requireMain(api, base);
    return { source, platform, mode, signing, head: base, base, prNumber: '' };
  }
  if (typeof number !== 'string' || !/^[1-9][0-9]*$/.test(number) ||
      !Number.isSafeInteger(Number(number))) throw Error('Invalid PR number.');
  // Empty input selects the current PR HEAD at admission; explicit input is
  // an assertion about that HEAD, never an arbitrary historical checkout.
  const requestedHead = expected === '' ? undefined : requireSha(expected);
  if (requestedHead === base) throw Error('PR must contain changes beyond main.');
  requireMain(api, base);
  const route = `pulls/${number}`;
  const pr = api(route);
  const head = requireSha(pr?.head?.sha);
  if (requestedHead !== undefined && requestedHead !== head) throw Error('PR HEAD differs from expected SHA; check the PR and dispatch again.');
  if (head === base) throw Error('PR must contain changes beyond main.');
  const draft = requirePr(pr, number, head, base);
  const comparison = api(`compare/${base}...${head}?per_page=1`);
  if (comparison?.base_commit?.sha !== base || comparison?.merge_base_commit?.sha !== base ||
      comparison.status !== 'ahead' || comparison.behind_by !== 0 ||
      !Number.isSafeInteger(comparison.ahead_by) || comparison.ahead_by < 1) {
    throw Error('PR must include current main; reconcile before dispatch.');
  }
  const current = requirePr(api(route), number, head, base);
  if (current !== draft) throw Error('PR state changed; dispatch again.');
  requireMain(api, base);
  return { source, platform, mode, signing, head, base, prNumber: number };
}

// Separate, unprivileged PR-validation lane. No trusted-main authority.
export function selectMobileQaCandidateSource(env, api) {
  const number = env.QA_CANDIDATE_PR_NUMBER;
  const ref = env.QA_CANDIDATE_REF;
  if (env.GITHUB_REPOSITORY !== REPO || env.GITHUB_REPOSITORY_ID !== String(REPO_ID) ||
      env.GITHUB_REPOSITORY_OWNER_ID !== String(OWNER_ID) || env.GITHUB_EVENT_NAME !== 'pull_request' ||
      env.GITHUB_ACTOR !== OWNER || env.GITHUB_ACTOR_ID !== String(OWNER_ID) ||
      env.GITHUB_TRIGGERING_ACTOR !== OWNER || env.GITHUB_RUN_ATTEMPT !== '1' ||
      typeof number !== 'string' || !/^[1-9][0-9]*$/.test(number) || !Number.isSafeInteger(Number(number)) ||
      env.GITHUB_REF !== 'refs/pull/' + number + '/merge' || env.GITHUB_BASE_REF !== 'main' ||
      typeof ref !== 'string' || !/^qa\/android-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(ref) || env.GITHUB_HEAD_REF !== ref) {
    throw Error('Fresh same-repository owner Android candidate PR event required.');
  }
  const head = requireSha(env.QA_CANDIDATE_HEAD);
  const base = requireSha(env.QA_CANDIDATE_BASE);
  const merge = requireSha(env.GITHUB_SHA);
  if (head === base || merge === head || merge === base) throw Error('Invalid candidate merge context.');
  const workflow = REPO + '/.github/workflows/mobile-qa-candidate.yml@';
  if (![workflow + env.GITHUB_REF, workflow + 'refs/heads/' + ref].includes(env.GITHUB_WORKFLOW_REF) ||
      ![merge, head].includes(env.GITHUB_WORKFLOW_SHA)) throw Error('Unexpected candidate workflow identity.');
  requireMain(api, base);
  const route = 'pulls/' + number;
  const currentPr = () => {
    const pr = api(route);
    const draft = requirePr(pr, number, head, base);
    if (pr.head.ref !== ref) throw Error('Candidate branch changed.');
    return draft;
  };
  const draft = currentPr();
  const comparison = api('compare/' + base + '...' + head + '?per_page=1');
  if (comparison?.base_commit?.sha !== base || comparison?.merge_base_commit?.sha !== base ||
      comparison.status !== 'ahead' || comparison.behind_by !== 0 ||
      !Number.isSafeInteger(comparison.ahead_by) || comparison.ahead_by < 1) {
    throw Error('Candidate must include current main; reconcile this PR.');
  }
  const mergeCommit = api('git/commits/' + merge);
  const headCommit = api('git/commits/' + head);
  if (mergeCommit?.sha !== merge || headCommit?.sha !== head ||
      mergeCommit.parents?.length !== 2 || mergeCommit.parents[0]?.sha !== base ||
      mergeCommit.parents[1]?.sha !== head ||
      requireSha(mergeCommit.tree?.sha) !== requireSha(headCommit.tree?.sha)) {
    throw Error('Candidate workflow merge tree differs from exact PR HEAD.');
  }
  if (currentPr() !== draft) throw Error('Candidate PR state changed; start a fresh PR run.');
  requireMain(api, base);
  return { source:'candidate', platform:'android', mode:'build', signing:'ephemeral', head, base, prNumber:number };
}

export function githubApi(path) {
  try {
    return JSON.parse(execFileSync('gh', ['api', '--hostname', 'github.com', '--method', 'GET',
      `repos/${REPO}/${path}`], {
      encoding: 'utf8', timeout: 20000, maxBuffer: 8 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }));
  } catch {
    throw Error('GitHub source metadata request failed.');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length > 1 || (args.length === 1 && args[0] !== '--candidate')) throw Error('Unsupported source selection arguments.');
    const selected = (args[0] === '--candidate' ? selectMobileQaCandidateSource : selectMobileQaSource)(process.env, githubApi);
    if (!process.env.GITHUB_OUTPUT || !process.env.GITHUB_STEP_SUMMARY) throw Error('GitHub Actions output paths required.');
    appendFileSync(process.env.GITHUB_OUTPUT,
      `source=${selected.source}\nplatform=${selected.platform}\nmode=${selected.mode}\nsigning=${selected.signing}\nhead=${selected.head}\nbase=${selected.base}\npr_number=${selected.prNumber}\n`);
    appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      `## ${selected.source === 'candidate' ? 'TANIK ANDROID CANDIDATE VALIDATION' : 'TANIK MOBILE BUILD'} source admission\n\nPlatform: ${selected.platform}\n\nMode: ${selected.mode}\n\nSigning: ${selected.signing}\n\nSource: ${selected.source}${selected.prNumber ? ' #' + selected.prNumber : ''}\n\nCommit: \`${selected.head}\`\n\nMain: \`${selected.base}\`\n\nAdmission only. No APK built or uploaded.\n`);
    console.log('Exact Tanik QA source admitted; no selected source executed.');
  } catch (error) {
    console.error('Mobile QA admission stopped: ' + error.message);
    process.exitCode = 1;
  }
}
