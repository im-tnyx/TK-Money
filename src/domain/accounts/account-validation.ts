/** Validate an opaque supplied ID without changing its identity or generating one. */
export function validateAccountId(value: unknown): string {
  if (typeof value !== 'string' || !value || value.trim() !== value || /\p{Cc}/u.test(value)) {
    throw new TypeError('Invalid account ID');
  }
  return value;
}

/** Historical record/command decoding: do not apply new-write length policy here. */
export function normalizeAccountName(value: unknown): string {
  if (typeof value !== 'string' || /\p{Cc}/u.test(value) || !value.trim()) {
    throw new TypeError('Invalid account name');
  }
  return value.trim();
}

/** Shared new display-name limit, measured in UTF-16 units like native maxLength.
 * Includes spaces before trimming. Existing records/recovery remain readable. */
export const ACCOUNT_NAME_MAX_LENGTH = 30;

/** Empty draft text is allowed; Apply/Save requires a valid nonblank name. */
export function isAccountNameDraft(value: unknown): value is string {
  return typeof value === 'string' && value.length <= ACCOUNT_NAME_MAX_LENGTH && !/\p{Cc}/u.test(value);
}

export function normalizeNewAccountName(value: unknown): string {
  if (!isAccountNameDraft(value)) throw new TypeError('Invalid account name: maximum ' + ACCOUNT_NAME_MAX_LENGTH + ' characters');
  return normalizeAccountName(value);
}

/** Accept only the declared common-model fields; never admit a mutable balance. */
export function requireAccountFields(value: unknown, fields: readonly string[]): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      Reflect.ownKeys(value).length !== fields.length || !fields.every((key) => Object.hasOwn(value, key))) {
    throw new TypeError('Invalid account record fields');
  }
  return value as Record<string, unknown>;
}
