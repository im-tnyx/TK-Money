import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type PropsWithChildren } from 'react';
import { useNavigation } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { TopBar } from './top-bar';
import { createTabToolbarOwner } from './tab-toolbar-owner';

type Toolbar = ComponentProps<typeof TopBar>;
type ToolbarOwner = ReturnType<typeof createTabToolbarOwner<Toolbar>>;
const TabToolbarContext = createContext<ToolbarOwner | null>(null);

function PersistentTabTopBar({ store }: { store: ToolbarOwner }) {
  const entry = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const toolbar: Toolbar = entry?.value ?? { title: '' };
  const onBack = toolbar.onBack;
  const rightAction = toolbar.rightAction;

  // No route-derived key or animation: only the focused toolbar props change.
  // Recheck ownership at press time, including while a native route is opening.
  return <View style={styles.topBar}>
    <TopBar {...toolbar}
      onBack={entry && onBack ? () => { store.invoke(entry, onBack); } : undefined}
      rightAction={entry && rightAction ? { ...rightAction, onPress: () => {
        store.invoke(entry, () => { if (!rightAction.disabled) rightAction.onPress(); });
      } } : undefined} />
  </View>;
}

/** Mounted once by TabsLayout, outside all animated tab/stack scenes.
 * The existing BackdropTargetProvider surrounds both content and chrome. */
export function TabToolbarProvider({ children }: PropsWithChildren) {
  const [store] = useState(() => createTabToolbarOwner<Toolbar>());
  return <TabToolbarContext.Provider value={store}>
    <View style={styles.shell}>
      {children}
      <PersistentTabTopBar store={store} />
    </View>
  </TabToolbarContext.Provider>;
}

/** Only the committed, focused screen can publish toolbar metadata.
 * A stable owner and focus subscription preserve the bar during ordinary renders. */
export function useTabToolbar(toolbar: Toolbar, eligible: boolean): boolean {
  const context = useContext(TabToolbarContext);
  const store = eligible ? context : null;
  const navigation = useNavigation();
  const owner = useRef(Symbol('tab-toolbar')).current;
  const latest = useRef(toolbar);
  const isFocused = useCallback(() => navigation.isFocused(), [navigation]);

  useLayoutEffect(() => {
    latest.current = toolbar;
    store?.publish(owner, toolbar, isFocused);
  }, [store, owner, toolbar, isFocused]);

  useLayoutEffect(() => {
    if (!store) return;
    const publish = () => store.publish(owner, latest.current, isFocused);
    const release = () => store.release(owner);
    const unsubscribeFocus = navigation.addListener('focus', publish);
    const unsubscribeBlur = navigation.addListener('blur', release);
    publish();
    return () => { unsubscribeFocus(); unsubscribeBlur(); release(); };
  }, [store, navigation, owner, isFocused]);

  return store !== null;
}

const styles = StyleSheet.create({
  shell: { flex: 1 },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
});
