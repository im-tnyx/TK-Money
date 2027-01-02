import expoProject from '../../config/expo-project.cjs';
const { resolveExpoProject } = expoProject;
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { requireProject } from '../../.github/scripts/eas/select-eas-preview.mjs';
import { requirePreparedCard, verifyMainSource } from './main-source.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const cardBranch = /^expo-go-preview(?:-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})?$/;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function requireBranches(branches) {
  if (!Array.isArray(branches) || branches.some(b => !b || typeof b.name !== 'string' ||
      !Array.isArray(b.updates))) throw Error('Invalid Expo Go branch inventory.');
}

export function selectCardBranch(branches, platform, fresh = () => `expo-go-preview-${randomUUID()}`) {
  requireBranches(branches);
  if (!['all', 'android', 'ios'].includes(platform)) throw Error('Invalid Expo Go platform.');
  if (cardBranch.test(branches[0]?.name ?? '')) return branches[0].name;
  // iPhone Home opens only the first branch, even if a later branch lights up the card.
  // A fresh SDK branch must include both platforms so repairing iPhone does not hide Android.
  if (platform !== 'all') throw Error('Projects card needs a new first branch. Run with --platform all to preserve Android and iPhone launch targets.');
  const branch = fresh();
  if (!cardBranch.test(branch) || branches.some(b => b.name === branch)) {
    throw Error('Unable to choose a fresh Expo Go preview branch.');
  }
  return branch;
}

export function verifyCardLaunch(branches, branch, platform, sdkVersion, head) {
  requireBranches(branches);
  if (!cardBranch.test(branch) || branches[0]?.name !== branch) {
    throw Error('Expo Go Projects card does not select the published SDK branch first.');
  }
  const platforms = platform === 'all' ? ['android', 'ios'] : [platform];
  if (platforms.some(p => !['android', 'ios'].includes(p))) throw Error('Invalid Expo Go platform.');
  return platforms.map(target => {
    const update = branches[0].updates.find(u => String(u?.platform).toLowerCase() === target);
    if (!uuid.test(update?.id) || !uuid.test(update?.group) ||
        update.runtime?.version !== `exposdk:${sdkVersion}` ||
        (head !== undefined && (update.gitCommitHash !== head || update.isGitWorkingTreeDirty !== false))) {
      throw Error(`First branch lacks a compatible ${target} Expo Go update.`);
    }
    return { platform: target, id: update.id, group: update.group, runtime: update.runtime.version };
  });
}

export function publishPreview({ platform = 'all', check = false, inputDir, expectedHead, cliRoot } = {}, {
  execute = execFileSync, spawn = spawnSync, cliExists = existsSync, freshBranch,
  verifySource = verifyMainSource,
} = {}) {
  if (!['all', 'android', 'ios'].includes(platform)) {
    throw Error('Platform must be all, android or ios.');
  }
  const project = { ...JSON.parse(readFileSync(join(root, 'config/expo-project.json'), 'utf8')), ...resolveExpoProject() };
  requireProject(project, 'publish_expo_go', platform);
  const head = check ? undefined : verifySource(expectedHead);
  const env = { ...process.env, TANIK_EXPO_GO_PREVIEW: '1', EXPO_NO_TELEMETRY: '1', CI: 'false' };
  delete env.GH_TOKEN;
  delete env.GITHUB_TOKEN;
  const config = JSON.parse(execute(process.execPath,
    [join(root, 'node_modules/expo/bin/cli'), 'config', '--type', 'public', '--json'],
    { cwd: root, env, encoding: 'utf8', timeout: 30_000 }));
  if (config.owner !== project.owner || config.slug !== project.slug ||
      config.extra?.eas?.projectId !== project.projectId ||
      config.extra?.syntheticV10Preview !== 'tk-money-synthetic-v10-expo-go-v1' ||
      config.updates?.url !== `https://u.expo.dev/${project.projectId}` ||
      config.runtimeVersion?.policy !== 'sdkVersion' || !config.sdkVersion ||
      config.ios?.runtimeVersion || config.android?.runtimeVersion) {
    throw Error('Expo Go preview identity or SDK runtime configuration differs from the selected project.');
  }
  console.log(`Expo Go ${platform} preview: @${config.owner}/${config.slug}, SDK ${config.sdkVersion}, branch expo-go-preview family.`);
  if (check) return { sdkVersion: config.sdkVersion, platform };
  if (inputDir) requirePreparedCard(inputDir, head, config.sdkVersion);
  let easRoot = join(root, '.github/preview-eas-cli');
  if (cliRoot !== undefined) {
    if (typeof cliRoot !== 'string' || !cliRoot || !isAbsolute(cliRoot) || /[\0\r\n]/.test(cliRoot)) {
      throw Error('Verified EAS CLI root must be an absolute path.');
    }
    easRoot = cliRoot;
  }
  const eas = join(easRoot, 'node_modules/.bin/eas');
  if (!cliExists(eas)) {
    throw Error(cliRoot !== undefined
      ? 'Verified EAS CLI binary is missing from the isolated install root.'
      : 'Install the pinned CLI first: npm ci --prefix .github/preview-eas-cli');
  }
  const list = () => {
    try {
      return JSON.parse(execute(eas, ['branch:list', '--limit', '2', '--json', '--non-interactive'],
        { cwd: root, env, encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] }));
    } catch { throw Error('Unable to read Expo Go branch order. No further publication attempted.'); }
  };
  const before = list();
  const branch = selectCardBranch(before, platform, freshBranch);
  let currentUpdates;
  try { currentUpdates = verifyCardLaunch(before, branch, platform, config.sdkVersion, head); }
  catch { /* Missing, older or other-source updates require an explicit publication. */ }
  verifySource(head);
  if (currentUpdates) {
    console.log(`Projects card already aligned with main commit ${head}.`);
    return { head, branch, updates: currentUpdates, unchanged: true };
  }
  console.log(`Publishing SDK preview to ${branch}; native channels are unchanged.`);
  const result = spawn(eas, ['update', '--branch', branch, '--platform', platform,
    ...(inputDir ? ['--skip-bundler', '--input-dir', inputDir] : []),
    '--environment', 'preview', '--non-interactive', '--message', `Tanik main ${head} Expo Go ${platform}`],
  { cwd: root, env, stdio: 'inherit' });
  if (result.error || result.status !== 0) {
    throw Error(`Publication failed or was partial. Inspect ${branch} before retrying.`);
  }
  let updates;
  try {
    updates = verifyCardLaunch(list(), branch, platform, config.sdkVersion, head);
    verifySource(head);
  }
  catch {
    throw Error(`Publication may have succeeded, but first-branch launch could not be verified. Inspect ${branch} before retrying.`);
  }
  for (const update of updates) {
    console.log(`Projects card ${update.platform}: ${branch}, ${update.runtime}, update ${update.id}, group ${update.group}.`);
  }
  console.log(`Projects card source: main commit ${head}.`);
  return { head, branch, updates, unchanged: false };
}

export function formatMainCardSummary({ head, branch, updates, unchanged }) {
  if (!/^[0-9a-f]{40}$/.test(head) || !cardBranch.test(branch) ||
      !Array.isArray(updates) || updates.length !== 2 ||
      updates.map(u => u.platform).sort().join(',') !== 'android,ios' ||
      updates.some(u => !uuid.test(u.id) || !uuid.test(u.group) || !/^exposdk:\d+\.\d+\.\d+$/.test(u.runtime))) {
    throw Error('Invalid main card publication summary.');
  }
  return ['### Tanik Projects card aligned with main', '',
    `Commit: \`${head}\`. Branch: \`${branch}\`. ${unchanged ? 'Already current; no duplicate publication.' : 'SDK preview published.'}`, '',
    '| Platform | Runtime | Update ID | Group ID |', '|---|---|---|---|',
    ...updates.map(u => `| ${u.platform} | ${u.runtime} | ${u.id} | ${u.group} |`), '',
    'Refresh/reopen Expo Go to load the published main preview. Native APK/IPA builds and Codespaces are separate.', '',
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: {
      check: { type: 'boolean', default: false },
      platform: { type: 'string', default: 'all' },
    } });
    publishPreview(values);
  } catch (error) {
    console.error('Expo Go preview: ' + error.message);
    process.exitCode = 1;
  }
}
