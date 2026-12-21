import expoProject from '../../../config/expo-project.cjs';
const { resolveExpoProject } = expoProject;
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function buildRequestSummary(builds, head, platform) {
  const { owner, slug, projectId } = resolveExpoProject();
  if (!['all', 'android', 'ios'].includes(platform)) throw Error('Invalid build platform.');
  const expected = platform === 'all' ? ['ANDROID', 'IOS'] : [platform.toUpperCase()];
  if (!/^[0-9a-f]{40}$/.test(head) ||
      !Array.isArray(builds) || builds.length !== expected.length ||
      builds.map(b => b?.platform).sort().join(',') !== expected.join(',') ||
      builds.some(b => !uuid.test(b?.id) || b.app?.id !== projectId ||
        b.app?.slug !== slug || b.app?.ownerAccount?.name !== owner ||
        b.gitCommitHash !== head || b.buildProfile !== 'preview' || b.distribution !== 'INTERNAL' ||
        !['NEW', 'IN_QUEUE', 'IN_PROGRESS', 'FINISHED'].includes(b.status))) {
    throw Error('Build request/result could not be verified. Inspect existing EAS builds before retrying.');
  }
  return [
    '### Build request accepted — completion and installation pending', '',
    `Commit: \`${head}\`. This Action uses \`--no-wait\`; green means the request was accepted, not that an APK/IPA is ready.`, '',
    '| Platform | Build ID | EAS status at submission | Dashboard |', '|---|---|---|---|',
    ...builds.map(b => `| ${b.platform} | \`${b.id}\` | ${b.status} | [Open build](https://expo.dev/accounts/${owner}/projects/${slug}/builds/${b.id}) |`), '',
    'Check EAS for FINISHED, install on the device, then perform the Codespace-off launch and same-app OTA acceptance test. A finished server build alone is not device acceptance.',
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [path, head, platform] = process.argv.slice(2);
    console.log(buildRequestSummary(JSON.parse(readFileSync(path, 'utf8')), head, platform));
  } catch {
    console.error('Build result could not be verified. Inspect Tanik EAS builds before retrying; a build may already be queued.');
    process.exitCode = 1;
  }
}
