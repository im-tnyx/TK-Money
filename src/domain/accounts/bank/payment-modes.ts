import { normalizeNewAccountName, requireAccountFields, validateAccountId } from '../account-validation';

/** Existing display-only mode catalog, shared with the Bank draft. No credentials. */
export const BANK_MODE_TYPES = [
  { kind: 'debitCard', label: 'Debit Card', limit: 3 },
  { kind: 'upi', label: 'UPI', limit: 3 },
  { kind: 'cheque', label: 'Cheque', limit: 1 },
  { kind: 'internetBanking', label: 'Internet Banking', limit: 1 },
] as const;

export type BankModeKind = typeof BANK_MODE_TYPES[number]['kind'];
export type BankPaymentMode = Readonly<{ id: string; name: string; kind: BankModeKind }>;

/** Pure new-create candidate: supplied opaque IDs, not a storage decoder or generator.
 * Preserve draft order and nickname semantics; duplicate IDs are never admitted. */
export function prepareBankPaymentModes(input: unknown): readonly BankPaymentMode[] {
  const capacity = BANK_MODE_TYPES.reduce((total, item) => total + item.limit, 0);
  if (!Array.isArray(input) || input.length > capacity) throw new TypeError('Invalid Bank payment modes');
  const ids = new Set<string>();
  const counts = new Map<BankModeKind, number>();
  const modes: BankPaymentMode[] = [];
  for (const value of input) {
    const raw = requireAccountFields(value, ['id', 'name', 'kind']);
    const choice = BANK_MODE_TYPES.find(item => item.kind === raw.kind);
    if (!choice) throw new TypeError('Unsupported Bank payment mode');
    const id = validateAccountId(raw.id);
    if (ids.has(id)) throw new Error('Duplicate Bank payment mode identity');
    const count = (counts.get(choice.kind) ?? 0) + 1;
    if (count > choice.limit) throw new RangeError('Bank payment mode limit exceeded');
    const name = normalizeNewAccountName(raw.name);
    ids.add(id);
    counts.set(choice.kind, count);
    modes.push(Object.freeze({ id, name, kind: choice.kind }));
  }
  return Object.freeze(modes);
}
