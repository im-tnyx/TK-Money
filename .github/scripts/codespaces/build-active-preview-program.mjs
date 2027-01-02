import { actionsRepository } from '../../../scripts/native/repository-identity.mjs';
import expoProject from '../../../config/expo-project.cjs';
const { resolveExpoProject } = expoProject;
// Build a closed import graph from trusted infrastructure files. No source
// code is read from the selected PR during execution of the packed worker.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = '.github/scripts/codespaces/';
const ownershipPath = dir + 'preflight-pr-codespaces-preview.mjs';
const asData = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
function replaceImport(code, specifier, url) {
  const literal = "'" + specifier + "'";
  if (code.split(literal).length !== 2) throw Error('ACTIVE_PACK_IMPORT_DENIED');
  return code.replace(literal, JSON.stringify(url));
}

function packedProject(read) {
  // This public identity is resolved on the trusted runner, never from PR source.
  const { owner, slug, projectId } = resolveExpoProject();
  const env = { EXPO_OWNER: owner, EXPO_SLUG: slug, EAS_PROJECT_ID: projectId };
  return asData('const module = { exports: {} };\n' + read('config/expo-project.cjs') +
    '\nObject.assign(process.env, ' + JSON.stringify(env) + ');\nexport default module.exports;');
}

export function buildMetroProgram(path, read) {
  const ownership = asData(read(ownershipPath));
  const starter = path === 'scripts/codespaces/start-codespace-expo.mjs';
  if (!starter && path !== dir + 'verify-codespace-served-source.mjs') throw Error('ACTIVE_PACK_PATH_DENIED');
  return replaceImport(replaceImport(read(path), starter
    ? '../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs'
    : './preflight-pr-codespaces-preview.mjs', ownership), starter
    ? '../../config/expo-project.cjs' : '../../../config/expo-project.cjs', packedProject(read));
}

export function buildActivePreviewProgram(read, env = process.env) {
  const repository = actionsRepository(env);
  const identity = asData(read('scripts/native/repository-identity.mjs'));
  const bindIdentity = path => replaceImport(read(dir + path), '../../../scripts/native/repository-identity.mjs', identity);
  const ownership = asData(read(ownershipPath));
  const snapshot = asData(bindIdentity('verify-pr-preview-pr-snapshot.mjs'));
  const sourceTree = asData(read(dir + 'verify-preview-source-tree.mjs'));
  const selector = asData(replaceImport(replaceImport(bindIdentity('authorize-codespaces-preview.mjs'),
    './verify-pr-preview-pr-snapshot.mjs', snapshot), './verify-preview-source-tree.mjs', sourceTree));
  const starter = asData(buildMetroProgram('scripts/codespaces/start-codespace-expo.mjs', read));
  const probe = asData(buildMetroProgram(dir + 'verify-codespace-served-source.mjs', read));
  const protocol = asData(read(dir + 'event-relay/protocol.mjs'));
  const receiver = asData(replaceImport(read(dir + 'event-relay/receiver.mjs'), './protocol.mjs', protocol));
  // A missing or ambiguous marker fails the build. Never read the PR or remote
  // process environment to decide where the scoped metadata token may go.
  let worker = replaceImport(read(dir + 'active-preview-session.mjs'), 'im-tnyx/TK-Money', repository);
  for (const [specifier, url] of [
    ['./preflight-pr-codespaces-preview.mjs', ownership],
    ['../../../scripts/codespaces/start-codespace-expo.mjs', starter],
    ['./authorize-codespaces-preview.mjs', selector],
    ['./verify-codespace-served-source.mjs', probe],
    ['./verify-preview-source-tree.mjs', sourceTree],
    ['./event-relay/protocol.mjs', protocol],
  ]) worker = replaceImport(worker, specifier, url);
  const workerUrl = asData(worker);
  const lifecycle = asData(replaceImport(replaceImport(read(dir + 'event-relay/lifecycle.mjs'),
    '../active-preview-session.mjs', workerUrl), './receiver.mjs', receiver));
  return 'import { control, activeDiagnostic } from ' + JSON.stringify(workerUrl) +
    ';\nimport { openTrustedEventLifecycle } from ' + JSON.stringify(lifecycle) +
    ';\nawait control(process.argv.slice(2), { openLifecycle: openTrustedEventLifecycle, workerUrl: ' +
    JSON.stringify(workerUrl) + ', lifecycleUrl: ' + JSON.stringify(lifecycle) +
    ' }).catch(error => { console.error("ACTIVE_CONTROL_FAILED: " + activeDiagnostic(error)); process.exitCode = 1; });\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const read = path => readFileSync(path, 'utf8');
  process.stdout.write(process.argv[2] ? buildMetroProgram(process.argv[2], read) : buildActivePreviewProgram(read));
}
