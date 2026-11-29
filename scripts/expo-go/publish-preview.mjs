import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { requireProject } from '../../.github/scripts/eas/select-eas-preview.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
try {
  const { values } = parseArgs({ options: {
    check: { type: 'boolean', default: false },
    platform: { type: 'string', default: 'all' },
  } });
  const platform = values.platform;
  if (!['all', 'android', 'ios'].includes(platform)) {
    throw Error('Platform must be all, android or ios.');
  }
  const project = JSON.parse(readFileSync(join(root, 'preview/project.json'), 'utf8'));
  requireProject(project, 'publish_expo_go', platform);
  const env = { ...process.env, TANIK_EXPO_GO_PREVIEW: '1', EXPO_NO_TELEMETRY: '1', CI: 'false' };
  const config = JSON.parse(execFileSync(process.execPath,
    [join(root, 'node_modules/expo/bin/cli'), 'config', '--type', 'public', '--json'],
    { cwd: root, env, encoding: 'utf8', timeout: 30_000 }));
  if (config.owner !== project.owner || config.slug !== project.slug ||
      config.extra?.eas?.projectId !== project.projectId ||
      config.updates?.url !== `https://u.expo.dev/${project.projectId}` ||
      config.runtimeVersion?.policy !== 'sdkVersion' || !config.sdkVersion ||
      config.ios?.runtimeVersion || config.android?.runtimeVersion) {
    throw Error('Expo Go preview identity or SDK runtime configuration differs from the selected project.');
  }
  console.log(`Expo Go ${platform} preview: @${config.owner}/${config.slug}, SDK ${config.sdkVersion}, branch expo-go-preview.`);
  if (!values.check) {
    const eas = join(root, '.github/preview-eas-cli/node_modules/.bin/eas');
    if (!existsSync(eas)) throw Error('Install the pinned CLI first: npm ci --prefix .github/preview-eas-cli');
    const result = spawnSync(eas, ['update', '--branch', 'expo-go-preview', '--platform', platform,
      '--environment', 'preview', '--message', `Tanik Expo Go ${platform} preview`],
    { cwd: root, env, stdio: 'inherit' });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  }
} catch (error) {
  console.error('Expo Go preview: ' + error.message);
  process.exitCode = 1;
}
