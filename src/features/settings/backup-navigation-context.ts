import { createContext } from 'react';

/** More Stack owns native opening completion; no timers or animation overrides. */
export const BackupNavigationContext = createContext<{
  reduceMotion: boolean;
  completedKeys: ReadonlySet<string>;
}>({ reduceMotion: true, completedKeys: new Set<string>() });
