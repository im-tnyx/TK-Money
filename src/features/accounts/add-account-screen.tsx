import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, typographyTokens } from '../../shared/theme/tokens';
import { TopBar } from '../../shared/ui/top-bar';
import { AccountSetupSheet } from './account-group-picker';
import { BankPaymentModes } from './bank-payment-modes';
import type { useAddAccount } from './use-add-account';

type AddAccountProps = ReturnType<typeof useAddAccount>;
type AccountForm = NonNullable<AddAccountProps['form']>;

function AccountFields({ name, openingAmount, currencySymbol, currencyCode, currencyChoices, disabled, onName, onAmount }: AccountForm) {
  const { colors, fontStyle } = useAppTheme();
  return <>
    <TextInput accessibilityLabel="Account Name" accessibilityState={{ disabled }} editable={!disabled}
      value={name} onChangeText={onName} placeholder="Account Name" placeholderTextColor={colors.textSecondary}
      style={[styles.input, typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]} />
    <View style={styles.field}>
      <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>Opening Amount</Text>
      <View style={styles.amountRow}>
        <Text accessible={false} style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>{currencySymbol}</Text>
        <TextInput accessibilityLabel={'Opening Amount, ' + currencyCode} accessibilityState={{ disabled }} editable={!disabled}
          value={openingAmount} onChangeText={onAmount} placeholder="0" placeholderTextColor={colors.textSecondary}
          keyboardType="decimal-pad" style={[styles.input, styles.amount, typographyTokens.financialAmount, fontStyle('400'), { color: colors.textPrimary }]} />
        {currencyChoices.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          style={styles.currencyScroll} contentContainerStyle={styles.currencyChoices}>
          {currencyChoices.map(({ code, symbol, selected, onSelect }) =>
            <Pressable key={code} accessibilityRole="radio" accessibilityLabel={code + ' currency'} accessibilityState={{ checked: selected, disabled }}
              disabled={disabled} onPress={onSelect} style={[styles.currencyChoice, { borderColor: selected ? colors.accent : colors.surfaceBorder }]}>
              <Text style={[typographyTokens.secondary, fontStyle('400'), { color: selected ? colors.accent : colors.textPrimary }]}>{symbol}</Text>
            </Pressable>)}
        </ScrollView>}
      </View>
    </View>
  </>;
}

export function AddAccountScreen({ groupLabel, pickerOpen, sheetVisible, modeEditor, bankModes, choices, reduceMotion, status, onRetry, onOpenPicker, onDismissSheet, onClose, saveAction, form }: AddAccountProps) {
  const { colors, fontStyle } = useAppTheme();
  return <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
    <TopBar title="Add Account" onBack={onClose} backIcon="close" backAccessibilityLabel="Close Add Account" rightAction={saveAction} />
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <Pressable accessibilityRole="button" accessibilityLabel="Account Group" accessibilityValue={{ text: groupLabel }}
            accessibilityState={{ expanded: pickerOpen }} onPress={onOpenPicker} style={styles.group}>
            <Text style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>Group</Text>
            <View style={styles.groupValue}>
              <Text style={[styles.groupLabel, typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>{groupLabel}</Text>
              <Svg accessible={false} width={16} height={16} viewBox="0 0 20 20">
                <Path d="M4 7 L10 13 L16 7" fill="none" stroke={colors.textSecondary} strokeWidth={2} />
              </Svg>
            </View>
          </Pressable>
          {status && <Text accessibilityLiveRegion="polite" style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>{status}</Text>}
          {onRetry && <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
            <Text style={[typographyTokens.button, fontStyle('600'), { color: colors.accent }]}>Retry</Text>
          </Pressable>}
          {form && <AccountFields {...form} />}
          {bankModes && <BankPaymentModes {...bankModes} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
    <AccountSetupSheet sheetVisible={sheetVisible} choices={choices} modeEditor={modeEditor} reduceMotion={reduceMotion} status={status} onRetry={onRetry} onDismissSheet={onDismissSheet} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: layout.screenHorizontalPadding, paddingVertical: 16, gap: 12 },
  group: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  groupValue: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  groupLabel: { flexShrink: 1, textAlign: 'right' },
  field: { gap: 0 },
  input: { minHeight: 46, paddingHorizontal: 0, paddingVertical: 8 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  amount: { flex: 1, minWidth: 0 },
  currencyScroll: { flexGrow: 0, maxWidth: '56%' },
  currencyChoices: { gap: 6, alignItems: 'center' },
  currencyChoice: { minWidth: 38, minHeight: 44, paddingHorizontal: 8, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  retry: { minHeight: 44, justifyContent: 'center' },
});
