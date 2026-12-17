import type { RestoreCandidate } from '../../data/maintenance/management-session';

export type RestoreSource = 'local' | 'file';
export type RestoreEncryption = 'on' | 'off';
export type RestoreFlow = Readonly<{
  stage: 'source' | 'details' | 'result';
  source: RestoreSource | null;
  candidate: RestoreCandidate | null;
  encryption: RestoreEncryption | null;
  complete: boolean;
}>;
export const initialRestoreFlow: RestoreFlow = Object.freeze({ stage: 'source', source: null, candidate: null, encryption: null, complete: false });
export type RestoreAction =
  | { type: 'reset' | 'finish' | 'verified' }
  | { type: 'source'; source: 'local' }
  | { type: 'details'; source: RestoreSource; candidate: RestoreCandidate };

/** The supported real container is encrypted; the off branch is reserved for
 * a future validated format and covered by a render-state fixture. */
export function requiresRestorePassword(state: RestoreFlow): boolean {
  return state.stage === 'details' && state.encryption === 'on';
}
export function reduceRestoreFlow(state: RestoreFlow, action: RestoreAction): RestoreFlow {
  switch (action.type) {
    case 'reset': return initialRestoreFlow;
    case 'source': return state.stage === 'source' ? { ...initialRestoreFlow, source: action.source } : state;
    case 'details': return state.stage === 'source' && action.candidate.encryption === 'on'
      ? { ...initialRestoreFlow, source: action.source, candidate: action.candidate, encryption: action.candidate.encryption, stage: 'details' } : state;
    // Only dispatched after authentication and isolated reconstruction of the selected bytes.
    case 'verified': return state.stage === 'details' && state.candidate && state.encryption === 'on'
      ? { ...state, stage: 'result', complete: false } : state;
    case 'finish': return state.stage === 'result' && !state.complete ? { ...state, complete: true } : state;
  }
}

/** Display-only identity from a future authorized cloud adapter. A system-picked
 * file has no authenticated cloud account context, even if the OS provider is cloud-backed.
 * This type does not admit cloud sources to the restore execution state machine. */
export type RestoreCloudIdentity = Readonly<{
  provider: 'google-drive' | 'icloud';
  accountLabel: string | null;
}>;
export type RestoreLocationRow = Readonly<{ label: 'Location' | 'Account'; value: string }>;
export function restoreLocationRows(source: RestoreSource | RestoreCloudIdentity | null): readonly RestoreLocationRow[] {
  if (source === null) return [];
  if (source === 'local') return [{ label: 'Location', value: 'Local Storage' }];
  if (source === 'file') return [{ label: 'Location', value: 'Selected file' }];
  return [
    { label: 'Location', value: source.provider === 'google-drive' ? 'Google Drive' : 'iCloud' },
    { label: 'Account', value: source.accountLabel?.trim() || 'Unavailable' },
  ];
}
