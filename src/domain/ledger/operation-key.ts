import { validateLedgerId } from './record-validation';

/** Identity shape only; namespace, durable uniqueness and replay belong to later contracts. */
export function validateOperationKey(value: unknown): string {
  return validateLedgerId(value);
}
