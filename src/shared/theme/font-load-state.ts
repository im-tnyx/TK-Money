import type { AppFont } from './app-font';

export type FontLoadState = {
  requested: AppFont;
  resolved: AppFont;
  status: 'ready' | 'loading' | 'error';
};

type ScheduleTimeout = (callback: () => void, delay: number) => () => void;
const defaultSchedule: ScheduleTimeout = (callback, delay) => {
  const timer = setTimeout(callback, delay);
  return () => clearTimeout(timer);
};

export const initialFontLoadState: FontLoadState = { requested: 'system', resolved: 'system', status: 'ready' };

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

/** Serializes the visible font decision without blocking preference writes or app startup. */
export function createFontLoadManager(
  load: (font: Exclude<AppFont, 'system'>) => Promise<void>,
  onChange: (state: FontLoadState) => void,
  timeoutMs = 5000,
  schedule: ScheduleTimeout = defaultSchedule,
) {
  let state = initialFontLoadState;
  let generation = 0;
  const loaded = new Set<AppFont>(['system']);

  function publish(next: FontLoadState) {
    state = next;
    onChange(next);
  }

  function select(font: AppFont, force = false) {
    if (!force && state.requested === font && state.status !== 'error') return;
    const current = ++generation;
    if (loaded.has(font)) {
      publish({ requested: font, resolved: font, status: 'ready' });
      return;
    }

    publish({ requested: font, resolved: 'system', status: 'loading' });
    let cancelTimeout: () => void = () => {};
    const timeout = new Promise<never>((_, reject) => {
      cancelTimeout = schedule(() => reject(new Error('Font loading timed out')), timeoutMs);
    });
    void Promise.race([Promise.resolve().then(() => load(font as Exclude<AppFont, 'system'>)), timeout])
      .then(() => {
        loaded.add(font);
        if (current === generation) publish({ requested: font, resolved: font, status: 'ready' });
      })
      .catch(() => {
        if (current === generation) publish({ requested: font, resolved: 'system', status: 'error' });
      })
      .finally(() => cancelTimeout());
  }

  return {
    select,
    retry: () => { if (state.status === 'error') select(state.requested, true); },
    isLoaded: (font: AppFont) => loaded.has(font),
    getState: () => state,
  };
}

export function shouldDismissNativeSplash(themeReady: boolean): boolean {
  return themeReady;
}

export function shouldEnterApp(themeReady: boolean, splashElapsed: boolean, fontStatus: FontLoadState['status']): boolean {
  return themeReady && splashElapsed && fontStatus !== 'loading';
}
