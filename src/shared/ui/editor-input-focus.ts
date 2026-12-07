import { createContext } from 'react';
import type { TextInput } from 'react-native';

/** Only the nearest editor's scroll content receives these native refs. */
export const EditorInputFocusContext = createContext<{
  focus: (input: TextInput) => void;
  blur: (input: TextInput) => void;
} | null>(null);
