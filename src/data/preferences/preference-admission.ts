/** Process-retained write barrier. Never stores values or changes preferences. */
export function createPreferenceAdmission() {
  let held = false;
  const pending = new Set<Promise<unknown>>();
  return Object.freeze({
    write<T>(work: () => Promise<T>): Promise<T> {
      if (held) return Promise.reject(new Error('Preferences are being backed up. Try again.'));
      const task = Promise.resolve().then(work);
      pending.add(task);
      void task.then(() => pending.delete(task), () => pending.delete(task));
      return task;
    },
    async snapshot<T>(work: () => Promise<T>): Promise<T> {
      if (held) throw new Error('Preference snapshot busy');
      held = true;
      try { await Promise.allSettled([...pending]); return await work(); }
      finally { held = false; }
    },
  });
}
const key = Symbol.for('tk-money.backup.preference-admission-v1');
const registry = globalThis as typeof globalThis & { [key]?: ReturnType<typeof createPreferenceAdmission> };
if (!registry[key]) Object.defineProperty(registry, key, { value: createPreferenceAdmission(), writable: false, configurable: false });
export const preferenceAdmission = registry[key]!;
