import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
export const ACCEPTANCE_ARTIFACT_KEYS = Object.freeze(['appConfigSha256','appGradleSha256','wrapperPropertiesSha256','gradleWrapperJarSha256','bundleSha256','manifestSha256','debugManifestSha256','hostSha256','legacyBackupSha256','extractionBackupSha256','templateSha256','localNetworkPolicySha256']);
export function acceptanceContext(input, environmentScope) {
  const c = input === undefined ? {route:'hosted',scope:'standard'} : input;
  if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).sort().join(',') !== 'route,scope' ||
      !['hosted','local'].includes(c.route) || !['standard','pr47-reset-only'].includes(c.scope) ||
      (c.scope === 'pr47-reset-only' && c.route !== 'local') ||
      (environmentScope !== undefined && environmentScope !== c.scope)) throw Error('Invalid or conflicting QA acceptance scope.');
  return Object.freeze({...c});
}
export function bindAcceptance(context, sourceSha, measured) {
  const c = acceptanceContext(context);
  if (typeof sourceSha!=='string' || sourceSha.length!==40 || !/^[a-f0-9]{40}$/.test(sourceSha)) throw Error('Invalid acceptance source identity.');
  const artifacts = {};
  for (const k of ACCEPTANCE_ARTIFACT_KEYS) {
    if (typeof measured?.[k]!=='string' || measured[k].length!==64 || !/^[a-f0-9]{64}$/.test(measured[k])) throw Error('Missing measured acceptance artifact: '+k);
    artifacts[k] = measured[k];
  }
  if (!Number.isSafeInteger(measured.bundleBytes) || measured.bundleBytes < 100) throw Error('Invalid measured acceptance bundle.');
  artifacts.bundleBytes = measured.bundleBytes;
  const value = {version:1,acceptanceScope:c.scope,route:c.route,sourceSha,artifacts};
  return {...value,sha256:createHash('sha256').update(JSON.stringify(value)).digest('hex')};
}
export function validateAcceptance(binding, expectedContext, sourceSha) {
  const c = acceptanceContext(expectedContext);
  const expected = bindAcceptance(c, sourceSha, binding?.artifacts);
  if (!isDeepStrictEqual(binding, expected)) throw Error('Missing, stale or mismatched QA acceptance evidence.');
  return binding;
}
export function verifyMeasuredAcceptance(binding, expectedContext, sourceSha, measured) {
  const expected = bindAcceptance(expectedContext, sourceSha, measured);
  if (!isDeepStrictEqual(binding, expected)) throw Error('QA acceptance does not match independently measured preparation.');
  return binding;
}
