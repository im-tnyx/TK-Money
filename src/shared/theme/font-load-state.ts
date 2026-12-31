import { appFonts, type AppFont } from './app-font';

export type FontLoadState = {
  requestedFont: AppFont;
  persistedFont: AppFont;
  resolvedFont: AppFont;
  fontLoadStatus: 'ready' | 'loading' | 'error';
  loadedFonts: readonly AppFont[];
  failure: 'load' | 'save' | null;
};

type ScheduleTimeout = (callback: () => void, delay: number) => () => void;
const defaultSchedule: ScheduleTimeout = (callback, delay) => {
  const timer = setTimeout(callback, delay);
  return () => clearTimeout(timer);
};

export const initialFontLoadState: FontLoadState = {
  requestedFont: 'system', persistedFont: 'system', resolvedFont: 'system',
  fontLoadStatus: 'ready', loadedFonts: ['system'], failure: null,
};

/** A stalled preference read must not leave the native splash visible indefinitely. */
export function withStartupTimeout<T>(task: Promise<T>, timeoutMs = 5000, schedule: ScheduleTimeout = defaultSchedule): Promise<T | null> {
  return new Promise((resolve) => {
    const cancel = schedule(() => resolve(null), timeoutMs);
    void task.then(
      (value) => { cancel(); resolve(value); },
      () => { cancel(); resolve(null); },
    );
  });
}

/** One session cache, one native load per in-flight family and one atomic visible commit. */
export function createFontLoadManager(
  load: (font: Exclude<AppFont, 'system'>) => Promise<void>,
  persist: (font: AppFont) => Promise<void>,
  onChange: (state: FontLoadState) => void,
  timeoutMs = 5000,
  schedule: ScheduleTimeout = defaultSchedule,
) {
  let state = initialFontLoadState;
  let generation = 0;
  let hydrated = false;
  let startupPending = false;
  let committing = false;
  const loaded = new Set<AppFont>(['system']);
  const inFlight = new Map<AppFont, Promise<void>>();

  function publish(next: FontLoadState) {
    state = next;
    onChange(next);
  }

  function ensureLoaded(font: AppFont): Promise<void> {
    if (font === 'system' || loaded.has(font)) return Promise.resolve();
    const pending = inFlight.get(font);
    if (pending) return pending;
    const task = Promise.resolve().then(() => load(font)).then(() => {
      loaded.add(font);
      publish({ ...state, loadedFonts: [...loaded] });
    }).finally(() => { inFlight.delete(font); });
    inFlight.set(font, task);
    return task;
  }

  async function waitForLoad(font: AppFont) {
    let cancelTimeout: () => void = () => {};
    const timeout = new Promise<never>((_, reject) => {
      cancelTimeout = schedule(() => reject(new Error('Font loading timed out')), timeoutMs);
    });
    try {
      await Promise.race([ensureLoaded(font), timeout]);
    } finally {
      cancelTimeout();
    }
  }

  async function request(font: AppFont) {
    if (!hydrated || committing) return;
    if (state.requestedFont === font && state.fontLoadStatus !== 'error'
        && (state.fontLoadStatus === 'loading' || state.resolvedFont === font)) return;
    const current = ++generation;
    const failure = state.requestedFont === font ? state.failure : null;
    if (loaded.has(font) && state.persistedFont === font) {
      publish({ ...state, requestedFont: font, resolvedFont: font, fontLoadStatus: 'ready', failure: null });
      return;
    }
    publish({ ...state, requestedFont: font, fontLoadStatus: 'loading', failure });
    if (!loaded.has(font)) {
      try {
        await waitForLoad(font);
      } catch {
        if (current === generation) publish({ ...state, fontLoadStatus: 'error', failure: 'load' });
        return;
      }
    }
    if (current !== generation) return;

    // Do not publish an applied family until its preference has been saved.
    // Once a write starts, retain first-write semantics; newer loads may only supersede before that boundary.
    if (state.persistedFont !== font) {
      committing = true;
      try {
        await persist(font);
      } catch {
        publish({ ...state, fontLoadStatus: 'error', failure: 'save' });
        return;
      } finally {
        committing = false;
      }
    }
    publish({
      ...state, persistedFont: font, resolvedFont: font, fontLoadStatus: 'ready', failure: null,
    });
  }

  async function hydrate(font: AppFont) {
    if (hydrated) return;
    hydrated = true;
    startupPending = true;
    state = { ...state, persistedFont: font };
    try {
      await request(font);
    } finally {
      startupPending = false;
    }
  }

  async function reloadAfterMaintenance(font: AppFont) {
    if (committing) throw new Error('Font write still pending');
    const stamp = ++generation;
    hydrated = true;
    startupPending = false;
    publish({ ...state, requestedFont: font, persistedFont: font, fontLoadStatus: 'loading', failure: null });
    try {
      await waitForLoad(font);
      if (stamp !== generation) throw new Error('Font synchronization superseded');
      publish({ ...state, resolvedFont: font, fontLoadStatus: 'ready', failure: null });
    } catch (error) {
      if (stamp === generation) publish({ ...state, fontLoadStatus: 'error', failure: 'load' });
      throw error;
    }
  }

  async function select(font: AppFont) {
    // A real user action can supersede an unfinished startup request on a direct route.
    startupPending = false;
    await request(font);
  }

  function preload() {
    if (!hydrated || startupPending) return;
    // Preload never selects, persists or reports an error to the visible state.
    for (const font of appFonts) void ensureLoaded(font).catch(() => {});
  }

  return {
    hydrate,
    reloadAfterMaintenance,
    select,
    preload,
    retry: async () => { if (state.fontLoadStatus === 'error') await select(state.requestedFont); },
    isLoaded: (font: AppFont) => loaded.has(font),
    getState: () => state,
  };
}

export function shouldDismissNativeSplash(themeReady: boolean): boolean {
  return themeReady;
}

export function shouldEnterApp(themeReady: boolean, splashElapsed: boolean, fontStatus: FontLoadState['fontLoadStatus']): boolean {
  return themeReady && splashElapsed && fontStatus !== 'loading';
}
