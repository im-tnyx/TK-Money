// QA4b shared canonical identity; preserve the existing Expo/EAS project link.
// Pure functions only: this file
// never reads credentials, generates keys, modifies source files or builds.
// Native generation is scratch-only; actual signing remains a later operation.

const CANONICAL_PACKAGE = 'com.tanik';
const LEGACY_PACKAGE = 'com.tanik.tio';

const PRODUCTION = Object.freeze({
  "owner": "tnyx-23",
  "slug": "tanik",
  "projectId": "2c9820da-ab05-4bd0-9cf5-f6c646667cc5",
  "androidPackage": CANONICAL_PACKAGE,
  "iosBundleIdentifier": CANONICAL_PACKAGE
});
export const QA_IDENTITY = Object.freeze({
  "androidPackage": CANONICAL_PACKAGE,
  "name": "Tanik",
  "slug": "tanik",
  "scheme": "tanik",
  "platform": "android",
  "dataMode": "synthetic-only",
  "signingMode": "ephemeral-debug",
  "upgradePolicy": "same-certificate-only"
});

// One standalone QA APK for the two reviewed 64-bit Android ABIs.
// The evidence field "abi" is a canonical comma-separated list; a single
// ABI or an arbitrary architecture is not an accepted current build.
export const QA_ABIS = Object.freeze(['arm64-v8a','x86_64']);
export const QA_ABI = QA_ABIS.join(',');
export const QA_ELF_MACHINES = Object.freeze({'arm64-v8a':183,'x86_64':62});
export const QA_NATIVE_LIBRARY_PATH = /^lib\/(arm64-v8a|x86_64)\/[A-Za-z0-9_.+-]+\.so$(?![\s\S])/;
export const QA_REQUIRED_NATIVE_LIBRARIES = Object.freeze(QA_ABIS.flatMap(abi=>
  ['libreactnative.so','libhermesvm.so'].map(name=>'lib/'+abi+'/'+name)));

export function nativeLibraryAbi(name){
  const match=typeof name==='string'?QA_NATIVE_LIBRARY_PATH.exec(name):null;
  if(!match)throw Error('Unexpected QA native library path.');
  return match[1];
}

export function verifyRequiredNativeLibraries(libraries){
  if(!Array.isArray(libraries)||new Set(libraries).size!==libraries.length)throw Error('Invalid native library inventory.');
  for(const name of libraries)nativeLibraryAbi(name);
  const missing=QA_REQUIRED_NATIVE_LIBRARIES.filter(name=>!libraries.includes(name));
  if(missing.length)throw Error('Required native libraries missing: '+missing.join(', '));
}

// One generated Kotlin host path for preparation, compilation and final verification.
export const QA_NATIVE_HOST_PATH = ['android','app','src','main','java',
  ...QA_IDENTITY.androidPackage.split('.'),'MainApplication.kt'].join('/');

// The previous Expo/EAS identity (and its former QA descendant) is a
// reserved namespace, even though both begin with the shorter new package.
// Resolve the reviewed Gradle placeholder only at the preparation boundary.
export function isQaProviderAuthority(authority, allowPlaceholder = false) {
  if (typeof authority !== 'string') return false;
  const placeholder = '${applicationId}.';
  const prefix = QA_IDENTITY.androidPackage + '.';
  const resolved = allowPlaceholder && authority.startsWith(placeholder)
    ? prefix + authority.slice(placeholder.length) : authority;
  const legacy = LEGACY_PACKAGE;
  const normalized = resolved.toLowerCase();
  return resolved.startsWith(prefix) &&
    /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(resolved.slice(prefix.length)) &&
    normalized !== legacy && !normalized.startsWith(legacy + '.');
}

export function requireProductionProject(project) {
  for (const key of Object.keys(PRODUCTION)) {
    if (project?.[key] !== PRODUCTION[key]) throw Error('Unexpected source project identity: '+key);
  }
}

export function createMobileQaConfig(config, project) {
  requireProductionProject(project);
  if (!config || typeof config !== 'object' || Array.isArray(config) ||
      config.owner !== PRODUCTION.owner || config.slug !== PRODUCTION.slug ||
      config.android?.package !== PRODUCTION.androidPackage ||
      config.ios?.bundleIdentifier !== PRODUCTION.iosBundleIdentifier ||
      config.extra?.eas?.projectId !== PRODUCTION.projectId ||
      config.updates?.url !== 'https://u.expo.dev/'+PRODUCTION.projectId) {
    throw Error('Resolved source does not match the approved production baseline.');
  }
  // Only a JSON configuration snapshot is accepted. Never mutate the selected
  // source or the normal Expo/EAS project configuration in the repository.
  const qa = JSON.parse(JSON.stringify(config));
  delete qa.owner;
  delete qa.runtimeVersion;
  delete qa.sdkVersion;
  delete qa._internal;
  delete qa.ios;
  delete qa.web;
  delete qa.notification;
  qa.name = QA_IDENTITY.name;
  qa.slug = QA_IDENTITY.slug;
  qa.scheme = QA_IDENTITY.scheme;
  qa.platforms = ['android'];
  qa.android = { ...qa.android, package: QA_IDENTITY.androidPackage, allowBackup: false };
  delete qa.android.intentFilters;
  delete qa.android.googleServicesFile;
  // Replace, rather than merge, update configuration: no production URL,
  // channel headers, code-signing certificate or runtime fingerprint.
  qa.updates = { enabled: false, checkAutomatically: 'NEVER', useEmbeddedUpdate: true };
  // Only synthetic QA metadata is admitted; other source extras may contain
  // environment-specific service IDs and require a separate QA review.
  if (Object.keys(qa.extra).some(key => key !== 'eas')) throw Error('Unreviewed source extras in QA configuration.');
  qa.extra = { mobileQa: { dataMode: QA_IDENTITY.dataMode, productionDataAllowed: false } };
  validateMobileQaConfig(qa);
  return qa;
}

export function validateMobileQaConfig(config) {
  const present = (object,key) => Object.prototype.hasOwnProperty.call(object??{},key);
  const extra = config?.extra;
  if (config?.name !== QA_IDENTITY.name || config.slug !== QA_IDENTITY.slug ||
      config.scheme !== QA_IDENTITY.scheme || JSON.stringify(config.platforms)!=='["android"]' ||
      config.android?.package !== QA_IDENTITY.androidPackage || config.android.allowBackup !== false ||
      present(config,'owner') || present(config,'runtimeVersion') || present(config,'sdkVersion') ||
      present(config,'ios') || present(config,'web') || present(config,'_internal') ||
      present(config,'notification') || present(config.android,'intentFilters') || present(config.android,'googleServicesFile') ||
      config.updates?.enabled !== false || config.updates.checkAutomatically !== 'NEVER' ||
      config.updates.useEmbeddedUpdate !== true ||
      Object.keys(config.updates).some(key=>!['enabled','checkAutomatically','useEmbeddedUpdate'].includes(key)) ||
      !extra || Object.keys(extra).length!==1 ||
      extra.mobileQa?.dataMode !== QA_IDENTITY.dataMode || extra.mobileQa.productionDataAllowed !== false ||
      Object.keys(extra.mobileQa).length !== 2) throw Error('QA configuration isolation check failed.');
  return config;
}

export function signingDecision({installedCertificate, candidateCertificate}={}) {
  // Fingerprints are public SHA-256 values, not signing credentials. The
  // caller must supply fingerprints measured from the actual installed and
  // candidate APKs; no automatic uninstall, data clear or replacement.
  const valid = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
  if (!valid(candidateCertificate)) throw Error('Verified candidate certificate SHA-256 required.');
  if (installedCertificate === null) return 'fresh-install-only';
  if (!valid(installedCertificate)) throw Error('Installed certificate unknown; do not replace or clear data.');
  return installedCertificate === candidateCertificate ? 'same-certificate-upgrade-candidate' : 'blocked-certificate-mismatch';
}
