import { isExpoGoScopedDatabaseDirectory, isReviewedExpoGoHost, isScopedExpoGoOwner, matchesPreview,
  type V10RuntimeAdmission } from './v10-runtime-admission';

function unavailable(): never { throw new Error('Expo Go storage scope unavailable'); }

/** Android SQLite reports the canonical user-zero path. Never alias other users. */
export function canonicalDatabasePath(path: string): string {
  return path.replace(/^\/data\/user\/0\/host\.exp\.exponent\//, '/data/data/host.exp.exponent/');
}

/** The native document root and SQLite must agree on the host sandbox. Android
 * Go 58.0.7 returns a host-wide SQLite default, so supply the scoped file URI
 * explicitly. Uri.path decodes that URI once. iOS accepts a filesystem path. */
export function expoGoDatabaseLocation(admission: V10RuntimeAdmission, document: string, sqliteDefault: string) {
  if (!isScopedExpoGoOwner(admission) || !document.startsWith('file:///') ||
      /[?#\\\u0000-\u001f]|%(?:2f|5c|00)/i.test(document)) return unavailable();
  const uri = document.replace(/\/$/, '') + '/SQLite';
  const path = decodeURIComponent(uri.slice('file://'.length));
  if (path.split('/').includes('.') || !isExpoGoScopedDatabaseDirectory(admission.platform, admission.scopeKey, path)) {
    return unavailable();
  }
  if (admission.platform === 'android') {
    const host = /^\/data\/(?:data|user\/(?:0|[1-9]\d*))\/host\.exp\.exponent\/files(?=\/ExperienceData\/[^/]+\/SQLite$)/.exec(path)?.[0];
    if (!host || ![host + '/SQLite', path].some(value =>
      canonicalDatabasePath(value) === canonicalDatabasePath(sqliteDefault))) return unavailable();
    return { directory: uri, path: canonicalDatabasePath(path) };
  }
  if (sqliteDefault !== path || !path.includes('/Documents/ExponentExperienceData/') ||
      /[%?#]/.test(admission.scopeKey)) return unavailable();
  return { directory: path, path };
}

export async function readExpoGoLocation(admission: V10RuntimeAdmission, name: string) {
  if (!isScopedExpoGoOwner(admission)) return unavailable();
  const [{ Platform }, { isRunningInExpoGo, requireOptionalNativeModule }, application,
    { default: constants }, { Paths, File }, { defaultDatabaseDirectory }] = await Promise.all([
    import('react-native'), import('expo'), import('expo-application'), import('expo-constants'),
    import('expo-file-system'), import('expo-sqlite'),
  ]);
  if (!isRunningInExpoGo() || Platform.OS !== admission.platform ||
      !isReviewedExpoGoHost(Platform.OS, { applicationId: application.applicationId,
        nativeApplicationVersion: application.nativeApplicationVersion,
        expoVersion: requireOptionalNativeModule<{ expoVersion?: string }>('ExpoGo')?.expoVersion }) ||
      constants.manifest2?.extra?.scopeKey !== admission.scopeKey ||
      typeof defaultDatabaseDirectory !== 'string') return unavailable();
  const document = Paths.document;
  const location = expoGoDatabaseLocation(admission, document.uri, defaultDatabaseDirectory);
  const config = constants.expoConfig;
  const preview = matchesPreview({ manifestRuntimeVersion: constants.manifest2?.runtimeVersion,
    owner: config?.owner, slug: config?.slug, projectId: config?.extra?.eas?.projectId,
    previewMarker: config?.extra?.syntheticV10Preview, scopeKey: admission.scopeKey });
  if (admission.kind === 'expo-go-preview' && !preview) return unavailable();
  return { ...location, file: new File(document, 'SQLite', name), preview };
}

/** One main connection only. Compare the actual SQLite file before any schema
 * probe, enrollment or migration. This check never opens a second database. */
export function verifyDatabaseList(rows: readonly { name: string; file: string }[], expected: string) {
  if (rows.length !== 1 || rows[0].name !== 'main' ||
      canonicalDatabasePath(rows[0].file) !== expected) unavailable();
}
