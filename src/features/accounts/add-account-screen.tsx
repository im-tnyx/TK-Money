import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, typographyTokens } from '../../shared/theme/tokens';
import { TopBar } from '../../shared/ui/top-bar';
import { AccountSetupSheet } from './account-group-picker';
import { BankPaymentModes } from './bank-payment-modes';
import { AccountMoneyField, AccountNameField } from './account-form-fields';
import { CreditCardFields } from './credit-card-fields';
import { LoanFields } from './loan-fields';
import { InvestmentFields } from './investment-fields';
import type { useAddAccount } from './use-add-account';

type AddAccountProps = ReturnType<typeof useAddAccount>;
type AccountForm = NonNullable<AddAccountProps['form']>;

function AccountFields({ name, openingAmount, currencySymbol, currencyCode, currencyChoices, disabled, onName, onAmount }: AccountForm) {
  return <>
    <AccountNameField label="Account Name" value={name} disabled={disabled} onChange={onName} />
    <AccountMoneyField label="Opening Amount" value={openingAmount} disabled={disabled} onChange={onAmount}
      currencySymbol={currencySymbol} currencyCode={currencyCode} currencyChoices={currencyChoices} />
  </>;
}

export function AddAccountScreen({ groupLabel, pickerOpen, sheetVisible, modeEditor, dayPicker, calendarPicker, bankModes, choices, reduceMotion, status, onRetry, onOpenPicker, onDismissSheet, onClose, saveAction, form, creditCardForm, loanForm, investmentForm }: AddAccountProps) {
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
          {creditCardForm && <CreditCardFields {...creditCardForm} />}
          {loanForm && <LoanFields {...loanForm} />}
          {investmentForm && <InvestmentFields {...investmentForm} />}
          {bankModes && <BankPaymentModes {...bankModes} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
    <AccountSetupSheet sheetVisible={sheetVisible} choices={choices} modeEditor={modeEditor} dayPicker={dayPicker} calendarPicker={calendarPicker} reduceMotion={reduceMotion} status={status} onRetry={onRetry} onDismissSheet={onDismissSheet} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: layout.screenHorizontalPadding, paddingVertical: 16, gap: 12 },
  group: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  groupValue: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  groupLabel: { flexShrink: 1, textAlign: 'right' },
  retry: { minHeight: 44, justifyContent: 'center' },
});
