import { repositoryFromRemote, matchesRepository, OWNER_ID } from '../native/repository-identity.mjs';
import expoProject from '../../config/expo-project.cjs';
const { resolveExpoProject } = expoProject;
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PULL_TIMEOUTS = Object.freeze({
  metadata: 30_000, fetch: 120_000, preflight: 60_000, sync: 15 * 60_000,
});

export function validatePR(pr, number, repository = pr?.base?.repo?.full_name) {
  if (!/^[1-9][0-9]*$/.test(String(number)) || !Number.isSafeInteger(Number(number)) ||
      pr?.number !== Number(number) || pr.state !== 'open' || pr.user?.login !== 'im-tnyx' ||
      pr.user.id !== OWNER_ID || !matchesRepository(pr.head?.repo, repository) ||
      !matchesRepository(pr.base?.repo, repository) || pr.base.ref !== 'main' ||
      !/^[0-9a-f]{40}$/.test(pr.head.sha) || typeof pr.head.ref !== 'string' ||
      !pr.head.ref || pr.head.ref === 'main') throw Error('Expected an open owner-authored TK-Money PR targeting main.');
  return pr.head.sha;
}

export function pullLatestPR(number, run = execFileSync) {
  if (!/^[1-9][0-9]*$/.test(String(number)) || !Number.isSafeInteger(Number(number))) throw Error('Enter a positive PR number.');
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const command = (bin, args, timeout = PULL_TIMEOUTS.metadata, stdio = 'pipe') =>
    String(run(bin, args, { cwd: root, encoding: 'utf8', timeout, stdio }) ?? '').replace(/\r?\n$/, '');
  const git = (...args) => command('git', args,
    args.includes('fetch') ? PULL_TIMEOUTS.fetch : PULL_TIMEOUTS.metadata);
  if (git('status', '--porcelain=v1', '--untracked-files=normal')) throw Error('Local changes exist. Save them before syncing.');
  const repository = repositoryFromRemote(git('remote', 'get-url', 'origin'));
  const readPR = () => JSON.parse(command('gh', ['api', '--hostname', 'github.com', 'repos/' + repository + '/pulls/' + number]));
  const pr = readPR();
  const target = validatePR(pr, number, repository);
  const before = git('rev-parse', 'HEAD');
  const branch = git('branch', '--show-current');
  // Editing sessions stay on their branch. Use a separate clean preview checkout for another PR.
  if (branch && branch !== pr.head.ref) throw Error('Current branch differs from selected PR. Open a separate Codespace on that PR branch.');
  git('-c', 'http.followRedirects=false', 'fetch', '--no-tags', 'origin', 'refs/pull/' + number + '/head');
  if (git('rev-parse', 'FETCH_HEAD^{commit}') !== target || validatePR(readPR(), number, repository) !== target) throw Error('PR moved during fetch. Retry.');
  const targetPackage = JSON.parse(git('show', target + ':package.json'));
  const native = JSON.parse(git('show', target + ':config/expo-project.json'));
  const trustedNative = JSON.parse(git('show', 'HEAD:config/expo-project.json'));
  resolveExpoProject();
  git('cat-file', '-e', target + ':scripts/codespaces/start-codespace-expo.mjs');
  if (targetPackage.scripts?.mobile !== 'expo start --tunnel --go' || JSON.stringify(native) !== JSON.stringify(trustedNative)) throw Error('Selected PR lacks compatible Tanik preview tooling.');
  if (branch) git('merge-base', '--is-ancestor', before, target);
  if (git('rev-parse', 'HEAD') !== before || git('status', '--porcelain=v1', '--untracked-files=normal')) throw Error('Checkout changed during fetch.');
  command('node', ['scripts/codespaces/start-codespace-expo.mjs', '--preflight'], PULL_TIMEOUTS.preflight);
  // The managed helper serializes source, dependency and Metro operations under the same lock.
  command('node', ['scripts/codespaces/start-codespace-expo.mjs', '--sync-selected', before, target],
    PULL_TIMEOUTS.sync, 'inherit');
  console.log(`PR #${number} synchronized at ${target}.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { pullLatestPR(process.argv[2]); }
  catch (error) { console.error('PR sync stopped: ' + error.message); process.exitCode = 1; }
}
