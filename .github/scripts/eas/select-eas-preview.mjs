import { actionsRepository, OWNER_ID } from '../../../scripts/native/repository-identity.mjs';
import expoProject from '../../../config/expo-project.cjs';
const { resolveExpoProject, requireExpoProject } = expoProject;
import { execFileSync } from 'node:child_process';
import { readFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePR } from '../../../scripts/codespaces/pull-latest-pr.mjs';
import { requireImmutablePRChangedPaths } from '../codespaces/verify-pr-preview-pr-snapshot.mjs';

export function selectEasPreview(number, api, expectedHead, expectedBase, operation = 'publish_update', repository) {
  if (!/^[1-9][0-9]*$/.test(number)) throw Error('Invalid PR number.');
  const pr = api(`pulls/${number}`);
  const head = validatePR(pr, number, repository);
  const requireDraftState = (snapshot) => {
    if (!['publish_update', 'publish_draft_update', 'build_preview'].includes(operation) ||
        snapshot.draft !== (operation === 'publish_draft_update')) {
      throw Error('Draft PRs require publish_draft_update; publish_update and build_preview require a ready PR.');
    }
  };
  requireDraftState(pr);
  if ((expectedHead && head !== expectedHead) || (expectedBase && pr.base.sha !== expectedBase)) throw Error('Selected PR moved.');
  const compare = api(`compare/${pr.base.sha}...${head}?per_page=100`);
  const current = api(`pulls/${number}`);
  validatePR(current, number, repository ?? pr.base.repo.full_name);
  requireDraftState(current);
  const paths = requireImmutablePRChangedPaths(pr, compare, current, head, pr.base.sha);
  if (!paths.length || !paths.every((p) => /^(?:(?:src|assets|tests|docs|\.ai)\/.+|README\.md|DESIGN\.md|CHANGELOG\.md)$/.test(p))) throw Error('EAS preview requires a source-only PR. Review tooling/native/config changes on main first.');
  return { head, base: pr.base.sha };
}

export function requireProject(project, operation, platform) {
  requireExpoProject(project);
  if (!['build_preview', 'publish_update', 'publish_draft_update', 'publish_expo_go'].includes(operation) || !['all', 'android', 'ios'].includes(platform)) throw Error('Invalid operation or platform.');
  if (operation === 'build_preview') {
    if (['all', 'android'].includes(platform) && !/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(project.androidPackage || '')) throw Error('Configure the existing approved Android package in config/expo-project.json before building.');
    if (['all', 'ios'].includes(platform) && !/^[A-Za-z][A-Za-z0-9-]*(?:\.[A-Za-z][A-Za-z0-9-]*)+$/.test(project.iosBundleIdentifier || '')) throw Error('Configure the existing approved iOS bundle identifier in config/expo-project.json before building.');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const e = process.env;
    const repository = actionsRepository(e);
    if (e.GITHUB_ACTOR_ID !== String(OWNER_ID) || e.GITHUB_REF !== 'refs/heads/main' || e.GITHUB_EVENT_NAME !== 'workflow_dispatch' || e.GITHUB_ACTOR !== 'im-tnyx' || e.GITHUB_TRIGGERING_ACTOR !== 'im-tnyx' || e.GITHUB_RUN_ATTEMPT !== '1') throw Error('Owner dispatch from main required.');
    requireProject({ ...JSON.parse(readFileSync('config/expo-project.json', 'utf8')), ...resolveExpoProject(e) }, e.OPERATION, e.PLATFORM);
    const api = (path) => JSON.parse(execFileSync('gh', ['api', '--hostname', 'github.com', `repos/${repository}/${path}`], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] }));
    const selected = selectEasPreview(e.PR_NUMBER, api, e.EXPECTED_HEAD, e.EXPECTED_BASE, e.OPERATION, repository);
    if (e.GITHUB_OUTPUT) appendFileSync(e.GITHUB_OUTPUT, `head=${selected.head}\nbase=${selected.base}\n`);
    console.log('Exact Tanik source-only PR verified.');
  } catch (error) { console.error('EAS selection stopped: ' + error.message); process.exitCode = 1; }
}
