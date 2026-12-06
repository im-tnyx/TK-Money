import { StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { useAppTheme } from '../theme/theme-provider';
import { inputTokens, typographyTokens } from '../theme/tokens';

export type InputFieldVariant = 'plain' | 'outline' | 'soft-outline';
export type InputFieldTextRole = 'body' | 'amount' | 'display-name' | 'display-amount';

export type InputFieldProps = Pick<TextInputProps, 'keyboardType' | 'maxLength' | 'autoCapitalize' | 'autoCorrect' | 'multiline'> & {
  accessibilityLabel: string;
  accessibilityHint?: string;
  value: string;
  onChangeText: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  variant?: InputFieldVariant;
  textRole?: InputFieldTextRole;
  grow?: boolean;
};

/** Controlled native input; feature controllers own drafts, validation and admission. */
export function InputField({
  accessibilityLabel, accessibilityHint, value, onChangeText, disabled = false, placeholder,
  variant = 'plain', textRole = 'body', grow = false,
  keyboardType, maxLength, autoCapitalize, autoCorrect, multiline,
}: InputFieldProps) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  const numeric = textRole === 'amount' || textRole === 'display-amount';

  return <TextInput
    accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint}
    accessibilityState={{ disabled }} editable={!disabled}
    value={value} onChangeText={(text) => { if (!disabled) onChangeText(text); }}
    placeholder={placeholder} placeholderTextColor={colors.textSecondary}
    keyboardType={keyboardType} maxLength={maxLength}
    autoCapitalize={autoCapitalize} autoCorrect={autoCorrect} multiline={multiline}
    style={[
      styles[variant], grow && styles.grow,
      numeric ? typographyTokens.financialAmount : typographyTokens.body,
      fontStyle('400'), { color: colors.textPrimary },
      variant !== 'plain' && { borderColor: colors.surfaceBorder },
      textRole === 'display-name' && [inputTokens.displayName, fontStyle('600')],
      textRole === 'display-amount' && [inputTokens.displayAmount, financialFontStyle('400')],
    ]}
  />;
}

const styles = StyleSheet.create({
  plain: inputTokens.plain,
  outline: inputTokens.outline,
  'soft-outline': { ...inputTokens.softOutline, borderWidth: StyleSheet.hairlineWidth },
  grow: { flex: 1, minWidth: 0 },
});
