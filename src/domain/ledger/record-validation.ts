/** Exact record shape at the decoded-data boundary. */
export function requireFields(value: unknown, fields: readonly string[]): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      Reflect.ownKeys(value).length !== fields.length ||
      !fields.every((field) => Object.hasOwn(value, field))) {
    throw new TypeError('Invalid ledger record fields');
  }
  return value as Record<string, unknown>;
}

/** Preserve caller-supplied opaque identities without coercion or generation. */
export function validateLedgerId(value: unknown): string {
  if (typeof value !== 'string' || !value || value.trim() !== value || /\p{Cc}/u.test(value)) {
    throw new TypeError('Invalid ledger identity');
  }
  return value;
}
