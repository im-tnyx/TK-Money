/** Local display labels only. These IDs never identify financial accounts or account types. */
export const MAX_CUSTOM_GROUPS = 5;
export const MAX_CUSTOM_GROUP_NAME_LENGTH = 20;
export type CustomGroup = Readonly<{ id: string; name: string }>;
export type CustomGroupPreferences = Readonly<{
  version: 1;
  nextId: number;
  groups: readonly CustomGroup[];
}>;
export type CustomGroupAction =
  | { type: 'add'; name: string }
  | { type: 'rename'; id: string; name: string }
  | { type: 'remove'; id: string };
type ValidationError = 'name' | 'duplicate' | 'limit' | 'missing';
export type CustomGroupResult = 'saved' | 'unchanged' | 'stale' | 'failed' | ValidationError;
export type CustomGroupStore = {
  read: () => Promise<string | null>;
  write: (preferences: CustomGroupPreferences) => Promise<void>;
};

export function defaultCustomGroups(): CustomGroupPreferences {
  return { version: 1, nextId: 1, groups: [] };
}

export function normalizeCustomGroupName(input: string): string | null {
  if (typeof input !== 'string' || /[\p{Cc}\p{Cf}]/u.test(input)) return null;
  const name = input.normalize('NFC').trim().replace(/\s+/gu, ' ');
  return name.length > 0 && name.length <= MAX_CUSTOM_GROUP_NAME_LENGTH ? name : null;
}
function fold(name: string): string {
  return name.normalize('NFC').toLocaleLowerCase('en');
}
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function idNumber(value: unknown): number | null {
  if (typeof value !== 'string' || !/^custom-[1-9][0-9]*$/.test(value)) return null;
  const n = Number(value.slice(7));
  return Number.isSafeInteger(n) && value === 'custom-' + n ? n : null;
}
export function isCustomGroupPreferences(value: unknown, builtInNames: readonly string[]): value is CustomGroupPreferences {
  if (!record(value) || Object.keys(value).length !== 3 || value.version !== 1 ||
      typeof value.nextId !== 'number' || !Number.isSafeInteger(value.nextId) || value.nextId < 1 ||
      !Array.isArray(value.groups) || value.groups.length > MAX_CUSTOM_GROUPS) return false;
  const nextId = value.nextId;
  const seenNames = new Set(builtInNames.map(fold));
  const seenIds = new Set<number>();
  return value.groups.every((group: unknown) => {
    if (!record(group) || Object.keys(group).length !== 2 || typeof group.name !== 'string' ||
        normalizeCustomGroupName(group.name) !== group.name) return false;
    const id = idNumber(group.id);
    const name = fold(group.name);
    if (id === null || id >= nextId || seenIds.has(id) || seenNames.has(name)) return false;
    seenIds.add(id);
    seenNames.add(name);
    return true;
  });
}
export function parseCustomGroups(raw: string | null, builtInNames: readonly string[]): CustomGroupPreferences {
  if (raw === null) return defaultCustomGroups();
  const value: unknown = JSON.parse(raw);
  if (!isCustomGroupPreferences(value, builtInNames)) throw Error('Invalid custom account group preferences');
  return { version: 1, nextId: value.nextId, groups: value.groups.map(({ id, name }) => ({ id, name })) };
}

export function applyCustomGroupAction(current: CustomGroupPreferences, action: CustomGroupAction, builtInNames: readonly string[]):
  { ok: true; preferences: CustomGroupPreferences } | { ok: false; error: ValidationError } {
  if (!isCustomGroupPreferences(current, builtInNames)) throw Error('Invalid current custom group preferences');
  const target = action.type === 'add' ? undefined : current.groups.find(({ id }) => id === action.id);
  if (action.type !== 'add' && !target) return { ok: false, error: 'missing' };
  if (action.type === 'remove') return { ok: true, preferences: { ...current, groups: current.groups.filter(({ id }) => id !== action.id) } };
  if (action.type === 'add' && (current.groups.length >= MAX_CUSTOM_GROUPS || current.nextId >= Number.MAX_SAFE_INTEGER)) {
    return { ok: false, error: 'limit' };
  }
  const name = normalizeCustomGroupName(action.name);
  if (!name) return { ok: false, error: 'name' };
  const folded = fold(name);
  if (builtInNames.some((label) => fold(label) === folded) ||
      current.groups.some((group) => group.id !== target?.id && fold(group.name) === folded)) {
    return { ok: false, error: 'duplicate' };
  }
  if (action.type === 'rename') {
    if (target?.name === name) return { ok: true, preferences: current };
    return { ok: true, preferences: { ...current, groups: current.groups.map((group) => group.id === action.id ? { ...group, name } : group) } };
  }
  return { ok: true, preferences: { ...current, nextId: current.nextId + 1, groups: [...current.groups, { id: 'custom-' + current.nextId, name }] } };
}

export type CustomGroupState = Readonly<{
  preferences: CustomGroupPreferences;
  isReady: boolean;
  isSaving: boolean;
  hasReadError: boolean;
}>;

/** One in-flight operation, committed snapshots only, stable IDs across deletion and reentry. */
export function createCustomGroupController(store: CustomGroupStore, builtInNames: readonly string[]) {
  const reserved = [...builtInNames];
  let state: CustomGroupState = { preferences: defaultCustomGroups(), isReady: false, isSaving: false, hasReadError: false };
  let epoch = 0;
  let reading = false;
  let writing = false;
  const listeners = new Set<() => void>();
  function update(patch: Partial<CustomGroupState>) {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }
  async function reload(required: boolean) {
    if (writing) throw new Error('Preference write still pending');
    const stamp = ++epoch;
    reading = true;
    update({ isReady: false, hasReadError: false });
    try {
      const preferences = parseCustomGroups(await store.read(), reserved);
        if (stamp === epoch) update({ preferences, isReady: true });
    } catch (error) {
      if (stamp === epoch) update({ isReady: false, hasReadError: true });
      if (required) throw error;
    } finally { if (stamp === epoch) reading = false; }
  }
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    async hydrate() {
      if (reading || writing || state.isReady) return;
      await reload(false);
    },
    reloadAfterMaintenance: () => reload(true),
    async commit(action: CustomGroupAction, expected: CustomGroupPreferences): Promise<CustomGroupResult> {
      if (!state.isReady || reading || writing || state.preferences !== expected) return 'stale';
      const result = applyCustomGroupAction(state.preferences, action, reserved);
      if (!result.ok) return result.error;
      if (result.preferences === state.preferences) return 'unchanged';
      writing = true;
      update({ isSaving: true });
      try {
        await store.write(result.preferences);
        update({ preferences: result.preferences });
        return 'saved';
      } catch {
        return 'failed';
      } finally {
        writing = false;
        update({ isSaving: false });
      }
    },
  };
}
