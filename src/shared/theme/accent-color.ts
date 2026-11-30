export const accentOptions = ['green', 'blue', 'violet', 'teal', 'red'] as const;
export type AccentColor = (typeof accentOptions)[number];

export const defaultAccentColor: AccentColor = 'green';

export function parseAccentColor(value: string | null): AccentColor {
  return accentOptions.find((option) => option === value) ?? defaultAccentColor;
}
