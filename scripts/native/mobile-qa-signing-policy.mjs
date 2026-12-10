import { validateContext, signingInputArtifactName, checksumText } from './stage-mobile-qa-artifact.mjs';
import { FINAL_CHECKS } from './verify-mobile-qa-apk.mjs';
import { QA_IDENTITY, QA_ABI } from './mobile-qa-identity.mjs';

// QA4d-B1: pure policy and measured handoff validation, not a signer.
// A future protected runner must authenticate metadata, independently measure
// bytes and reverify native content before handling the signing key.
export const SIGNING_ENVIRONMENT = 'mobile-signing';
const REPOSITORY_ID = 1475367706;
const OWNER_ID = 271889561;
const MAX_APK_BYTES = 512 * 1024 * 1024;
const MAX_ARCHIVE_BYTES = 1024 * 1024 * 1024;
const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function digest(value) {
  return typeof value === 'string' && value.length === 64 && !/[^0-9a-f]/.test(value);
}
function archiveDigest(value) {
  if (typeof value !== 'string') throw Error('Missing archive digest.');
  const hash = value.startsWith('sha256:') ? value.slice(7) : value;
  if (!digest(hash)) throw Error('Invalid archive digest.');
  return hash;
}
function positiveSize(value, max) {
  return Number.isSafeInteger(value) && value > 0 && value <= max;
}
function requireMainBuild(context) {
  const c = validateContext(context);
  if (c.source !== 'main' || c.prNumber !== '' ||
      c.sourceSha !== c.baseSha || c.sourceSha !== c.orchestrationSha ||
      c.sourceSha.length !== 40 || /[^0-9a-f]/.test(c.sourceSha) ||
      !digest(c.manifestDigest) || !digest(c.lockDigest)) {
    throw Error('Persistent test signing requires exact reviewed main.');
  }
  return c;
}
export function requireSigningAdmission(context, runtime, currentMain) {
  const c = requireMainBuild(context);
  if (runtime?.MOBILE_SIGNING_ENABLED !== 'true') throw Error('Persistent test signing is disabled.');
  if (runtime.QA_SIGNING !== 'persistent-test' ||
      runtime.GITHUB_REPOSITORY !== c.repository ||
      runtime.GITHUB_REPOSITORY_ID !== String(REPOSITORY_ID) ||
      runtime.GITHUB_REPOSITORY_OWNER_ID !== String(OWNER_ID) ||
      runtime.GITHUB_REF !== 'refs/heads/main' ||
      runtime.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
      runtime.GITHUB_ACTOR !== 'im-tnyx' ||
      runtime.GITHUB_ACTOR_ID !== String(OWNER_ID) ||
      runtime.GITHUB_TRIGGERING_ACTOR !== 'im-tnyx' ||
      runtime.GITHUB_SHA !== c.sourceSha ||
      runtime.GITHUB_RUN_ID !== c.runId ||
      runtime.GITHUB_RUN_NUMBER !== c.runNumber ||
      runtime.GITHUB_RUN_ATTEMPT !== c.attempt) {
    throw Error('Persistent signing runtime does not match admitted main build.');
  }
  if (currentMain?.ref !== 'refs/heads/main' ||
      currentMain.object?.type !== 'commit' || currentMain.object.sha !== c.sourceSha) {
    throw Error('Main moved; dispatch again.');
  }
  return true;
}

// Shape checks only. Never return key bytes, alias or passwords.
// The actual signer must validate JKS, private-key access and certificate.
function canonicalBase64(value) {
  if (typeof value !== 'string' || value.length < 64 || value.length > 65536 ||
      value.length % 4 !== 0 || /[^A-Za-z0-9+/=]/.test(value) ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  const pad = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  const last = BASE64.indexOf(value[value.length - pad - 1]);
  return pad === 2 ? last % 16 === 0 : pad === 1 ? last % 4 === 0 : true;
}
function passwordShape(value) {
  return typeof value === 'string' && value.length >= 6 && value.length <= 1024 &&
    !/[\x00-\x1f\x7f]/.test(value) && value.trim().length > 0 &&
    value.trim().toLowerCase() !== 'false';
}
export function validateAndroidSigningSettings(settings) {
  if (settings?.MOBILE_SIGNING_ENABLED !== 'true') throw Error('Persistent test signing is disabled.');
  if (!canonicalBase64(settings.ANDROID_KEYSTORE_BASE64) ||
      settings.ANDROID_KEY_ALIAS !== 'tanik-test' ||
      !passwordShape(settings.ANDROID_KEYSTORE_PASSWORD) ||
      !passwordShape(settings.ANDROID_KEY_PASSWORD) ||
      !digest(settings.ANDROID_CERT_SHA256)) {
    throw Error('Invalid or missing Android test signing configuration.');
  }
  return Object.freeze({storeType:'JKS',certificateSha256:settings.ANDROID_CERT_SHA256});
}

// upload must come from the exact run's trusted upload outputs, artifact
// from authenticated metadata, and measured from independent byte reads.
// Do not accept a caller-chosen artifact ID or trust claims in build-info.
export function validateSigningArtifactMetadata(context, upload, artifact) {
  const c = requireMainBuild(context);
  const expectedName = signingInputArtifactName(c);
  const expectedArchiveSha = archiveDigest(upload?.digest);
  if (typeof upload?.id !== 'string' || !/^[1-9][0-9]*$/.test(upload.id) ||
      !Number.isSafeInteger(Number(upload.id)) ||
      !Number.isSafeInteger(artifact?.id) || String(artifact.id) !== upload.id ||
      artifact.name !== expectedName || artifact.expired !== false ||
      !positiveSize(artifact.size_in_bytes, MAX_ARCHIVE_BYTES) ||
      archiveDigest(artifact.digest) !== expectedArchiveSha ||
      !Number.isSafeInteger(artifact.workflow_run?.id) ||
      String(artifact.workflow_run.id) !== c.runId ||
      artifact.workflow_run.repository_id !== REPOSITORY_ID ||
      artifact.workflow_run.head_repository_id !== REPOSITORY_ID ||
      artifact.workflow_run.head_branch !== 'main' ||
      artifact.workflow_run.head_sha !== c.sourceSha) {
    throw Error('Artifact is not the exact upload from admitted main.');
  }
  return Object.freeze({artifactId:upload.id,archiveSha256:expectedArchiveSha,archiveBytes:artifact.size_in_bytes});
}

export function validateSigningHandoff(context, upload, artifact, measured, info, sums) {
  const c = requireMainBuild(context);
  const expectedName = signingInputArtifactName(c);
  const meta = validateSigningArtifactMetadata(c,upload,artifact);
  if (measured?.archiveSha256 !== meta.archiveSha256 ||
      measured.archiveBytes !== meta.archiveBytes ||
      !digest(measured.apkSha256) || !digest(measured.infoSha256) ||
      !positiveSize(measured.apkBytes, MAX_APK_BYTES)) {
    throw Error('Artifact is not the exact measured upload from admitted main.');
  }
  const s = info?.source, r = info?.run, a = info?.apk;
  if (info?.schemaVersion !== 2 || info.repository !== c.repository ||
      info.platform !== 'android' || info.buildMode !== 'build' ||
      info.artifact?.name !== expectedName || info.artifact.role !== 'signing-input' || info.artifact.retentionDays !== 1 ||
      s?.kind !== 'main' || s.prNumber !== null || s.sha !== c.sourceSha ||
      s.baseSha !== c.baseSha || s.orchestrationSha !== c.orchestrationSha ||
      s.manifestSha256 !== c.manifestDigest || s.lockSha256 !== c.lockDigest ||
      r?.id !== c.runId || r.number !== c.runNumber || r.attempt !== c.attempt ||
      info.dataMode !== 'synthetic-only' || info.allowBackup !== false ||
      info.otaEnabled !== false || info.fullIntegrityAccepted !== true ||
      info.deviceAccepted !== false || !info.checks ||
      Object.keys(info.checks).length !== FINAL_CHECKS.length ||
      FINAL_CHECKS.some(key => info.checks[key] !== true) ||
      a?.name !== 'Tanik-debug.apk' || a.package !== QA_IDENTITY.androidPackage ||
      a.label !== QA_IDENTITY.name || a.variant !== 'debug' || a.abi !== QA_ABI ||
      a.signingMode !== 'ephemeral-debug' || a.sha256 !== measured.apkSha256 ||
      a.bytes !== measured.apkBytes || !digest(a.certificateSha256) ||
      !digest(a.bundleSha256) || !positiveSize(a.bundleBytes, MAX_APK_BYTES) ||
      a.bundleBytes < 100 || !positiveSize(a.versionCode, 2100000000) ||
      typeof a.versionName !== 'string' || /[^0-9.]/.test(a.versionName) ||
      !/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(a.versionName) ||
      sums !== checksumText(measured.apkSha256, measured.infoSha256)) {
    throw Error('Invalid measured synthetic APK handoff evidence.');
  }
  // Narrow receipt, not an independent native verification or signing result.
  return Object.freeze({
    artifactId:meta.artifactId,archiveSha256:meta.archiveSha256,archiveBytes:meta.archiveBytes,
    inputInfoSha256:measured.infoSha256,sourceSha:c.sourceSha,
    runId:c.runId,attempt:c.attempt,inputApkSha256:a.sha256,inputApkBytes:a.bytes,
    inputCertificateSha256:a.certificateSha256,bundleSha256:a.bundleSha256,versionCode:a.versionCode
  });
}
export function requireUpgradeCandidate(installed, candidate, expectedCertificate) {
  if (!digest(expectedCertificate) || installed?.package !== QA_IDENTITY.androidPackage ||
      candidate?.package !== QA_IDENTITY.androidPackage ||
      installed.certificateSha256 !== expectedCertificate ||
      candidate.certificateSha256 !== expectedCertificate ||
      !positiveSize(installed.versionCode, 2100000000) ||
      !positiveSize(candidate.versionCode, 2100000000) ||
      candidate.versionCode <= installed.versionCode) {
    throw Error('Same-package, same-certificate increasing-version upgrade required.');
  }
  return true;
}
