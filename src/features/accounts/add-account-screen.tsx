import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AccountDisclosureChevron } from './account-disclosure-chevron';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, typographyTokens } from '../../shared/theme/tokens';
import { ScreenScaffold } from '../../shared/ui/screen-scaffold';
import { Button } from '../../shared/ui/button';
import { AmountKeypad } from '../../shared/ui/amount-keypad';
import { AmountKeypadContext, useAmountKeypad } from '../../shared/ui/use-amount-keypad';
import { AccountSetupSheet } from './account-group-picker';
import { BankPaymentModes, BankPaymentModeMenu } from './bank-payment-modes';
import { AccountMoneyField, AccountNameField } from './account-form-fields';
import { CreditCardFields } from './credit-card-fields';
import { LoanFields } from './loan-fields';
import { InvestmentFields } from './investment-fields';
import type { useAddAccount } from './use-add-account';

type AddAccountProps = ReturnType<typeof useAddAccount>;
type AccountForm = NonNullable<AddAccountProps['form']>;

function AccountFields({ name, openingAmount, currencySymbol, currencyCode, moneyInputKey, currencyChoices, onAddCurrency, allowNegativeOpening, disabled, onName, onAmount }: AccountForm) {
  return <>
    <AccountNameField label="Name" value={name} disabled={disabled} onChange={onName} />
    <AccountMoneyField label="Opening Amount" value={openingAmount} disabled={disabled} onChange={onAmount}
      currencySymbol={currencySymbol} currencyCode={currencyCode} moneyInputKey={moneyInputKey} currencyChoices={currencyChoices} onAddCurrency={onAddCurrency} allowNegative={allowNegativeOpening} />
  </>;
}

export function AddAccountScreen({ groupLabel, groupDisabled, pickerOpen, sheetVisible, onSceneLayout, modeEditor, dayPicker, calendarPicker, currencyChange, subCurrencyAdd, loanReview, investmentReview, currencyNotice, bankModes, paymentMenu, choices, reduceMotion, status, onRetry, cashMessage, amountError, onCashRetryRefresh, onOpenPicker, onDismissSheet, onPressDismissSheet, onClose, saveAction: accountSaveAction, form, creditCardForm, loanForm, investmentForm }: AddAccountProps) {
  const { colors, fontStyle } = useAppTheme();
  const activeForm = form ?? creditCardForm ?? loanForm ?? investmentForm;
  const keypadEnabled = !sheetVisible && paymentMenu === null && !!activeForm && !activeForm.disabled;
  const keypad = useAmountKeypad(keypadEnabled);
  const session = keypad.session;
  const saveAction = { ...accountSaveAction, disabled: accountSaveAction.disabled || session !== null,
    onPress: () => { if (!keypad.controller.blocksSave()) accountSaveAction.onPress(); } };
  const close = () => { keypad.controller.dismiss(); onClose(); };
  return <AmountKeypadContext.Provider value={keypad}>
  <ScreenScaffold profile="editor" onSceneLayout={onSceneLayout}
    contentAccessibilityHidden={paymentMenu !== null} scrollEnabled={paymentMenu === null}
    keyboardEnabled={!sheetVisible} reduceMotion={reduceMotion}
    keyboardDock={keypadEnabled && session ? <AmountKeypad error={session.draft.error}
      onKey={key => keypad.controller.press(session.target, key)} onDismiss={() => keypad.controller.cancel(session.target)} /> : undefined}
    keyboardDockTouches={keypad.outsideTouches} onKeyboardDockDrag={keypad.cancelOutsideTap}
    toolbar={{ title: 'Add Account', onBack: close, backIcon: 'close', backAccessibilityLabel: 'Close Add Account', rightAction: saveAction }}
    overlay={<>
      {paymentMenu && <BankPaymentModeMenu {...paymentMenu} />}
      <AccountSetupSheet sheetVisible={sheetVisible} choices={choices} modeEditor={modeEditor} dayPicker={dayPicker} calendarPicker={calendarPicker} currencyChange={currencyChange} subCurrencyAdd={subCurrencyAdd} loanReview={loanReview} investmentReview={investmentReview} reduceMotion={reduceMotion} status={status} onRetry={onRetry} onDismissSheet={onDismissSheet} onPressDismissSheet={onPressDismissSheet} />
    </>}>
    <Pressable accessibilityRole="button" accessibilityLabel="Account Group" accessibilityValue={{ text: groupLabel }}
      accessibilityState={{ expanded: pickerOpen, disabled: groupDisabled }} disabled={groupDisabled} onPress={onOpenPicker} style={styles.group}>
      <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>Group</Text>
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
    {amountError && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[typographyTokens.caption, fontStyle('400'), { color: colors.destructive }]}>{amountError}</Text>}
    {cashMessage && <Text accessibilityLiveRegion="polite" style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>{cashMessage}</Text>}
    {onCashRetryRefresh && <Button label="Retry account refresh" variant="outline" onPress={onCashRetryRefresh} />}
  </ScreenScaffold>
  </AmountKeypadContext.Provider>;
}

const styles = StyleSheet.create({
  group: { minHeight: accountFormTokens.rowMinHeight, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: accountFormTokens.sectionGap },
  groupValue: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: accountFormTokens.rowGap },
  groupLabel: { flexShrink: 1, textAlign: 'right' },
  retry: { minHeight: accountFormTokens.touchSize, justifyContent: 'center' },
});
