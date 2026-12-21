import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/theme-provider';
import { inputTokens } from '../theme/tokens';
import { Button } from './button';
import { InputField, type InputFieldProps } from './input-field';
import { MaterialSymbol } from './material-symbol';

type PasswordFieldProps = Pick<InputFieldProps, 'accessibilityLabel' | 'accessibilityHint' | 'value' | 'onChangeText' | 'disabled' | 'placeholder' | 'maxLength' | 'onFocus' | 'onBlur'> & {
  secureTextEntry: boolean;
  onToggleVisibility: () => void;
  visibilityToggleDisabled?: boolean;
};

/** Controlled outlined password input. The caller owns visibility and drafts. */
export function PasswordField({ secureTextEntry, onToggleVisibility, visibilityToggleDisabled = false, ...props }: PasswordFieldProps) {
  const { colors } = useAppTheme();
  return <View style={[styles.field, { borderColor: colors.surfaceBorder }]}>
    <InputField {...props} secureTextEntry={secureTextEntry} autoCapitalize="none" autoCorrect={false}
      variant="plain" padding="inset" grow />
    <Button iconOnly variant="ghost" tone="neutral" size="md" disabled={props.disabled || visibilityToggleDisabled}
      accessibilityLabel={(secureTextEntry ? 'Show ' : 'Hide ') + props.accessibilityLabel.toLowerCase()}
      icon={({ color, size }) => <MaterialSymbol name={secureTextEntry ? 'visibility' : 'visibility_off'} color={color} size={size} />}
      onPress={onToggleVisibility} />
  </View>;
}

const styles = StyleSheet.create({
  field: { ...inputTokens.outline, flexDirection: 'row', alignItems: 'center' },
});
