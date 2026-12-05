import type { PreferenceGroupName } from './appearance-options';

export function createSettingsNavigationGate() {
  let pending = false;

  return {
    open(navigate: () => void, tap: () => void) {
      if (pending) return false;
      pending = true;
      try {
        tap();
        navigate();
        return true;
      } catch (error) {
        pending = false;
        throw error;
      }
    },
    reset() { pending = false; },
  };
}

export function settingsBackAction(group: PreferenceGroupName | null, isSaving: boolean) {
  if (group === null) return 'navigate' as const;
  return isSaving ? 'wait' as const : 'dismiss' as const;
}

export function settingsStackAnimation(reduceMotion: boolean) {
  return reduceMotion ? 'none' as const : 'default' as const;
}
