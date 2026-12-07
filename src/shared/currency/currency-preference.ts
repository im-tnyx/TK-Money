import { CURRENCY_CATALOG, isCurrencyCode, MAX_SUB_CURRENCIES, type CurrencyCode } from './currency-catalog';

/** Version 1 previously allowed three saved Subs. Read and preserve them until explicit removal; new additions use the current cap. */
const LEGACY_MAX_SUB_CURRENCIES = 3;

export const CURRENCY_POSITION_OPTIONS = [
  { value: 'front', label: 'Front' },
  { value: 'end', label: 'End' },
  { value: 'none', label: 'None' },
] as const;
export const DECIMAL_POINT_OPTIONS = [
  { value: 0, label: 'None' },
  { value: 1, label: '0.0' },
  { value: 2, label: '0.00' },
  { value: 3, label: '0.000' },
] as const;
export const NUMBER_FORMAT_OPTIONS = [
  { value: 'indian', label: 'Lakhs' },
  { value: 'international', label: 'Millions' },
  { value: 'none', label: 'None' },
] as const;
export type CurrencyPosition = typeof CURRENCY_POSITION_OPTIONS[number]['value'];
export type DecimalDigits = 'currency' | typeof DECIMAL_POINT_OPTIONS[number]['value'];
export type NumberGrouping = 'auto' | typeof NUMBER_FORMAT_OPTIONS[number]['value'];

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
    CURRENCY_POSITION_OPTIONS.some((item) => item.value === value.position) &&
    (value.decimalDigits === 'currency' || DECIMAL_POINT_OPTIONS.some((item) => item.value === value.decimalDigits)) &&
    (value.grouping === 'auto' || NUMBER_FORMAT_OPTIONS.some((item) => item.value === value.grouping));
}
export function isCurrencyPreferences(value: unknown): value is CurrencyPreferences {
  if (!record(value) || value.version !== 1 || !isCurrencyCode(value.mainCode) ||
      !Array.isArray(value.subCodes) || value.subCodes.length > LEGACY_MAX_SUB_CURRENCIES ||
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
/** Active editing units: Main plus at most the current limit, in saved order. Legacy extra Subs remain removable in Settings. */
export function getAccountCurrencyCodes(preferences: CurrencyPreferences): readonly CurrencyCode[] {
  return [preferences.mainCode, ...preferences.subCodes.slice(0, MAX_SUB_CURRENCIES)];
}

/** One eligibility rule for the picker, Add state and preference mutation. */
export function getAvailableSubCurrencies(preferences: CurrencyPreferences) {
  if (preferences.subCodes.length >= MAX_SUB_CURRENCIES) return [];
  const selected = new Set<CurrencyCode>([preferences.mainCode, ...preferences.subCodes]);
  return CURRENCY_CATALOG.filter(({ code }) => !selected.has(code));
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
    if (!getAvailableSubCurrencies(current).some((item) => item.code === code))
      throw new Error('Currency cannot be added');
    return { ...current, subCodes: [...current.subCodes, code],
      subDisplay: { ...current.subDisplay, [code]: DEFAULT_CURRENCY_DISPLAY } };
  }
  if (!action.confirmed || !current.subCodes.includes(code)) return current;
  const subDisplay = { ...current.subDisplay };
  delete subDisplay[code];
  return { ...current, subCodes: current.subCodes.filter((item) => item !== code), subDisplay };
}
