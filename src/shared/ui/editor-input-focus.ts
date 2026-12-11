import { createContext, type ComponentRef } from 'react';
import type { TextInput } from 'react-native';

export type EditorInputHandle = ComponentRef<typeof TextInput>;

/** Only the nearest editor's scroll content receives these native refs. */
export const EditorInputFocusContext = createContext<{
  focus: (input: EditorInputHandle) => void;
  change: (input: EditorInputHandle) => void;
  blur: (input: EditorInputHandle) => void;
} | null>(null);
