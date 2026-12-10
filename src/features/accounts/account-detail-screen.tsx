import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { resolveSurfaceChrome } from '../../shared/theme/surface-material';
import { accountFormTokens, layout, radius, settingsLayoutTokens, settingsRow, spacing, transactionHistoryTokens, typographyTokens } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/button';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { BankModeEditor, BankModeFooter, BankPaymentModeAddButton, SavedBankPaymentModes } from './bank-payment-modes';
import { Card } from '../../shared/ui/card';
import { DateChoiceGrid } from './date-choice-grid';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { ScreenScaffold } from '../../shared/ui/screen-scaffold';
import { SelectionRow } from '../../shared/ui/selection-row';
import { InvestmentDetailSection } from './investment-detail-section';
import { LoanDetailSection } from './loan-detail-section';
import { CreditCardDetailSection } from './credit-card-detail-section';
import type { useAccountDetail } from './use-account-detail';

export function AccountDetailScreen({ model, monthAction, monthPicker, paymentModes, paymentSheet, canAddPaymentMode, modeEditor, savedModeActions, deleteConfirmation, modeWritesAvailable, isSubmitting, notice, reduceMotion, onOpenPaymentModes, onAddPaymentMode, onDismissPaymentSheet, onPressDismissPaymentSheet, message, onRetry, onBack }: ReturnType<typeof useAccountDetail>) {
  const { colors, fontStyle, financialFontStyle, resolvedSurfaceStyle } = useAppTheme();
  const paymentModesExpanded = paymentSheet === 'list';
  const isCreditCard = model?.accountType === 'credit-card';
  const dividerColor = colors[resolveSurfaceChrome(resolvedSurfaceStyle).borderRole];
  const caption = [typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }];
  const heading = [typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }];
  const amount = [typographyTokens.financialAmount, financialFontStyle('600'), { color: colors.textPrimary }];
  const balance = [typographyTokens.financialAmount, financialFontStyle('700'), { color: colors.textPrimary }];
  // The single summary card and history scroll together behind the shared toolbar.
  return <ScreenScaffold profile="detail" toolbar={{ title: model?.name ?? 'Account', onBack, rightAction: monthAction }}
    overlay={(monthPicker !== null || paymentModes !== null) && <BottomSheet visible={monthPicker !== null || paymentSheet !== null}
      contentMounted={monthPicker !== null || paymentSheet !== null}
      title={monthPicker ? 'Select Month' : deleteConfirmation ? 'Delete Payment Mode?' : modeEditor?.title ?? 'Linked Payment Modes'}
      backdropLabel={monthPicker ? 'Close month selector' : 'Close payment modes'}
      dismissLabel={monthPicker ? 'Done' : modeEditor || deleteConfirmation ? 'Cancel' : 'Done'}
      dismissAccessibilityLabel={monthPicker ? 'Dismiss month selector' : 'Dismiss payment modes'} dismissDisabled={isSubmitting}
      onDismiss={monthPicker ? monthPicker.onDismiss : onDismissPaymentSheet}
      onPressDismiss={monthPicker ? monthPicker.onPressDismiss : onPressDismissPaymentSheet} reduceMotion={reduceMotion} keyboardAvoiding={!monthPicker && modeEditor !== null}
      headerGap="compact" actionPresentation="center" footerSpacing={!monthPicker && modeEditor ? 'roomy' : 'standard'}
      footer={monthPicker ? undefined : modeEditor ? <BankModeFooter canApply={modeEditor.canApply} onApply={modeEditor.onApply} /> : deleteConfirmation ?
        <Button label="Delete" accessibilityLabel="Confirm delete payment mode" variant="filled" tone="destructive" size="md" width="full"
          disabled={!deleteConfirmation.canConfirm} onPress={deleteConfirmation.onConfirm} /> : undefined}>
      {monthPicker ? <>
        <View style={styles.monthNavigation}>
          <Button iconOnly variant="ghost" size="xs" tone="neutral" accessibilityLabel="Previous year" disabled={monthPicker.previousDisabled}
            icon={({ color, size }) => <MaterialSymbol name={I18nManager.isRTL ? 'chevron_right' : 'chevron_left'} size={size} color={color} />} onPress={monthPicker.onPrevious} />
          <Text accessibilityLiveRegion="polite" style={heading}>{monthPicker.year}</Text>
          <Button iconOnly variant="ghost" size="xs" tone="neutral" accessibilityLabel="Next year" disabled={monthPicker.nextDisabled}
            icon={({ color, size }) => <MaterialSymbol name={I18nManager.isRTL ? 'chevron_left' : 'chevron_right'} size={size} color={color} />} onPress={monthPicker.onNext} />
        </View>
        <DateChoiceGrid period choices={monthPicker.choices} />
      </> : modeEditor ? <>
        <BankModeEditor {...modeEditor} />
        {!modeWritesAvailable && <Text style={caption}>Adding payment modes to a saved bank account is not available yet.</Text>}
      </> : deleteConfirmation ? <Text style={caption}>Delete "{deleteConfirmation.name}"? Only the linked payment mode is removed. Financial history is retained.</Text>
        : paymentModes !== null && <SavedBankPaymentModes rows={paymentModes} actions={savedModeActions} />}
    </BottomSheet>}>
    <Card border="outline">
      <View style={styles.balanceCard}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryColumn}>
            <Text style={[caption, styles.center]}>{isCreditCard ? 'Credit' : 'Deposit'}</Text>
            <Text style={[amount, styles.center, { color: colors.transactionDeposit }]}>{model?.monthly.deposit ?? '\u2014'}</Text>
          </View>
          <View style={styles.summaryColumn}>
            <Text style={[caption, styles.center]}>Withdraw</Text>
            <Text style={[amount, styles.center, { color: colors.destructive }]}>{model?.monthly.withdraw ?? '\u2014'}</Text>
          </View>
          <View style={styles.summaryColumn}>
            <Text style={[caption, styles.center]}>Total</Text>
            <Text style={[amount, styles.center]}>{model?.monthly.total ?? '\u2014'}</Text>
          </View>
          <View style={[styles.summaryColumn, !isCreditCard && [styles.lastColumn, { borderLeftColor: dividerColor }]]}>
            <Text style={[caption, styles.center]}>{isCreditCard || model?.loan ? 'Outstanding' : 'Balance'}</Text>
            <Text style={[balance, styles.center]}>{(isCreditCard ? model?.creditCard?.outstanding : model?.loan?.outstandingPrincipal ?? model?.balance) ?? '\u2014'}</Text>
          </View>
        </View>
        {paymentModes !== null && <View style={[styles.cardDivider, { backgroundColor: dividerColor }]} />}
          {paymentModes !== null && <View style={styles.paymentHeader}>
            <Pressable accessibilityRole="button" accessibilityLabel="Linked Payment Modes" accessibilityValue={{ text: String(paymentModes.length) }}
              accessibilityState={{ expanded: paymentModesExpanded }} onPress={onOpenPaymentModes} style={styles.paymentHeading}>
              <MaterialSymbol name={paymentModesExpanded ? 'arrow_drop_down' : 'arrow_right'}
                size={accountFormTokens.paymentMode.disclosureIconSize} color={colors.textPrimary} />
              <Text style={[heading, styles.paymentHeadingLabel]}>{paymentModes.length === 0 ? 'Linked Payment Modes' : `${paymentModes.length} Linked Payment ${paymentModes.length === 1 ? 'Mode' : 'Modes'}`}</Text>
            </Pressable>
            <BankPaymentModeAddButton canAdd={canAddPaymentMode} onAdd={onAddPaymentMode} label="Link" />
          </View>}
        {model?.creditCard && <CreditCardDetailSection key={model.accountId} card={model.creditCard} reduceMotion={reduceMotion} />}
        {model?.loan && <LoanDetailSection loan={model.loan} />}
        {model?.investment && <InvestmentDetailSection investment={model.investment} />}
      </View>
    </Card>
    <View style={styles.historyContent}>
      <Text accessibilityLiveRegion="polite" style={caption}>{message}</Text>
      {notice && <Text accessibilityLiveRegion="polite" style={caption}>{notice}</Text>}
      {model?.days.map(day => <Card key={day.date} border="outline">
        <View style={[styles.columns, styles.dayHeader, { borderBottomColor: dividerColor }]}>
          <View accessible accessibilityRole="header" accessibilityLabel={day.date} style={styles.dateGroup}>
            <Text style={[typographyTokens.sheetTitle, fontStyle('600'), { color: colors.textPrimary }]}>{day.dayOfMonth}</Text>
            <View style={[styles.weekday, { backgroundColor: colors.surfaceBorder }]}>
              <Text style={[typographyTokens.caption, fontStyle('600'), { color: colors.textPrimary }]}>{day.weekday}</Text>
            </View>
            <Text style={caption}>{day.monthYear}</Text>
          </View>
          <Text accessibilityLabel={(model.investment ? 'Recorded opening position: ' : 'Deposit: ') + day.deposit} style={[amount, styles.dayAmount, { color: colors.transactionDeposit }]}>{day.deposit}</Text>
          <Text accessibilityLabel={'Withdraw: ' + day.withdraw} style={[amount, styles.dayAmount, { color: colors.destructive }]}>{day.withdraw}</Text>
        </View>
        {day.rows.map(row => <SelectionRow key={row.id} label={row.label} subtitle={model.name} density="history" separator={false} showChevron={false}
          trailing={<View style={styles.movementAmounts}>
            <Text style={[amount, styles.right, { color: row.direction === 'withdraw' ? colors.destructive : colors.transactionDeposit }]}>{row.amount}</Text>
            <Text accessibilityLabel={'Recorded time: ' + row.time} style={[caption, styles.right, financialFontStyle('400')]}>{row.time}</Text>
          </View>} />)}
      </Card>)}
      {(!model || model.days.length === 0) && <Card border="outline">
        <View style={styles.summary}>
          <Text style={heading}>{model ? 'No transactions' : 'History unavailable'}</Text>
          <Text style={caption}>{model ? 'Posted movements for this account will appear here.' : 'Verified account history is required.'}</Text>
        </View>
      </Card>}
      {onRetry && <Button label="Retry history" variant="outline" onPress={onRetry} />}
    </View>
  </ScreenScaffold>;
}

const styles = StyleSheet.create({
  monthNavigation: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  paymentHeader: { flexDirection: 'row', alignItems: 'center', gap: settingsRow.columnGap },
  paymentHeading: { flex: 1, minWidth: 0, minHeight: accountFormTokens.touchSize, flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.paymentMode.disclosureGap },
  paymentHeadingLabel: { flexShrink: 1 },
  balanceCard: { paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: spacing.md, gap: spacing.lg },
  summaryRow: { flexDirection: 'row', gap: transactionHistoryTokens.accountCard.columnGap, alignItems: 'flex-start' },
  lastColumn: { borderLeftWidth: StyleSheet.hairlineWidth, paddingLeft: transactionHistoryTokens.accountCard.columnGap },
  cardDivider: { height: StyleSheet.hairlineWidth },
  historyContent: { gap: settingsLayoutTokens.sectionGap },
  summary: { padding: spacing.lg, gap: spacing.sm },
  columns: { flexDirection: 'row', gap: spacing.sm },
  dateGroup: { flex: 2, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: transactionHistoryTokens.header.gap },
  weekday: { borderRadius: radius.md, paddingHorizontal: spacing.sm },
  dayAmount: { flex: 1, minWidth: 0, textAlign: 'right' },
  right: { textAlign: 'right' },
  dayHeader: { ...transactionHistoryTokens.header, alignItems: 'center', alignSelf: 'stretch', borderBottomWidth: StyleSheet.hairlineWidth },
  summaryColumn: { flex: 1, minWidth: 0, gap: transactionHistoryTokens.summary.labelGap },
  center: { textAlign: 'center' },
  movementAmounts: { flexShrink: 1, minWidth: 0, alignItems: 'flex-end' },
});
