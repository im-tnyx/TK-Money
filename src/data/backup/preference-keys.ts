export const BACKUP_PREFERENCE_KEYS = ['currency-preferences-v1', 'theme-mode-v1', 'surface-style-v1',
  'accent-color-v1', 'app-font-v1', 'haptic-feedback-v1', 'account-group-custom-labels-v1'] as const;
export type PreferenceSnapshot = readonly (readonly [string, string | null])[];
