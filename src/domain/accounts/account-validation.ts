/** Validate an opaque supplied ID without changing its identity or generating one. */
export function validateAccountId(value: unknown): string {
  if (typeof value !== 'string' || !value || value.trim() !== value || /\p{Cc}/u.test(value)) {
    throw new TypeError('Invalid account ID');
  }
  return value;
}

/** Minimal name admission; uniqueness, business length and count limits are deferred. */
export function normalizeAccountName(value: unknown): string {
  if (typeof value !== 'string' || /\p{Cc}/u.test(value) || !value.trim()) {
    throw new TypeError('Invalid account name');
  }
  return value.trim();
}

/** Accept only the declared common-model fields; never admit a mutable balance. */
export function requireAccountFields(value: unknown, fields: readonly string[]): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      Reflect.ownKeys(value).length !== fields.length || !fields.every((key) => Object.hasOwn(value, key))) {
    throw new TypeError('Invalid account record fields');
  }
  return value as Record<string, unknown>;
}
