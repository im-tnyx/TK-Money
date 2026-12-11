import { createReservedSyntheticConnectionOpener, getOrCreateSyntheticComposition,
  retireSyntheticV3ForRestart } from '../../data/sqlite/native-database';
import type { SqliteDriver } from '../../data/sqlite/database';
import { createIsolatedV10AccountComposition } from './isolated-account-upgrade-orchestrator';

// Inactive candidate. No provider or route imports this module. The single
// composition holds the versioned reserved native open capability. V3
// retirement latches this runtime; V10 admission requires a full process restart.
export const retireNativeV3ForRestart = retireSyntheticV3ForRestart;
export function getNativeV10AccountCandidate() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) throw new Error('Synthetic storage is development only');
  return getOrCreateSyntheticComposition('v10', () => {
    let open!: () => Promise<SqliteDriver>;
    const candidate = createIsolatedV10AccountComposition(() => open());
    open = createReservedSyntheticConnectionOpener(candidate, 'v10');
    return candidate;
  });
}

/** Future sole development owner. This deliberately does not use the retained
 * V3/V10 migration capability. Construction is inert until explicit initialization.
 * The canonical registry rejects both retained modes, including after a close.
 * A full process restart is required before later provider selection. */
export function getNativeV10DevelopmentOwner() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) throw new Error('Synthetic storage is development only');
  return getOrCreateSyntheticComposition('v10-development', () => {
    let open!: () => Promise<SqliteDriver>;
    const candidate = createIsolatedV10AccountComposition(() => open());
    open = createReservedSyntheticConnectionOpener(candidate, 'v10-development');
    return candidate;
  });
}
