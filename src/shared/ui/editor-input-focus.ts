import { createContext, type ComponentRef } from 'react';
import type { TextInput, View } from 'react-native';

export type EditorInputHandle = ComponentRef<typeof TextInput>;
export type EditorRevealHandle = ComponentRef<typeof View>;

/** Only the nearest editor's scroll content receives these native refs. */
export const EditorInputFocusContext = createContext<{
  focus: (input: EditorInputHandle) => void;
  /** Undefined preserves an existing reveal region; null restores input-only. */
  change: (input: EditorInputHandle, revealTarget?: EditorRevealHandle | null) => void;
  blur: (input: EditorInputHandle) => void;
} | null>(null);
