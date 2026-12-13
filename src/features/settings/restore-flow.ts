export type RestoreSource = 'local' | 'file' | 'sample';
export type RestoreEncryption = 'on' | 'off';
export type RestoreFlow = Readonly<{
  stage: 'source' | 'details' | 'result';
  source: RestoreSource | null;
  encryption: RestoreEncryption | null;
  complete: boolean;
}>;
export const initialRestoreFlow: RestoreFlow = Object.freeze({ stage: 'source', source: null, encryption: null, complete: false });
export const SAMPLE_RESTORE_PASSWORD = 'preview-only';
export type RestoreAction =
  | { type: 'reset' | 'finish' | 'verified' }
  | { type: 'source'; source: 'local' }
  | { type: 'details'; source: 'local' | 'file' }
  | { type: 'sample-details'; encryption: RestoreEncryption }
  | { type: 'start-sample'; password: string };

/** The currently supported real container is always encrypted. Only explicit
 * synthetic fixtures may demonstrate an unencrypted backup. */
export function requiresRestorePassword(state: RestoreFlow): boolean {
  return state.stage === 'details' && state.encryption === 'on';
}
export function canStartSampleRestore(state: RestoreFlow, password: string): boolean {
  return state.stage === 'details' && state.source === 'sample'
    && (state.encryption === 'off' || (state.encryption === 'on' && password === SAMPLE_RESTORE_PASSWORD));
}
export function reduceRestoreFlow(state: RestoreFlow, action: RestoreAction): RestoreFlow {
  switch (action.type) {
    case 'reset': return initialRestoreFlow;
    case 'source': return state.stage === 'source' ? { ...initialRestoreFlow, source: action.source } : state;
    case 'details': return state.stage === 'source' ? { ...initialRestoreFlow, source: action.source, encryption: 'on', stage: 'details' } : state;
    case 'sample-details': return state.stage === 'source' ? { ...initialRestoreFlow, source: 'sample', encryption: action.encryption, stage: 'details' } : state;
    case 'start-sample': return canStartSampleRestore(state, action.password) ? { ...state, stage: 'result', complete: false } : state;
    // Only dispatched by the controller after native authentication and reconstruction succeed.
    case 'verified': return state.stage === 'details' && state.encryption === 'on' && (state.source === 'local' || state.source === 'file') ? { ...state, stage: 'result', complete: false } : state;
    case 'finish': return state.stage === 'result' && !state.complete ? { ...state, complete: true } : state;
  }
}
