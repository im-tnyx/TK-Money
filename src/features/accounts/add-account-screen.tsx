import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccountDisclosureChevron } from './account-disclosure-chevron';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, layout, typographyTokens } from '../../shared/theme/tokens';
import { TopBar } from '../../shared/ui/top-bar';
import { AccountSetupSheet } from './account-group-picker';
import { BankPaymentModes, BankPaymentModeMenu } from './bank-payment-modes';
import { AccountMoneyField, AccountNameField } from './account-form-fields';
import { CreditCardFields } from './credit-card-fields';
import { LoanFields } from './loan-fields';
import { InvestmentFields } from './investment-fields';
import type { useAddAccount } from './use-add-account';

type AddAccountProps = ReturnType<typeof useAddAccount>;
type AccountForm = NonNullable<AddAccountProps['form']>;

function AccountFields({ name, openingAmount, currencySymbol, currencyCode, moneyInputKey, currencyChoices, disabled, onName, onAmount }: AccountForm) {
  return <>
    <AccountNameField label="Name" value={name} disabled={disabled} onChange={onName} />
    <AccountMoneyField label="Opening Amount" value={openingAmount} disabled={disabled} onChange={onAmount}
      currencySymbol={currencySymbol} currencyCode={currencyCode} moneyInputKey={moneyInputKey} currencyChoices={currencyChoices} />
  </>;
}

export function AddAccountScreen({ groupLabel, pickerOpen, sheetVisible, modeEditor, dayPicker, calendarPicker, currencyChange, currencyNotice, bankModes, paymentMenu, choices, reduceMotion, status, onRetry, onOpenPicker, onDismissSheet, onClose, saveAction, form, creditCardForm, loanForm, investmentForm }: AddAccountProps) {
  const { colors, fontStyle } = useAppTheme();
  return <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
    <View style={styles.screen} accessibilityElementsHidden={paymentMenu !== null}
      importantForAccessibility={paymentMenu ? 'no-hide-descendants' : 'auto'}>
      <TopBar title="Add Account" onBack={onClose} backIcon="close" backAccessibilityLabel="Close Add Account" rightAction={saveAction} />
      <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.screen}>
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Pressable accessibilityRole="button" accessibilityLabel="Account Group" accessibilityValue={{ text: groupLabel }}
              accessibilityState={{ expanded: pickerOpen }} onPress={onOpenPicker} style={styles.group}>
              <Text style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>Group</Text>
              <View style={styles.groupValue}>
                <Text style={[styles.groupLabel, typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>{groupLabel}</Text>
                <AccountDisclosureChevron expanded={pickerOpen} />
              </View>
            </Pressable>
            {status && <Text accessibilityLiveRegion="polite" style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>{status}</Text>}
            {onRetry && <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
              <Text style={[typographyTokens.button, fontStyle('600'), { color: colors.accent }]}>Retry</Text>
            </Pressable>}
            {currencyNotice && <Text accessibilityLiveRegion="polite" style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>{currencyNotice}</Text>}
            {form && <AccountFields {...form} />}
            {creditCardForm && <CreditCardFields {...creditCardForm} />}
            {loanForm && <LoanFields {...loanForm} />}
            {investmentForm && <InvestmentFields {...investmentForm} />}
            {bankModes && <BankPaymentModes {...bankModes} />}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
    {paymentMenu && <BankPaymentModeMenu {...paymentMenu} />}
    <AccountSetupSheet sheetVisible={sheetVisible} choices={choices} modeEditor={modeEditor} dayPicker={dayPicker} calendarPicker={calendarPicker} currencyChange={currencyChange} reduceMotion={reduceMotion} status={status} onRetry={onRetry} onDismissSheet={onDismissSheet} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: layout.screenHorizontalPadding, paddingVertical: accountFormTokens.verticalPadding, gap: accountFormTokens.sectionGap },
  group: { minHeight: accountFormTokens.rowMinHeight, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: accountFormTokens.sectionGap },
  groupValue: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: accountFormTokens.rowGap },
  groupLabel: { flexShrink: 1, textAlign: 'right' },
  retry: { minHeight: accountFormTokens.touchSize, justifyContent: 'center' },
});
