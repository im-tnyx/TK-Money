import { isCurrencyCode, MAX_SUB_CURRENCIES, type CurrencyCode } from './currency-catalog';

export type CurrencyPosition = 'front' | 'end' | 'none';
export type DecimalDigits = 'currency' | 0 | 1 | 2 | 3;
export type NumberGrouping = 'auto' | 'indian' | 'international' | 'none';
export const NUMBER_FORMAT_OPTIONS = [
  { value: 'indian', label: 'Lakhs' },
  { value: 'international', label: 'Millions' },
  { value: 'none', label: 'None' },
] as const;
/** Auto is an internal default/reset sentinel, not a selectable format. */
export function resolveNumberGrouping(code: CurrencyCode, grouping: NumberGrouping): Exclude<NumberGrouping, 'auto'> {
  return grouping === 'auto' ? (code === 'INR' ? 'indian' : 'international') : grouping;
}
export type CurrencyDisplayPreferences = Readonly<{
  position: CurrencyPosition;
  decimalDigits: DecimalDigits;
  grouping: NumberGrouping;
}>;
export type CurrencyPreferences = Readonly<{
  version: 1;
  mainCode: CurrencyCode;
  subCodes: readonly CurrencyCode[];
  mainDisplay: CurrencyDisplayPreferences;
  subDisplay: Readonly<Partial<Record<CurrencyCode, CurrencyDisplayPreferences>>>;
}>;
export const DEFAULT_CURRENCY_DISPLAY: CurrencyDisplayPreferences = Object.freeze({
  position: 'front', decimalDigits: 'currency', grouping: 'auto',
});
export function defaultCurrencyPreferences(): CurrencyPreferences {
  return { version: 1, mainCode: 'INR', subCodes: [], mainDisplay: DEFAULT_CURRENCY_DISPLAY, subDisplay: {} };
}
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
export function isDisplayPreferences(value: unknown): value is CurrencyDisplayPreferences {
  return record(value) &&
    ['front', 'end', 'none'].some((item) => item === value.position) &&
    ['currency', 0, 1, 2, 3].some((item) => item === value.decimalDigits) &&
    ['auto', 'indian', 'international', 'none'].some((item) => item === value.grouping);
}
export function isCurrencyPreferences(value: unknown): value is CurrencyPreferences {
  if (!record(value) || value.version !== 1 || !isCurrencyCode(value.mainCode) ||
      !Array.isArray(value.subCodes) || value.subCodes.length > MAX_SUB_CURRENCIES ||
      !isDisplayPreferences(value.mainDisplay) || !record(value.subDisplay)) return false;
  const codes: unknown[] = value.subCodes;
  return codes.every((code) => isCurrencyCode(code) && code !== value.mainCode) &&
    new Set(codes).size === codes.length &&
    Object.entries(value.subDisplay).every(([code, display]) => codes.includes(code) && isDisplayPreferences(display));
}
/** Canonicalize accepted values; no legacy aliases or unknown fields survive. */
export function copyCurrencyPreferences(value: CurrencyPreferences): CurrencyPreferences {
  if (!isCurrencyPreferences(value)) throw new Error('Invalid currency preferences');
  const copyDisplay = ({ position, decimalDigits, grouping }: CurrencyDisplayPreferences) => ({ position, decimalDigits, grouping });
  const subDisplay: Partial<Record<CurrencyCode, CurrencyDisplayPreferences>> = {};
  for (const code of value.subCodes) {
    const display = value.subDisplay[code];
    if (display) subDisplay[code] = copyDisplay(display);
  }
  return { version: 1, mainCode: value.mainCode, subCodes: [...value.subCodes],
    mainDisplay: copyDisplay(value.mainDisplay), subDisplay };
}
export function parseCurrencyPreferences(raw: string | null): { preferences: CurrencyPreferences; recovered: boolean } {
  if (raw === null) return { preferences: defaultCurrencyPreferences(), recovered: false };
  try {
    const value: unknown = JSON.parse(raw);
    if (isCurrencyPreferences(value)) return { preferences: copyCurrencyPreferences(value), recovered: false };
  } catch { /* malformed local preference: defaults, no automatic write */ }
  return { preferences: defaultCurrencyPreferences(), recovered: true };
}
export function savedSubCode(value: unknown, preferences: CurrencyPreferences): CurrencyCode | null {
  return isCurrencyCode(value) && preferences.subCodes.includes(value) ? value : null;
}
export function subCurrencyDisplay(preferences: CurrencyPreferences, code: CurrencyCode): CurrencyDisplayPreferences {
  return preferences.subDisplay[code] ?? DEFAULT_CURRENCY_DISPLAY;
}
export type CurrencyAction =
  | { type: 'main'; code: CurrencyCode; confirmedCollision?: boolean }
  | { type: 'add'; code: CurrencyCode }
  | { type: 'remove'; code: CurrencyCode; confirmed: boolean }
  | { type: 'display'; target: 'main' | CurrencyCode; patch: Partial<CurrencyDisplayPreferences> };

export function applyCurrencyAction(current: CurrencyPreferences, action: CurrencyAction): CurrencyPreferences {
  if (action.type === 'display') {
    const target = action.target;
    if (target !== 'main' && !savedSubCode(target, current)) throw new Error('Unsaved sub currency');
    const display = { ...(target === 'main' ? current.mainDisplay : subCurrencyDisplay(current, target)), ...action.patch };
    if (!isDisplayPreferences(display)) throw new Error('Invalid display settings');
    return target === 'main' ? { ...current, mainDisplay: display }
      : { ...current, subDisplay: { ...current.subDisplay, [target]: display } };
  }
  const code = action.code;
  if (!isCurrencyCode(code)) throw new Error('Unsupported currency');
  if (action.type === 'main') {
    if (code === current.mainCode) return current;
    const collision = current.subCodes.includes(code);
    if (collision && !action.confirmedCollision) return current;
    const subDisplay = { ...current.subDisplay };
    if (collision) delete subDisplay[code];
    return { ...current, mainCode: code, mainDisplay: { ...current.mainDisplay, grouping: 'auto' },
      subCodes: current.subCodes.filter((item) => item !== code), subDisplay };
  }
  if (action.type === 'add') {
    if (code === current.mainCode || current.subCodes.includes(code) || current.subCodes.length >= MAX_SUB_CURRENCIES)
      throw new Error('Currency cannot be added');
    return { ...current, subCodes: [...current.subCodes, code],
      subDisplay: { ...current.subDisplay, [code]: DEFAULT_CURRENCY_DISPLAY } };
  }
  if (!action.confirmed || !current.subCodes.includes(code)) return current;
  const subDisplay = { ...current.subDisplay };
  delete subDisplay[code];
  return { ...current, subCodes: current.subCodes.filter((item) => item !== code), subDisplay };
}
