import { actionsRepository, matchesRepository } from './repository-identity.mjs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, lstatSync, mkdtempSync, openSync, readFileSync, readSync, realpathSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectNativeBaseline } from './mobile-qa-native-baseline.mjs';
import { selectMobileQaSource, selectMobileQaCandidateSource, githubApi } from './select-mobile-qa-source.mjs';

export const TOOLCHAIN = Object.freeze({
  "node": "24.22.3",
  "npm": "11.19.1",
  "javaMajor": 17,
  "platform": "android-37.0",
  "buildTools": [
    "37.0.0",
    "36.0.0"
  ],
  "ndk": "27.1.12297006",
  "cmake": "3.22.1",
  "expectedGradle": "9.4.1"
});

export function validateTree(raw) {
  if(typeof raw!=='string'||!raw.endsWith('\0'))throw Error('Invalid Git tree listing.');
  const entries=raw.slice(0,-1).split('\0');
  const seen=new Set();
  for(const entry of entries){
    const m=/^(100644|100755) blob ([0-9a-f]{40})\t([^\x00-\x1f\x7f]+)$/.exec(entry);
    if(!m)throw Error('Only regular tracked files are admitted; no symlinks or submodules.');
    const path=m[3],parts=path.split('/');
    if(parts.some(p=>!p||p==='.'||p==='..'||p.includes('\\')||(/^(?:\.git|\.gitattributes|\.gitmodules|\.npmrc|\.env(?:\..*)?|node_modules)$/i.test(p)&&path!=='.env.example'))||
      /^(?:android|ios)(?:\/|$)/i.test(path)||seen.has(path))throw Error('Unsupported tracked path in QA source.');
    seen.add(path);
  }
  for(const path of ['package.json','package-lock.json','app.json','app.config.js','.nvmrc','config/expo-project.json','src/app/_layout.tsx'])if(!seen.has(path))throw Error('Required app source file missing: '+path);
  // The app's actual asset root is src/shared/assets, not the Expo template's assets/.
  if(![...seen].some(p=>p.startsWith('src/shared/assets/')&&/\.(?:ttf|otf|png|jpe?g|webp|svg)$/i.test(p)))throw Error('Tracked shared app assets missing.');
  return [...seen];
}

export function validateLock(manifest,lock) {
  if(manifest?.name!=='tk-money'||manifest.private!==true||manifest.main!=='expo-router/entry'||
    manifest.engines?.node!=='^24.3.0'||manifest.workspaces!==undefined||
    lock?.lockfileVersion!==3||lock.name!==manifest.name||lock.version!==manifest.version||
    !lock.packages||lock.packages['']?.name!==manifest.name||
    lock.packages['']?.version!==manifest.version||lock.packages['']?.workspaces!==undefined)throw Error('Unsupported application manifest or lockfile.');
  function equalMaps(a,b){
    const left=Object.entries(a??{}).sort(([x],[y])=>x.localeCompare(y)),right=Object.entries(b??{}).sort(([x],[y])=>x.localeCompare(y));
    return JSON.stringify(left)===JSON.stringify(right);
  }
  for(const field of ['dependencies','devDependencies','optionalDependencies','peerDependencies'])if(!equalMaps(manifest[field],lock.packages[''][field]))throw Error('Manifest and lock dependency maps differ.');
  const baseline=selectNativeBaseline(lock);
  for(const [path,entry] of Object.entries(lock.packages)){
    if(path==='')continue;
    if(!path.startsWith('node_modules/')||path.split('/').some(p=>!p||p==='.'||p==='..'||p.includes('\\'))||!entry||entry.link||
       typeof entry.resolved!=='string'||!/^https:\/\/registry\.npmjs\.org\/[^\s?#]+\.tgz$/.test(entry.resolved)||
       typeof entry.integrity!=='string'||!/^sha(?:512|384|256|1)-[A-Za-z0-9+/]+={0,2}$/.test(entry.integrity))throw Error('Unsupported lock package or missing registry integrity.');
  }
  return Object.fromEntries(['expo','react-native','@react-native/gradle-plugin','@expo/config-plugins','@expo/prebuild-config']
    .map(name=>[name,baseline.packages['node_modules/'+name].version]));
}

export function requireSelection(selected,admitted) {
  for(const key of ['source','platform','mode','signing','head','base','prNumber'])if(typeof selected?.[key]!=='string'||selected[key]!==admitted?.[key])throw Error('Source admission changed; dispatch again.');
  return selected;
}

function git(cwd, args) {
  return execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
    cwd, encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 * 1024,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function digest(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function verifyFiles(workspace, paths) {
  for (const path of paths) {
    const full = join(workspace, path);
    if (!lstatSync(full).isFile() || !realpathSync(full).startsWith(workspace + sep)) throw Error('Invalid checked-out file.');
    const fd = openSync(full, 'r');
    try {
      const prefix = Buffer.alloc(128);
      const size = readSync(fd, prefix, 0, prefix.length, 0);
      if (prefix.subarray(0, size).toString('utf8').startsWith('version https://git-lfs.github.com/spec/v1')) throw Error('Unmaterialized Git LFS pointer.');
    } finally { closeSync(fd); }
  }
}

export function prepareWorkspace(env, api = githubApi, selectSource = selectMobileQaSource, publicIdentity) {
  const admitted = { source: env.ADMITTED_SOURCE, platform: env.ADMITTED_PLATFORM, mode: env.ADMITTED_MODE, signing: env.ADMITTED_SIGNING,
    head: env.ADMITTED_HEAD, base: env.ADMITTED_BASE, prNumber: env.ADMITTED_PR_NUMBER };
  const current = () => requireSelection(selectSource(env, api), admitted);
  const selected = current();
  // The installed image uses a direct numeric GitHub lookup. Actions uses its
  // own immutable platform context. Neither accepts a repository input.
  const repository = publicIdentity === undefined ? actionsRepository(env) : publicIdentity.full_name;
  if (publicIdentity !== undefined && (env.GITHUB_REPOSITORY !== undefined ||
      !matchesRepository(publicIdentity, repository))) throw Error('Invalid public source identity.');
  const temp = realpathSync(env.RUNNER_TEMP);
  const orchestration = realpathSync(env.GITHUB_WORKSPACE);
  if (temp === orchestration || temp.startsWith(orchestration + sep) || orchestration.startsWith(temp + sep)) throw Error('Runner scratch directory must be separate from orchestration.');
  const workspace = mkdtempSync(join(temp, 'tanik-mobile-qa-'));
  // Fixed public repository and exact SHA: no token, credential helper, source scripts,
  // submodule recursion, or global/system Git configuration in the fetch process.
  git(workspace, ['init', '--template=']);
  git(workspace, ['-c', 'http.followRedirects=false', 'fetch', '--no-tags', '--depth=1',
    'https://github.com/' + repository + '.git', selected.head]);
  if (git(workspace, ['rev-parse', 'FETCH_HEAD^{commit}']).trim() !== selected.head) throw Error('Fetched source SHA mismatch.');
  const paths = validateTree(git(workspace, ['ls-tree', '-r', '-z', '--full-tree', selected.head]));
  git(workspace, ['checkout', '--detach', selected.head]);
  if (git(workspace, ['rev-parse', 'HEAD']).trim() !== selected.head ||
      git(workspace, ['status', '--porcelain=v1', '--untracked-files=all']) !== '') throw Error('Prepared source is not exact and clean.');
  verifyFiles(workspace, paths);
  if (existsSync(join(workspace, 'android')) || existsSync(join(workspace, 'ios'))) throw Error('Native project must be generated in a later slice.');
  const manifestPath = join(workspace, 'package.json'), lockPath = join(workspace, 'package-lock.json');
  validateLock(JSON.parse(readFileSync(manifestPath, 'utf8')), JSON.parse(readFileSync(lockPath, 'utf8')));
  current(); // Re-read live metadata after the immutable checkout, before dependency installation.
  return { workspace, head: selected.head, manifestDigest: digest(manifestPath), lockDigest: digest(lockPath) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length > 1 || (args.length === 1 && args[0] !== '--candidate')) throw Error('Unsupported workspace arguments.');
    const result = prepareWorkspace(process.env, githubApi, args[0] === '--candidate' ? selectMobileQaCandidateSource : selectMobileQaSource);
    if (!process.env.GITHUB_OUTPUT || !process.env.GITHUB_STEP_SUMMARY) throw Error('Actions output paths required.');
    appendFileSync(process.env.GITHUB_OUTPUT,
      `workspace=${result.workspace}\nhead=${result.head}\nmanifest_digest=${result.manifestDigest}\nlock_digest=${result.lockDigest}\n`);
    appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      `\nPrepared immutable source: \`${result.head}\`\n\nManifest SHA-256: \`${result.manifestDigest}\`\n\nLock SHA-256: \`${result.lockDigest}\`\n\n`);
    console.log('Disposable QA source prepared without executing selected app code.');
  } catch (error) {
    console.error('QA workspace preparation stopped: ' + error.message);
    process.exitCode = 1;
  }
}
