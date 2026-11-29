import { execFileSync } from 'node:child_process';
import { readFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePR } from '../../../scripts/codespaces/pull-latest-pr.mjs';
import { requireImmutablePRChangedPaths } from '../codespaces/verify-pr-preview-pr-snapshot.mjs';

export function selectEasPreview(number, api, expectedHead, expectedBase, operation = 'publish_update') {
  if (!/^[1-9][0-9]*$/.test(number)) throw Error('Invalid PR number.');
  const pr = api(`pulls/${number}`);
  const head = validatePR(pr, number);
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
  validatePR(current, number);
  requireDraftState(current);
  const paths = requireImmutablePRChangedPaths(pr, compare, current, head, pr.base.sha,
    { requirePreviewLabel: false });
  if (!paths.length || !paths.every((p) => /^(?:(?:src|assets|tests|docs|\.ai)\/.+|README\.md|DESIGN\.md|CHANGELOG\.md)$/.test(p))) throw Error('EAS preview requires a source-only PR. Review tooling/native/config changes on main first.');
  return { head, base: pr.base.sha };
}

export function requireProject(project, operation, platform) {
  if (project.owner !== 'tnyx-23' || project.slug !== 'tanik' || project.projectId !== '2c9820da-ab05-4bd0-9cf5-f6c646667cc5') throw Error('Unexpected Tanik Expo identity.');
  if (!['build_preview', 'publish_update', 'publish_draft_update', 'publish_expo_go'].includes(operation) || !['all', 'android', 'ios'].includes(platform)) throw Error('Invalid operation or platform.');
  if (operation === 'build_preview') {
    if (['all', 'android'].includes(platform) && !/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(project.androidPackage || '')) throw Error('Configure the existing approved Android package in config/expo-project.json before building.');
    if (['all', 'ios'].includes(platform) && !/^[A-Za-z][A-Za-z0-9-]*(?:\.[A-Za-z][A-Za-z0-9-]*)+$/.test(project.iosBundleIdentifier || '')) throw Error('Configure the existing approved iOS bundle identifier in config/expo-project.json before building.');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const e = process.env;
    if (e.GITHUB_REPOSITORY !== 'im-tnyx/TK-Money' || e.GITHUB_REF !== 'refs/heads/main' || e.GITHUB_EVENT_NAME !== 'workflow_dispatch' || e.GITHUB_ACTOR !== 'im-tnyx' || e.GITHUB_TRIGGERING_ACTOR !== 'im-tnyx' || e.GITHUB_RUN_ATTEMPT !== '1') throw Error('Owner dispatch from main required.');
    requireProject(JSON.parse(readFileSync('config/expo-project.json', 'utf8')), e.OPERATION, e.PLATFORM);
    const api = (path) => JSON.parse(execFileSync('gh', ['api', `repos/im-tnyx/TK-Money/${path}`], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] }));
    const selected = selectEasPreview(e.PR_NUMBER, api, e.EXPECTED_HEAD, e.EXPECTED_BASE, e.OPERATION);
    if (e.GITHUB_OUTPUT) appendFileSync(e.GITHUB_OUTPUT, `head=${selected.head}\nbase=${selected.base}\n`);
    console.log('Exact Tanik source-only PR verified.');
  } catch (error) { console.error('EAS selection stopped: ' + error.message); process.exitCode = 1; }
}
