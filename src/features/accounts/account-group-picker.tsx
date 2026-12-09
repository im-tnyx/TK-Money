import { Pressable, StyleSheet, Text } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { sheetTokens, typographyTokens } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/button';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { OptionRow } from '../../shared/ui/option-row';
import type { useAddAccount } from './use-add-account';
import { AccountGroupIcon } from './account-group-icon';
import { BankModeEditor, BankModeFooter } from './bank-payment-modes';
import { CardDayChoices } from './credit-card-fields';
import { CalendarDateChoices } from './calendar-date-choices';
import { LoanConfirmationContent, LoanConfirmationFooter } from './loan-confirmation-content';
import { InvestmentConfirmationContent, InvestmentConfirmationFooter } from './investment-confirmation-content';

type PickerProps = Pick<ReturnType<typeof useAddAccount>, 'sheetVisible' | 'choices' | 'modeEditor' | 'dayPicker' | 'calendarPicker' | 'currencyChange' | 'loanReview' | 'investmentReview' | 'reduceMotion' | 'status' | 'onRetry' | 'onDismissSheet' | 'onPressDismissSheet'>;

export function AccountSetupSheet({ sheetVisible, choices, modeEditor, dayPicker, calendarPicker, currencyChange, loanReview, investmentReview, reduceMotion, status, onRetry, onDismissSheet, onPressDismissSheet }: PickerProps) {
  const { colors, fontStyle } = useAppTheme();
  const title = loanReview ? 'Review Loan' : investmentReview ? 'Review Investment' : modeEditor?.title ?? dayPicker?.title ?? calendarPicker?.title ?? (currencyChange ? 'Change Currency?' : 'Choose Account Group');
  return <BottomSheet visible={sheetVisible} title={title} backdropLabel={'Close ' + title}
    dismissLabel={loanReview || investmentReview || modeEditor || currencyChange ? 'Cancel' : 'Done'}
    dismissAccessibilityLabel={loanReview ? 'Cancel Loan review' : investmentReview ? 'Cancel Investment review' : modeEditor ? 'Cancel payment mode' : currencyChange ? 'Cancel currency change' : dayPicker ? 'Dismiss day picker' : calendarPicker ? 'Dismiss date picker' : 'Dismiss account group picker'}
    onDismiss={onDismissSheet} onPressDismiss={onPressDismissSheet} reduceMotion={reduceMotion} keyboardAvoiding
    headerGap="compact" actionPresentation="center" footerSpacing={modeEditor ? "roomy" : "standard"}
    footer={loanReview ? <LoanConfirmationFooter {...loanReview} /> : investmentReview ? <InvestmentConfirmationFooter {...investmentReview} /> : modeEditor ? <BankModeFooter canApply={modeEditor.canApply} onApply={modeEditor.onApply} />
      : currencyChange ? <Button label="Change Currency" variant="filled" size="lg" width="full" disabled={currencyChange.disabled} onPress={currencyChange.onConfirm} /> : undefined}>
    {loanReview ? <LoanConfirmationContent {...loanReview} /> : investmentReview ? <InvestmentConfirmationContent {...investmentReview} /> : modeEditor ? <BankModeEditor {...modeEditor} /> : dayPicker ? <CardDayChoices {...dayPicker} /> : calendarPicker ? <CalendarDateChoices {...calendarPicker} /> : currencyChange ?
      <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>{currencyChange.description}</Text> : <>
    {status && <Text accessibilityLiveRegion="polite" style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>{status}</Text>}
    {onRetry && <Pressable accessibilityRole="button" disabled={!sheetVisible} onPress={onRetry} style={styles.done}>
      <Text style={[typographyTokens.button, fontStyle('600'), { color: colors.accent }]}>Retry</Text>
    </Pressable>}
    {choices.map(({ id, label, selected, disabled, unavailable, onSelect }) =>
      <OptionRow key={id} profile="plain" label={label} accessibilityLabel={label + (unavailable ? ', Not available yet' : '')}
        leading={<AccountGroupIcon group={id} />} selected={selected} disabled={disabled} onPress={onSelect} />)}
    </>}
  </BottomSheet>;
}

const styles = StyleSheet.create({
  done: { minHeight: sheetTokens.actionMinSize, minWidth: sheetTokens.actionMinSize, justifyContent: 'center', alignItems: 'center' },
});
