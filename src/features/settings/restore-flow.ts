export type RestoreSource = 'local' | 'file' | 'sample';
export type RestoreFlow = Readonly<{
  stage: 'source' | 'details' | 'result';
  source: RestoreSource | null;
  complete: boolean;
}>;
export const initialRestoreFlow: RestoreFlow = Object.freeze({ stage: 'source', source: null, complete: false });
export type RestoreAction =
  | { type: 'reset' | 'finish' | 'start-sample' | 'verified' }
  | { type: 'source' | 'details'; source: RestoreSource };

export function reduceRestoreFlow(state: RestoreFlow, action: RestoreAction): RestoreFlow {
  switch (action.type) {
    case 'reset': return initialRestoreFlow;
    case 'source': return state.stage === 'source' && action.source === 'local' ? { ...initialRestoreFlow, source: action.source } : state;
    case 'details': return state.stage === 'source' ? { ...initialRestoreFlow, source: action.source, stage: 'details' } : state;
    case 'start-sample': return state.stage === 'details' && state.source === 'sample' ? { ...state, stage: 'result', complete: false } : state;
    // Only dispatched by the controller after native authentication and reconstruction succeed.
    case 'verified': return state.stage === 'details' && (state.source === 'local' || state.source === 'file') ? { ...state, stage: 'result', complete: false } : state;
    case 'finish': return state.stage === 'result' && !state.complete ? { ...state, complete: true } : state;
  }
}
