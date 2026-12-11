/** A public synthetic marker in an isolated diagnostic app, never a production encryption key. */
export const SECURE_STORE_FIXTURE_ITEM = 'tk-money.secure-store.fixture.v1';
export const SECURE_STORE_FIXTURE_SERVICE = 'tk-money-diagnostic-v1';
const marker = 'tk-money-public-secure-store-fixture-v1';

type Store = Readonly<{
  available: () => Promise<boolean>;
  read: (item: typeof SECURE_STORE_FIXTURE_ITEM) => Promise<string | null>;
  write: (item: typeof SECURE_STORE_FIXTURE_ITEM, value: string) => Promise<void>;
}>;
type Action = Readonly<{ type: 'inspect' } | { type: 'initialize'; freshInstallationConfirmed: true }>;
type Stage = 'runtime' | 'busy' | 'action' | 'availability' | 'read' | 'conflict' | 'lost-or-uncertain' | 'write' | 'verify';
export type SecureStoreFixtureResult = Readonly<
  { status: 'missing' | 'verified' | 'created' } |
  { status: 'blocked'; stage: Stage }
>;

/** One owner per dedicated diagnostic JS lifetime. The SDK has no atomic create-if-absent API.
 * Do not use this fixture as a production key provider or absence/provisioning proof.
 */
export function createSecureStoreFixture(store: Store) {
  let active = false;
  let observed = false;
  let attempted = false;
  return async function run(action: Action): Promise<SecureStoreFixtureResult> {
    if (active) return { status: 'blocked', stage: 'busy' };
    if (!action || (action.type !== 'inspect' && (action.type !== 'initialize' || action.freshInstallationConfirmed !== true))) {
      return { status: 'blocked', stage: 'action' };
    }
    active = true;
    let stage: Stage = 'availability';
    try {
      if (await store.available() !== true) return { status: 'blocked', stage };
      stage = 'read';
      const value = await store.read(SECURE_STORE_FIXTURE_ITEM);
      if (value === marker) { observed = true; return { status: 'verified' }; }
      if (value !== null) return { status: 'blocked', stage: 'conflict' };
      // Null may also mean invalidation; never recreate observed or uncertain evidence.
      if (observed || attempted) return { status: 'blocked', stage: 'lost-or-uncertain' };
      if (action.type === 'inspect') return { status: 'missing' };
      attempted = true;
      stage = 'write';
      await store.write(SECURE_STORE_FIXTURE_ITEM, marker);
      stage = 'verify';
      if (await store.read(SECURE_STORE_FIXTURE_ITEM) !== marker) return { status: 'blocked', stage };
      observed = true;
      return { status: 'created' };
    } catch {
      // Native exceptions may contain private paths or values; only return the stage.
      return { status: 'blocked', stage };
    } finally { active = false; }
  };
}

/** Adapter supplied only by a separate native diagnostic build. No SDK dependency in the app. */
export async function createNativeSecureStoreFixture(store: Store) {
  const blocked = async (_action: Action): Promise<SecureStoreFixtureResult> => ({ status: 'blocked', stage: 'runtime' });
  if (typeof __DEV__ === 'undefined' || !__DEV__) return blocked;
  try {
    const { Platform } = await import('react-native');
    return Platform.OS === 'android' || Platform.OS === 'ios' ? createSecureStoreFixture(store) : blocked;
  } catch { return blocked; }
}
