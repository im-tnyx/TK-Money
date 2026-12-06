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

export function buildActivePreviewProgram(read) {
  const ownership = asData(read(ownershipPath));
  const snapshot = asData(read(dir + 'verify-pr-preview-pr-snapshot.mjs'));
  const sourceTree = asData(read(dir + 'verify-preview-source-tree.mjs'));
  const selector = asData(replaceImport(replaceImport(read(dir + 'authorize-codespaces-preview.mjs'),
    './verify-pr-preview-pr-snapshot.mjs', snapshot), './verify-preview-source-tree.mjs', sourceTree));
  const starter = asData(replaceImport(read('scripts/codespaces/start-codespace-expo.mjs'),
    '../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs', ownership));
  const probe = asData(replaceImport(read(dir + 'verify-codespace-served-source.mjs'),
    './preflight-pr-codespaces-preview.mjs', ownership));
  let worker = read(dir + 'active-preview-session.mjs');
  for (const [specifier, url] of [
    ['./preflight-pr-codespaces-preview.mjs', ownership],
    ['../../../scripts/codespaces/start-codespace-expo.mjs', starter],
    ['./authorize-codespaces-preview.mjs', selector],
    ['./verify-codespace-served-source.mjs', probe],
    ['./verify-preview-source-tree.mjs', sourceTree],
  ]) worker = replaceImport(worker, specifier, url);
  return 'import { control, activeDiagnostic } from ' + JSON.stringify(asData(worker)) +
    ';\nawait control(process.argv.slice(2)).catch(error => { console.error("ACTIVE_CONTROL_FAILED: " + activeDiagnostic(error)); process.exitCode = 1; });\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.stdout.write(buildActivePreviewProgram(path => readFileSync(path, 'utf8')));
}
