import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { useNavigation } from 'expo-router';
import type { IntegratedAccountEntry } from './integrated-account-screen-adapter';
import type { IntegratedAccountCompositionNavigation } from './integrated-account-composition-navigation';

type Lease = NonNullable<ReturnType<IntegratedAccountCompositionNavigation['attach']>>;

/** A single mounted renderer holds the coordinator lease. The parent Expo
 * route owns native focus; the in-memory scene owns local callback admission. */
export function useIntegratedAccountComposition(coordinator: IntegratedAccountCompositionNavigation) {
  const [initial] = useState(() => coordinator);
  const [lease, setLease] = useState<Lease | null>(null);
  const scene = useSyncExternalStore(initial.subscribe, initial.getSnapshot, initial.getSnapshot);
  const navigation = useNavigation();
  useLayoutEffect(() => {
    if (initial !== coordinator) return;
    const attached = initial.attach();
    setLease(attached);
    return () => { attached?.release(); };
  }, [initial, coordinator]);
  const isSceneCurrent = () => coordinator === initial && lease?.isCurrent(scene) === true;
  const focused = () => isSceneCurrent() && navigation.isFocused();
  return {
    scene, adapter: initial.adapter, available: isSceneCurrent(), isSceneCurrent,
    onEntry: (entry: IntegratedAccountEntry) => { lease?.enter(scene, entry, focused); },
    onExit: (entry: IntegratedAccountEntry) => { lease?.exit(scene, entry, focused); },
  };
}
