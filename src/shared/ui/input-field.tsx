import { useCallback, useContext, useRef } from 'react';
import { StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { useAppTheme } from '../theme/theme-provider';
import { inputTokens, typographyTokens } from '../theme/tokens';
import { EditorInputFocusContext, type EditorInputHandle } from './editor-input-focus';

export type InputFieldVariant = 'plain' | 'outline';
export type InputFieldTextRole = 'body' | 'amount' | 'display-name' | 'display-amount';

export type InputFieldProps = Pick<TextInputProps, 'keyboardType' | 'maxLength' | 'autoCapitalize' | 'autoCorrect' | 'multiline'> & {
  accessibilityLabel: string;
  accessibilityHint?: string;
  value: string;
  onChangeText: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  variant?: InputFieldVariant;
  padding?: keyof typeof inputTokens.padding;
  textRole?: InputFieldTextRole;
  grow?: boolean;
};

/** Controlled native input; feature controllers own drafts, validation and admission. */
export function InputField({
  accessibilityLabel, accessibilityHint, value, onChangeText, disabled = false, placeholder,
  variant = 'plain', padding = 'none', textRole = 'body', grow = false,
  keyboardType, maxLength, autoCapitalize, autoCorrect, multiline,
}: InputFieldProps) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  const numeric = textRole === 'amount' || textRole === 'display-amount';
  const editor = useContext(EditorInputFocusContext);
  const nativeInput = useRef<EditorInputHandle | null>(null);
  const attachInput = useCallback((input: EditorInputHandle | null) => {
    const previous = nativeInput.current;
    if (previous && previous !== input) editor?.blur(previous);
    nativeInput.current = input;
  }, [editor]);

  return <TextInput
    ref={editor ? attachInput : undefined}
    onFocus={editor ? () => { if (!disabled && nativeInput.current) editor.focus(nativeInput.current); } : undefined}
    onBlur={editor ? () => { if (nativeInput.current) editor.blur(nativeInput.current); } : undefined}
    accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint}
    accessibilityState={{ disabled }} editable={!disabled}
    value={value} onChangeText={(text) => {
      if (disabled) return;
      onChangeText(text);
      const input = nativeInput.current;
      if (input?.isFocused()) editor?.change(input);
    }}
    placeholder={placeholder} placeholderTextColor={colors.textSecondary}
    keyboardType={keyboardType} maxLength={maxLength}
    autoCapitalize={autoCapitalize} autoCorrect={autoCorrect} multiline={multiline}
    style={[
      styles[variant], inputTokens.padding[padding], grow && styles.grow,
      numeric ? typographyTokens.financialAmount : typographyTokens.body,
      numeric ? financialFontStyle('400') : fontStyle('400'), { color: colors.textPrimary },
      variant !== 'plain' && { borderColor: colors.surfaceBorder },
      textRole === 'display-name' && [styles.display, inputTokens.displayName, fontStyle('600')],
      textRole === 'display-amount' && [styles.display, inputTokens.displayAmount, financialFontStyle('400')],
    ]}
  />;
}

const styles = StyleSheet.create({
  plain: inputTokens.plain,
  outline: inputTokens.outline,
  grow: { flex: 1, minWidth: 0 },
  display: { includeFontPadding: false, textAlignVertical: 'center' },
});
