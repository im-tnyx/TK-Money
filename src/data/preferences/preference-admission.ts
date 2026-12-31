/** Process-retained write barrier. Never stores values or changes preferences. */
export function createPreferenceAdmission() {
  let held = false;
  let maintenance: object | null = null;
  let startup: object | null = null;
  const pending = new Set<Promise<unknown>>();
  return Object.freeze({
    write<T>(work: () => Promise<T>): Promise<T> {
      if (held || maintenance || startup) return Promise.reject(new Error('Preferences are being backed up. Try again.'));
      const task = Promise.resolve().then(work);
      pending.add(task);
      void task.then(() => pending.delete(task), () => pending.delete(task));
      return task;
    },
    async snapshot<T>(work: () => Promise<T>): Promise<T> {
      if (held || maintenance || startup) throw new Error('Preference snapshot busy');
      held = true;
      try { await Promise.allSettled([...pending]); return await work(); }
      finally { held = false; }
    },
    /** Establish before providers mount. A stale startup callback cannot clear
     * a later Fast Refresh fence; a failed startup leaves writes quarantined. */
    beginStartup() {
      const token = Object.freeze({});
      startup = token;
      return Object.freeze({
        releaseVerified() {
          if (startup === null) return;
          if (startup !== token || held || maintenance) throw new Error('Stale preference startup');
          startup = null;
        },
      });
    },
    async claimMaintenance() {
      if (held || maintenance) throw new Error('Preference maintenance unavailable');
      const token = Object.freeze({});
      maintenance = token;
      await Promise.allSettled([...pending]);
      const requireCurrent = () => { if (maintenance !== token) throw new Error('Stale preference maintenance'); };
      return Object.freeze({
        isCurrent: () => maintenance === token,
        async run<T>(work: () => Promise<T>): Promise<T> { requireCurrent(); const value = await work(); requireCurrent(); return value; },
        releaseVerified(settle?: () => boolean | void) {
          requireCurrent(); maintenance = null;
          try {
            if (settle?.() === false) throw new Error('Preference settlement incomplete');
          } catch (error) { maintenance = token; throw error; }
        },
      });
    },
  });
}
const key = Symbol.for('tk-money.backup.preference-admission-v1');
const registry = globalThis as typeof globalThis & { [key]?: ReturnType<typeof createPreferenceAdmission> };
if (!registry[key]) Object.defineProperty(registry, key, { value: createPreferenceAdmission(), writable: false, configurable: false });
export const preferenceAdmission = registry[key]!;
