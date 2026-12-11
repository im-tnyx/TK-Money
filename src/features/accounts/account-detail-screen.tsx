import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { resolveSurfaceChrome } from '../../shared/theme/surface-material';
import { accountFormTokens, layout, radius, settingsLayoutTokens, settingsRow, spacing, transactionHistoryTokens, typographyTokens } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/button';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { BankModeEditor, BankModeFooter, BankPaymentModeAddButton, SavedBankPaymentModes } from './bank-payment-modes';
import { Card } from '../../shared/ui/card';
import { CalendarDateChoices } from './calendar-date-choices';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { MaterialTabIcon } from '../../shared/ui/material-tab-icon';
import { ScreenScaffold } from '../../shared/ui/screen-scaffold';
import { SelectionRow } from '../../shared/ui/selection-row';
import { InvestmentDetailSection } from './investment-detail-section';
import { LoanDetailSection } from './loan-detail-section';
import { CreditCardDetailSection } from './credit-card-detail-section';
import { CreditCardBillingSelector, useCardBillingSelection } from './credit-card-billing-selector';
import type { useIntegratedAccountDetail } from './use-integrated-account-detail';

export function AccountDetailScreen({ model, monthAction, monthPicker, paymentModes, paymentSheet, canAddPaymentMode, modeEditor, savedModeActions, deleteConfirmation, modeWritesAvailable, isSubmitting, notice, reduceMotion, onOpenPaymentModes, onAddPaymentMode, onDismissPaymentSheet, onPressDismissPaymentSheet, message, onRetry, onBack }: ReturnType<typeof useIntegratedAccountDetail>) {
  const { colors, fontStyle, financialFontStyle, resolvedSurfaceStyle } = useAppTheme();
  const paymentModesExpanded = paymentSheet === 'list';
  const isCreditCard = model?.accountType === 'credit-card';
  const usesMonthlyCards = model?.accountType === 'loan' || model?.accountType === 'investment';
  const usesCalendarMonth = !usesMonthlyCards && !isCreditCard;
  const { cycle, select: selectCycle } = useCardBillingSelection(model);
  const activity = isCreditCard ? cycle : model?.monthly;
  const visibleDays = isCreditCard && cycle ? model?.days.filter(day => day.date >= cycle.start && day.date <= cycle.end) : model?.days;
  const dividerColor = colors[resolveSurfaceChrome(resolvedSurfaceStyle).borderRole];
  const caption = [typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }];
  const heading = [typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }];
  const amount = [typographyTokens.financialAmount, financialFontStyle('600'), { color: colors.textPrimary }];
  const balance = [typographyTokens.financialAmount, financialFontStyle('700'), { color: colors.textPrimary }];
  // The single summary card and history scroll together behind the shared toolbar.
  return <ScreenScaffold profile="detail" toolbar={{ title: model?.name ?? 'Account', onBack, rightAction: usesCalendarMonth ? monthAction : undefined }}
    overlay={usesCalendarMonth && (monthPicker !== null || paymentModes !== null) && <BottomSheet visible={monthPicker !== null || paymentSheet !== null}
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
      {monthPicker ? <CalendarDateChoices {...monthPicker} periodOnly /> : modeEditor ? <>
        <BankModeEditor {...modeEditor} />
        {!modeWritesAvailable && <Text style={caption}>Adding payment modes to a saved bank account is not available yet.</Text>}
      </> : deleteConfirmation ? <Text style={caption}>Delete "{deleteConfirmation.name}"? Only the linked payment mode is removed. Financial history is retained.</Text>
        : paymentModes !== null && <SavedBankPaymentModes rows={paymentModes} actions={savedModeActions} />}
    </BottomSheet>}>
    {model?.accountType === 'loan' ? <LoanDetailSection key={model.accountId} model={model} reduceMotion={reduceMotion}
      message={message} notice={notice} onRetry={onRetry} /> : model?.accountType === 'investment' ?
      <InvestmentDetailSection key={model.accountId} model={model} reduceMotion={reduceMotion} message={message} notice={notice} onRetry={onRetry} /> : <>
    <Card border="outline">
      <View style={styles.balanceCard}>
        {isCreditCard && model && <CreditCardBillingSelector key={model.accountId} cycles={model.cardBillingCycles}
          selected={cycle} onSelect={selectCycle} reduceMotion={reduceMotion} />}
        <View style={styles.summaryRow}>
          <View style={styles.summaryColumn}>
            <Text style={[caption, styles.summaryStart]}>{isCreditCard ? 'Credit' : 'Deposit'}</Text>
            <Text style={[amount, styles.summaryStart, { color: colors.transactionDeposit }]}>{activity?.deposit ?? '\u2014'}</Text>
          </View>
          <View accessible={false} pointerEvents="none" style={styles.summaryGap} />
          <View style={styles.summaryColumn}>
            <Text style={[caption, styles.center]}>Withdraw</Text>
            <Text style={[amount, styles.center, { color: colors.destructive }]}>{activity?.withdraw ?? '\u2014'}</Text>
          </View>
          <View accessible={false} pointerEvents="none" style={styles.summaryGap} />
          <View style={styles.summaryColumn}>
            <Text style={[caption, isCreditCard ? styles.summaryEnd : styles.center]}>Total</Text>
            <Text style={[amount, isCreditCard ? styles.summaryEnd : styles.center]}>{activity?.total ?? '\u2014'}</Text>
          </View>
          {!isCreditCard && <>
            <View accessible={false} pointerEvents="none" style={styles.summaryGap}>
              <View style={[styles.summaryDivider, { backgroundColor: dividerColor }]} />
            </View>
            <View style={styles.summaryColumn}>
              <Text style={[caption, styles.summaryEnd]}>Balance</Text>
              <Text style={[balance, styles.summaryEnd]}>{model?.balance ?? '\u2014'}</Text>
            </View>
          </>}
        </View>
        {paymentModes !== null && <View style={[styles.cardDivider, { backgroundColor: dividerColor }]} />}
          {paymentModes !== null && <View style={styles.paymentHeader}>
            <Pressable accessibilityRole="button" accessibilityLabel="Linked Payment Modes" accessibilityValue={{ text: String(paymentModes.length) }}
              accessibilityState={{ expanded: paymentModesExpanded }} onPress={onOpenPaymentModes} style={styles.paymentHeading}>
              <MaterialSymbol name={paymentModesExpanded ? 'arrow_drop_down' : 'arrow_right'}
                size={accountFormTokens.paymentMode.disclosureIconSize} color={colors.textPrimary} presentation="tight-disclosure" />
              <Text style={[heading, styles.paymentHeadingLabel]}>{paymentModes.length === 0 ? 'Linked Payment Modes' : `${paymentModes.length} Linked Payment ${paymentModes.length === 1 ? 'Mode' : 'Modes'}`}</Text>
            </Pressable>
            <BankPaymentModeAddButton canAdd={canAddPaymentMode} onAdd={onAddPaymentMode} label="Link" />
          </View>}
        {model?.creditCard && <CreditCardDetailSection key={model.accountId} card={model.creditCard} reduceMotion={reduceMotion} />}
      </View>
    </Card>
    <View style={styles.historyContent}>
      <Text accessibilityLiveRegion="polite" style={caption}>{message}</Text>
      {notice && <Text accessibilityLiveRegion="polite" style={caption}>{notice}</Text>}
      {visibleDays?.map(day => <Card key={day.date} border="outline">
        <View style={[styles.columns, styles.dayHeader, { borderBottomColor: dividerColor }]}>
          <View accessible accessibilityRole="header" accessibilityLabel={day.date} style={styles.dateGroup}>
            <Text style={[typographyTokens.sheetTitle, fontStyle('600'), { color: colors.textPrimary }]}>{day.dayOfMonth}</Text>
            <View style={[styles.weekday, { backgroundColor: colors.surfaceBorder }]}>
              <Text style={[typographyTokens.caption, fontStyle('600'), { color: colors.textPrimary }]}>{day.weekday}</Text>
            </View>
            <Text style={caption}>{day.monthYear}</Text>
          </View>
          <Text accessibilityLabel={'Deposit: ' + day.deposit} style={[amount, styles.dayAmount, { color: colors.transactionDeposit }]}>{day.deposit}</Text>
          <Text accessibilityLabel={'Withdraw: ' + day.withdraw} style={[amount, styles.dayAmount, { color: colors.destructive }]}>{day.withdraw}</Text>
        </View>
        {day.rows.map(row => <SelectionRow key={row.id} label={row.label} subtitle={row.subtitle} density="history" separator={false} showChevron={false}
          leading={<View accessible={false} style={[styles.movementIcon, { backgroundColor: colors.surfaceBorder }]}>
            <MaterialTabIcon name="more_horiz" weight={300} size={transactionHistoryTokens.leading.iconSize} color={colors.textSecondary} />
          </View>}
          trailing={<View style={styles.movementAmounts}>
            <Text style={[amount, styles.right, { color: row.direction === 'withdraw' ? colors.destructive : colors.transactionDeposit }]}>{row.amount}</Text>
            <Text accessibilityLabel={'Recorded time: ' + row.time} style={[caption, styles.right, financialFontStyle('400')]}>{row.time}</Text>
          </View>} />)}
        <View accessible={false} pointerEvents="none" style={styles.dayCardBottomSpace} />
      </Card>)}
      {(!model || visibleDays?.length === 0) && <Card border="outline">
        <View style={styles.summary}>
          <Text style={heading}>{model ? 'No transactions' : 'History unavailable'}</Text>
          <Text style={caption}>{model ? 'Posted movements for this account will appear here.' : 'Verified account history is required.'}</Text>
        </View>
      </Card>}
      {onRetry && <Button label="Retry history" variant="outline" onPress={onRetry} />}
    </View>
    </>}
  </ScreenScaffold>;
}

const styles = StyleSheet.create({
  paymentHeader: { flexDirection: 'row', alignItems: 'center', gap: settingsRow.columnGap },
  paymentHeading: { flex: 1, minWidth: 0, minHeight: accountFormTokens.touchSize, flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.paymentMode.disclosureGap },
  paymentHeadingLabel: { flexShrink: 1 },
  balanceCard: { paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: spacing.md, gap: spacing.lg },
  summaryRow: { flexDirection: 'row', alignItems: 'stretch' },
  summaryGap: { flexGrow: 1, flexShrink: 0, flexBasis: 0, minWidth: transactionHistoryTokens.accountCard.columnGap, alignItems: 'center' },
  summaryDivider: { flex: 1, width: StyleSheet.hairlineWidth },
  cardDivider: { height: StyleSheet.hairlineWidth },
  historyContent: { gap: settingsLayoutTokens.sectionGap },
  summary: { padding: spacing.lg, gap: spacing.sm },
  columns: { flexDirection: 'row', gap: spacing.sm },
  dateGroup: { flex: 2, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: transactionHistoryTokens.header.gap },
  weekday: { borderRadius: radius.md, paddingHorizontal: spacing.sm },
  dayAmount: { flex: 1, minWidth: 0, textAlign: 'right' },
  right: { textAlign: 'right' },
  dayHeader: { ...transactionHistoryTokens.header, alignItems: 'center', alignSelf: 'stretch', borderBottomWidth: StyleSheet.hairlineWidth },
  summaryColumn: { flexGrow: 0, flexShrink: 1, minWidth: 0, gap: transactionHistoryTokens.summary.labelGap },
  center: { textAlign: 'center' },
  summaryStart: { textAlign: I18nManager.isRTL ? 'right' : 'left' },
  summaryEnd: { textAlign: I18nManager.isRTL ? 'left' : 'right' },
  movementIcon: { width: transactionHistoryTokens.leading.size, height: transactionHistoryTokens.leading.size,
    borderRadius: transactionHistoryTokens.leading.radius, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  movementAmounts: { flexShrink: 1, minWidth: 0, alignItems: 'flex-end' },
  dayCardBottomSpace: { height: transactionHistoryTokens.cardBottomPadding },
});
