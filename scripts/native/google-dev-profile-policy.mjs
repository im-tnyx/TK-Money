import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { githubApi } from './select-mobile-qa-source.mjs';

const SHA = /^[0-9a-f]{40}$/;
import { isActionsRepository, OWNER_ID } from './repository-identity.mjs';
export const DEVELOPMENT_CERTIFICATE = Object.freeze({
  sha1: '0b3c39b5bb0f598e83065993618f1fb0df31bdae',
  sha256: 'e55b14e1948afa9f64fb17579c9bee70f6bb51be9bea712acd6ec3e47b695c02',
});

export function requireDedicatedCertificate(report) {
  const sha1 = [...report.matchAll(/^V2 Signer: certificate SHA-1 digest: ([0-9a-f]{40})$/gm)];
  const sha256 = [...report.matchAll(/^V2 Signer: certificate SHA-256 digest: ([0-9a-f]{64})$/gm)];
  const verified = [...report.matchAll(/^Verified using (v[\d.]+) scheme .*: true$/gm)];
  if (verified.length !== 1 || verified[0][1] !== 'v2' ||
      !report.includes('Verified using v2 scheme (APK Signature Scheme v2): true') ||
      !report.includes('Verified using v1 scheme (JAR signing): false') ||
      !report.includes('Verified using v3 scheme (APK Signature Scheme v3): false') ||
      [...report.matchAll(/^Number of signers: (\d+)$/gm)].map(m => m[1]).join(',') !== '1' ||
      sha1.length !== 1 || sha256.length !== 1 ||
      sha1[0][1] !== DEVELOPMENT_CERTIFICATE.sha1 ||
      sha256[0][1] !== DEVELOPMENT_CERTIFICATE.sha256) {
    throw Error('Dedicated development APK signing certificate mismatch.');
  }
  return DEVELOPMENT_CERTIFICATE;
}

export function requireBuildProfile(env, selected, api = githubApi) {
  const profile = env.QA_BUILD_PROFILE;
  if (profile === 'standard-qa') return Object.freeze({ profile, tree: '' });
  if (profile !== 'google-backup-dev') throw Error('Unsupported manual build profile.');
  if (env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || env.GITHUB_REF !== 'refs/heads/main' ||
      env.GITHUB_ACTOR !== 'im-tnyx' || env.GITHUB_TRIGGERING_ACTOR !== 'im-tnyx' ||
      env.GITHUB_RUN_ATTEMPT !== '1' || !isActionsRepository(env) || env.GITHUB_ACTOR_ID !== String(OWNER_ID) ||
      selected?.source !== 'main' || selected.platform !== 'android' || selected.mode !== 'build' ||
      selected.signing !== 'ephemeral' || selected.prNumber !== '' ||
      env.QA_EXPECTED_SHA !== selected.head || env.GITHUB_SHA !== selected.head ||
      selected.base !== selected.head || !SHA.test(selected.head)) {
    throw Error('Google development protected signing requires exact trusted main source.');
  }
  const commit = api('git/commits/' + selected.head);
  const tree = commit?.tree?.sha;
  if (commit?.sha !== selected.head || !SHA.test(tree)) throw Error('Exact Google development source tree unavailable.');
  return Object.freeze({ profile, tree });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const env = process.env;
    const selected = { source: env.ADMITTED_SOURCE, platform: env.ADMITTED_PLATFORM,
      mode: env.ADMITTED_MODE, signing: env.ADMITTED_SIGNING, prNumber: env.ADMITTED_PR_NUMBER,
      head: env.ADMITTED_HEAD, base: env.ADMITTED_BASE };
    const result = requireBuildProfile(env, selected);
    if (!env.GITHUB_OUTPUT) throw Error('Actions output required.');
    appendFileSync(env.GITHUB_OUTPUT, `profile=${result.profile}\ntree=${result.tree}\n`);
    console.log('Manual build profile admitted: ' + result.profile);
  } catch {
    console.error('Manual build profile denied.');
    process.exitCode = 1;
  }
}
