export type PreferenceGroupName = 'theme' | 'surface' | 'accent' | 'font';

export type SettingsAppearanceRow = {
  group: PreferenceGroupName;
  title: string;
  value: string;
};
