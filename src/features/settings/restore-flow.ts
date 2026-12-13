import type { RestoreAccountPreview } from '../../data/maintenance/restore-account-preview';

export type RestoreSource = 'local' | 'file' | 'sample';
export type RestoreFlow = Readonly<{
  stage: 'source' | 'details' | 'accounts' | 'result';
  source: RestoreSource | null;
  selectedIds: readonly string[];
  settings: boolean;
  complete: boolean;
}>;
export const initialRestoreFlow: RestoreFlow = Object.freeze({ stage: 'source', source: null, selectedIds: [], settings: false, complete: false });
export const sampleRestoreAccounts: readonly RestoreAccountPreview[] = Object.freeze([
  { id: 'sample-cash', name: 'Sample Cash', type: 'cash', currency: 'INR', status: 'active' },
  { id: 'sample-bank', name: 'Sample Bank', type: 'bank', currency: 'INR', status: 'active' },
  { id: 'sample-wallet', name: 'Sample Wallet', type: 'wallet', currency: 'INR', status: 'active' },
  { id: 'sample-card', name: 'Sample Credit Card', type: 'credit-card', currency: 'INR', status: 'active' },
]);
export type RestoreAction =
  | { type: 'reset' | 'back' | 'finish' | 'start' | 'toggle-settings' }
  | { type: 'source'; source: RestoreSource }
  | { type: 'details'; source: RestoreSource }
  | { type: 'accounts'; ids: readonly string[] }
  | { type: 'toggle'; id: string; ids: readonly string[] }
  | { type: 'toggle-all'; ids: readonly string[] };
export function reduceRestoreFlow(state: RestoreFlow, action: RestoreAction): RestoreFlow {
  switch (action.type) {
    case 'reset': return initialRestoreFlow;
    case 'source': return state.stage === 'source' ? { ...initialRestoreFlow, source: action.source } : state;
    case 'details': return state.stage === 'source' ? { ...initialRestoreFlow, source: action.source, stage: 'details' } : state;
    case 'accounts': return state.stage === 'details' ? { ...state, stage: 'accounts', selectedIds: [...new Set(action.ids)], settings: false } : state;
    case 'toggle': return state.stage === 'accounts' && action.ids.includes(action.id)
      ? { ...state, selectedIds: state.selectedIds.includes(action.id) ? state.selectedIds.filter(id => id !== action.id) : [...state.selectedIds, action.id] } : state;
    case 'toggle-all': return state.stage === 'accounts' ? { ...state, selectedIds: action.ids.every(id => state.selectedIds.includes(id)) ? [] : [...new Set(action.ids)] } : state;
    case 'toggle-settings': return state.stage === 'accounts' ? { ...state, settings: !state.settings } : state;
    case 'start': return state.stage === 'accounts' && state.selectedIds.length > 0 ? { ...state, stage: 'result', complete: false } : state;
    case 'finish': return state.stage === 'result' && !state.complete ? { ...state, complete: true } : state;
    case 'back':
      if (state.stage === 'result') return initialRestoreFlow;
      if (state.stage === 'accounts') return { ...state, stage: 'details', selectedIds: [], settings: false };
      return initialRestoreFlow;
  }
}
