export type BackupPasswordField = 'password' | 'confirmation';

type VisibilityState = Readonly<{ active: BackupPasswordField | null; revealed: boolean }>;
type VisibilityAction =
  | Readonly<{ type: 'focus' | 'blur' | 'toggle'; field: BackupPasswordField }>
  | Readonly<{ type: 'reset' }>;

export const initialPasswordVisibility: VisibilityState = Object.freeze({ active: null, revealed: false });

/** At most one focused field can reveal its value, and focus never reveals automatically. */
export function reducePasswordVisibility(state: VisibilityState, action: VisibilityAction): VisibilityState {
  switch (action.type) {
    case 'focus':
      return state.active === action.field ? state : { active: action.field, revealed: false };
    case 'blur':
      // A late blur from the previous field must not clear the new field's focus.
      return state.active === action.field ? initialPasswordVisibility : state;
    case 'toggle':
      return state.active === action.field ? { active: action.field, revealed: !state.revealed } : state;
    case 'reset':
      return initialPasswordVisibility;
  }
}
