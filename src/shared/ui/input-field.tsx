import { useCallback, useContext, useLayoutEffect, useRef } from 'react';
import { StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { useAppTheme } from '../theme/theme-provider';
import { inputTokens, typographyTokens } from '../theme/tokens';
import { EditorInputFocusContext, type EditorInputHandle } from './editor-input-focus';

export type InputFieldVariant = 'plain' | 'outline';
export type InputFieldTextRole = 'body' | 'amount' | 'display-name' | 'display-amount';

/** Optional input lifecycle supplied by a route-owned alternate keyboard.
 * Ordinary text and numeric fields retain their native keyboard. */
export type InputFieldKeyboardControl = {
  beforeFocus: (input: EditorInputHandle) => void;
  onFocus: (input: EditorInputHandle) => void;
  onBlur: (input: EditorInputHandle) => void;
  onSubmit: () => void;
};
export type InputFieldProps = Pick<TextInputProps, 'keyboardType' | 'maxLength' | 'autoCapitalize' | 'autoCorrect' | 'multiline' | 'secureTextEntry'> & {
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
  keyboardControl?: InputFieldKeyboardControl;
  onFocus?: () => void;
  onBlur?: () => void;
};

/** Controlled native input; feature controllers own drafts, validation and admission. */
export function InputField({
  accessibilityLabel, accessibilityHint, value, onChangeText, disabled = false, placeholder,
  variant = 'plain', padding = 'none', textRole = 'body', grow = false,
  keyboardType, maxLength, autoCapitalize, autoCorrect, multiline, secureTextEntry, keyboardControl, onFocus, onBlur,
}: InputFieldProps) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  const numeric = textRole === 'amount' || textRole === 'display-amount';
  const editor = useContext(EditorInputFocusContext);
  const nativeInput = useRef<EditorInputHandle | null>(null);
  const controlRef = useRef<InputFieldKeyboardControl | undefined>(keyboardControl);
  useLayoutEffect(() => { controlRef.current = keyboardControl; });
  const attachInput = useCallback((input: EditorInputHandle | null) => {
    const previous = nativeInput.current;
    if (previous && previous !== input) editor?.blur(previous);
    if (previous && previous !== input) controlRef.current?.onBlur(previous);
    nativeInput.current = input;
  }, [editor]);

  return <TextInput
    ref={editor || keyboardControl ? attachInput : undefined}
    onPressIn={keyboardControl ? () => { if (!disabled && nativeInput.current) keyboardControl.beforeFocus(nativeInput.current); } : undefined}
    onFocus={editor || keyboardControl || onFocus ? () => {
      if (disabled) return;
      if (nativeInput.current) {
        if (editor) editor.focus(nativeInput.current);
        keyboardControl?.onFocus(nativeInput.current);
      }
      onFocus?.();
    } : undefined}
    onBlur={editor || keyboardControl || onBlur ? () => {
      if (nativeInput.current) {
        if (editor) editor.blur(nativeInput.current);
        keyboardControl?.onBlur(nativeInput.current);
      }
      onBlur?.();
    } : undefined}
    showSoftInputOnFocus={keyboardControl ? false : undefined}
    submitBehavior={keyboardControl ? 'submit' : undefined}
    onSubmitEditing={keyboardControl ? keyboardControl.onSubmit : undefined}
    selectTextOnFocus={keyboardControl ? true : undefined}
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
    secureTextEntry={secureTextEntry} autoCapitalize={autoCapitalize} autoCorrect={autoCorrect} multiline={multiline}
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
