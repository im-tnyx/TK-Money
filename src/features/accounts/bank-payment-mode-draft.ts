import { ACCOUNT_NAME_MAX_LENGTH, isAccountNameDraft, normalizeNewAccountName } from '../../domain/accounts/account-validation';

/** Names and types are transient display metadata, not bank credentials or linked financial accounts. */
export const BANK_MODE_TYPES = [
  { kind: 'debitCard', label: 'Debit Card', limit: 3 },
  { kind: 'upi', label: 'UPI', limit: 3 },
  { kind: 'cheque', label: 'Cheque', limit: 1 },
  { kind: 'internetBanking', label: 'Internet Banking', limit: 1 },
] as const;

export type BankModeKind = typeof BANK_MODE_TYPES[number]['kind'];
export const BANK_MODE_NAME_MAX_LENGTH = ACCOUNT_NAME_MAX_LENGTH;
export type BankMode = Readonly<{ id: number; name: string; kind: BankModeKind }>;
export type BankModeEditorDraft = Readonly<{ key: number; id: number | null; name: string; kind: BankModeKind }>;
export type BankModeState = Readonly<{
  items: readonly BankMode[];
  nextId: number;
  nextEditorKey: number;
  editor: BankModeEditorDraft | null;
}>;

export type BankModeAction =
  | { type: 'open'; id?: number }
  | { type: 'name'; key: number; value: string }
  | { type: 'kind'; key: number; value: BankModeKind }
  | { type: 'apply'; key: number }
  | { type: 'cancel'; key: number }
  | { type: 'remove'; id: number };

export function createBankModeState(): BankModeState {
  return { items: [], nextId: 1, nextEditorKey: 1, editor: null };
}

export function bankModeAvailable(state: BankModeState, kind: BankModeKind, editingId: number | null = null): boolean {
  const type = BANK_MODE_TYPES.find((choice) => choice.kind === kind);
  return type !== undefined && state.items.filter((item) => item.kind === kind && item.id !== editingId).length < type.limit;
}

function validName(name: string): boolean {
  try { normalizeNewAccountName(name); return true; } catch { return false; }
}

export function bankModeAvailability(state: BankModeState) {
  const editor = state.editor;
  return {
    canAdd: BANK_MODE_TYPES.some(({ kind }) => bankModeAvailable(state, kind)),
    availableTypes: BANK_MODE_TYPES.filter(({ kind }) => bankModeAvailable(state, kind, editor?.id ?? null)).map(({ kind }) => kind),
    canApply: editor !== null && validName(editor.name) && bankModeAvailable(state, editor.kind, editor.id),
  };
}

export function updateBankModes(state: BankModeState, action: BankModeAction): BankModeState {
  const editor = state.editor;
  if (action.type === 'open') {
    if (editor) return state;
    const item = action.id === undefined ? null : state.items.find(({ id }) => id === action.id);
    if (action.id !== undefined && !item) return state;
    const kind = item?.kind ?? BANK_MODE_TYPES.find((choice) => bankModeAvailable(state, choice.kind))?.kind;
    if (!kind) return state;
    return { ...state, nextEditorKey: state.nextEditorKey + 1,
      editor: { key: state.nextEditorKey, id: item?.id ?? null, name: item?.name ?? '', kind } };
  }
  if (action.type === 'remove') {
    if (editor || !state.items.some(({ id }) => id === action.id)) return state;
    return { ...state, items: state.items.filter(({ id }) => id !== action.id) };
  }
  if (!editor || editor.key !== action.key) return state;
  switch (action.type) {
    case 'cancel':
      return { ...state, editor: null };
    case 'name':
      return isAccountNameDraft(action.value) && action.value !== editor.name
        ? { ...state, editor: { ...editor, name: action.value } } : state;
    case 'kind':
      return action.value !== editor.kind && bankModeAvailable(state, action.value, editor.id)
        ? { ...state, editor: { ...editor, kind: action.value } } : state;
    case 'apply': {
      if (!validName(editor.name) || !bankModeAvailable(state, editor.kind, editor.id)) return state;
      const name = normalizeNewAccountName(editor.name);
      if (editor.id === null) {
        return { ...state, editor: null, nextId: state.nextId + 1,
          items: [...state.items, { id: state.nextId, name, kind: editor.kind }] };
      }
      if (!state.items.some(({ id }) => id === editor.id)) return state;
      return { ...state, editor: null, items: state.items.map((item) =>
        item.id === editor.id ? { id: item.id, name, kind: editor.kind } : item) };
    }
  }
}
