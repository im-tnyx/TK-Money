import project from '../../../config/expo-go-storage-identity.json';

export const V10_EXPO_GO_PREVIEW_MARKER = 'tk-money-synthetic-v10-expo-go-v1';
type Platform = 'android' | 'ios' | 'web' | string;
type RuntimeFacts = Readonly<{
  platform: Platform;
  dev: boolean | undefined;
  executionEnvironment: unknown;
  appOwnership: unknown;
  expoVersion: unknown;
  manifestRuntimeVersion: unknown;
  owner: unknown;
  slug: unknown;
  projectId: unknown;
  previewMarker: unknown;
  scopeKey: unknown;
}>;
export type V10RuntimeAdmission = Readonly<{ kind: 'development' | 'expo-go-preview'; platform: 'android' | 'ios'; scopeKey: string | null }>;
const issued = new WeakSet<V10RuntimeAdmission>();

/** Public preview metadata is a consistency check, not authentication. Expo Go
 * native ownership and per-experience storage are separate admission facts. */
export function resolveV10RuntimeAdmission(facts: RuntimeFacts): V10RuntimeAdmission | null {
  if (facts.platform !== 'android' && facts.platform !== 'ios') return null;
  if (facts.dev === true) {
    if (!['bare', 'standalone', 'storeClient'].includes(String(facts.executionEnvironment))) return null;
    const admission = Object.freeze({ kind: 'development' as const, platform: facts.platform, scopeKey: validScopeKey(facts.scopeKey) ? facts.scopeKey : null });
    issued.add(admission);
    return admission;
  }
  if (facts.dev !== false || facts.executionEnvironment !== 'storeClient' || facts.appOwnership !== 'expo' ||
      typeof facts.expoVersion !== 'string' || !facts.expoVersion.trim() ||
      facts.manifestRuntimeVersion !== 'exposdk:58.0.0' ||
      facts.owner !== project.owner || facts.slug !== project.slug || facts.projectId !== project.projectId ||
      facts.previewMarker !== V10_EXPO_GO_PREVIEW_MARKER || !validScopeKey(facts.scopeKey)) return null;
  const admission = Object.freeze({ kind: 'expo-go-preview' as const, platform: facts.platform, scopeKey: facts.scopeKey });
  issued.add(admission);
  return admission;
}

export function isIssuedV10RuntimeAdmission(value: V10RuntimeAdmission | undefined): value is V10RuntimeAdmission {
  return !!value && issued.has(value);
}

function validScopeKey(value: unknown): value is string {
  return typeof value === 'string' && !/[\uD800-\uDFFF]/u.test(value) && value.length > 0 && value.length <= 255 &&
    !/(^\/|\/\/|(?:^|\/)\.\.?(?:\/|$)|[\\\u0000-\u001f\u007f\s])/u.test(value);
}

/** The locked Expo SQLite native modules append /SQLite to their scoped app
 * context. Expo Go's Android ScopedContext uses ExperienceData/<URL-encoded
 * scopeKey> using Java form encoding; iOS ReactAppManager uses ExponentExperienceData/<scopeKey>.
 * Refuse an unscoped host directory before opening a financial file. */
export function isExpoGoScopedDatabaseDirectory(platform: Platform, scopeKey: string, directory: unknown): boolean {
  if (!validScopeKey(scopeKey) || typeof directory !== 'string' || !directory.startsWith('/') ||
      directory.includes('\\') || directory.includes('//') || directory.split('/').includes('..')) return false;
  if (platform === 'android') return directory.endsWith(`/ExperienceData/${encodeURIComponent(scopeKey).replace(/[!'()~]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)}/SQLite`);
  if (platform === 'ios') return directory.endsWith(`/ExponentExperienceData/${scopeKey}/SQLite`);
  return false;
}
