/** Gregorian civil date, independent of device timezone and clock. */
export function validateEffectiveDate(value: unknown): string {
  if (typeof value !== 'string' || value.length !== 10 || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) {
    throw new TypeError('Invalid effective date');
  }
  const [year, month, day] = value.split('-').map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > days[month - 1]) {
    throw new RangeError('Invalid Gregorian date');
  }
  return value;
}

/** Canonical UTC timestamp with milliseconds; no implicit offset conversion. */
export function validateRecordedAt(value: unknown): string {
  if (typeof value !== 'string' || value.length !== 24 ||
      !/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$/.test(value)) {
    throw new TypeError('Invalid UTC timestamp');
  }
  validateEffectiveDate(value.slice(0, 10));
  if (Number(value.slice(11, 13)) > 23 || Number(value.slice(14, 16)) > 59 ||
      Number(value.slice(17, 19)) > 59) throw new RangeError('Invalid UTC time');
  return value;
}
