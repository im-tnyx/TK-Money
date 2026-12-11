/** One focused toolbar owner at a time. Keep the last visual snapshot during
 * a navigation handoff, but revoke its callbacks immediately on blur. */
export type TabToolbarEntry<T> = Readonly<{ owner: symbol; value: T; isFocused: () => boolean }>;

export function createTabToolbarOwner<T>() {
  let active: TabToolbarEntry<T> | null = null;
  let displayed: TabToolbarEntry<T> | null = null;
  const listeners = new Set<() => void>();

  return {
    publish(owner: symbol, value: T, isFocused: () => boolean) {
      if (!isFocused()) return;
      if (active?.owner === owner && active.value === value && active.isFocused === isFocused) return;
      const entry = { owner, value, isFocused };
      active = entry;
      displayed = entry;
      for (const listener of listeners) listener();
    },
    release(owner: symbol) {
      if (active?.owner === owner) active = null;
    },
    getSnapshot: () => displayed,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    invoke(entry: TabToolbarEntry<T>, action: () => void) {
      if (active !== entry || !entry.isFocused()) return false;
      action();
      return true;
    },
  };
}
