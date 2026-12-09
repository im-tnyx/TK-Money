import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { resolveSurfaceChrome } from '../../shared/theme/surface-material';
import { accountFormTokens, layout, radius, settingsLayoutTokens, settingsRow, spacing, transactionHistoryTokens, typographyTokens } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/button';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { BankModeEditor, BankModeFooter, BankPaymentModeAddButton, SavedBankPaymentModes } from './bank-payment-modes';
import { Card } from '../../shared/ui/card';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { ScreenScaffold } from '../../shared/ui/screen-scaffold';
import { SelectionRow } from '../../shared/ui/selection-row';
import { useStickyHeaderDock } from '../../shared/ui/use-sticky-header-dock';
import type { useAccountDetail } from './use-account-detail';

export function AccountDetailScreen({ model, paymentModes, paymentSheet, canAddPaymentMode, modeEditor, savedModeActions, deleteConfirmation, modeWritesAvailable, isSubmitting, notice, reduceMotion, onOpenPaymentModes, onAddPaymentMode, onDismissPaymentSheet, onPressDismissPaymentSheet, message, onRetry, onBack }: ReturnType<typeof useAccountDetail>) {
  const { colors, fontStyle, financialFontStyle, resolvedSurfaceStyle } = useAppTheme();
  const paymentModesExpanded = paymentSheet === 'list';
  const summaryDock = useStickyHeaderDock(settingsLayoutTokens.sectionGap);
  const dividerColor = colors[resolveSurfaceChrome(resolvedSurfaceStyle).borderRole];
  const caption = [typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }];
  const heading = [typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }];
  const amount = [typographyTokens.financialAmount, financialFontStyle('600'), { color: colors.textPrimary }];
  const balance = [typographyTokens.financialAmount, financialFontStyle('700'), { color: colors.textPrimary }];
  // The balance wrapper and the full-width totals are the first two direct scroll children.
  return <ScreenScaffold profile="detail" toolbar={{ title: model?.name ?? 'Account', onBack }}
    stickyHeaderIndices={[1]} fullWidthContent onDetailScroll={summaryDock.onScroll}
    overlay={paymentModes !== null && <BottomSheet visible={paymentSheet !== null} contentMounted={paymentSheet !== null}
      title={deleteConfirmation ? 'Delete Payment Mode?' : modeEditor?.title ?? 'Linked Payment Modes'} backdropLabel="Close payment modes"
      dismissLabel={modeEditor || deleteConfirmation ? 'Cancel' : 'Done'} dismissAccessibilityLabel="Dismiss payment modes" dismissDisabled={isSubmitting}
      onDismiss={onDismissPaymentSheet} onPressDismiss={onPressDismissPaymentSheet} reduceMotion={reduceMotion} keyboardAvoiding={modeEditor !== null}
      headerGap="compact" actionPresentation="center" footerSpacing={modeEditor ? 'roomy' : 'standard'}
      footer={modeEditor ? <BankModeFooter canApply={modeEditor.canApply} onApply={modeEditor.onApply} /> : deleteConfirmation ?
        <Button label="Delete" accessibilityLabel="Confirm delete payment mode" variant="filled" tone="destructive" size="md" width="full"
          disabled={!deleteConfirmation.canConfirm} onPress={deleteConfirmation.onConfirm} /> : undefined}>
      {modeEditor ? <>
        <BankModeEditor {...modeEditor} />
        {!modeWritesAvailable && <Text style={caption}>Adding payment modes to a saved bank account is not available yet.</Text>}
      </> : deleteConfirmation ? <Text style={caption}>Delete "{deleteConfirmation.name}"? Only the linked payment mode is removed. Financial history is retained.</Text>
        : <SavedBankPaymentModes rows={paymentModes} actions={savedModeActions} />}
    </BottomSheet>}>
    <View style={styles.detailInset} onLayout={summaryDock.onLeadingLayout}>
      <Card border="outline">
        <View style={styles.balanceCard}>
          <View style={styles.balanceValue}>
            <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>Balance</Text>
            <Text style={[typographyTokens.displayBalance, financialFontStyle('700'), { color: colors.textPrimary }]}>{model?.balance ?? '\u2014'}</Text>
          </View>
          {paymentModes !== null && <View style={styles.paymentHeader}>
            <Pressable accessibilityRole="button" accessibilityLabel="Linked Payment Modes" accessibilityValue={{ text: String(paymentModes.length) }}
              accessibilityState={{ expanded: paymentModesExpanded }} onPress={onOpenPaymentModes} style={styles.paymentHeading}>
              <MaterialSymbol name={paymentModesExpanded ? 'arrow_drop_down' : 'arrow_right'}
                size={accountFormTokens.paymentMode.disclosureIconSize} color={colors.textPrimary} />
              <Text style={[heading, styles.paymentHeadingLabel]}>{paymentModes.length} Linked Payment {paymentModes.length === 1 ? 'Mode' : 'Modes'}</Text>
            </Pressable>
            <BankPaymentModeAddButton canAdd={canAddPaymentMode} onAdd={onAddPaymentMode} label="Link" />
          </View>}
        </View>
      </Card>
    </View>
    <StickySummarySurface backgroundColor={colors.canvas}>
      <View style={[styles.stickySummary, styles.columns]}>
        <View style={styles.summaryColumn}>
          <Text style={[caption, styles.center]}>Deposit</Text>
          <Text style={[amount, styles.center, { color: colors.transactionDeposit }]}>{model?.deposit ?? '\u2014'}</Text>
        </View>
        <View style={styles.summaryColumn}>
          <Text style={[caption, styles.center]}>Withdraw</Text>
          <Text style={[amount, styles.center, { color: colors.destructive }]}>{model?.withdraw ?? '\u2014'}</Text>
        </View>
        <View style={styles.summaryColumn}>
          <Text style={[caption, styles.center]}>Total</Text>
          <Text style={[balance, styles.center]}>{model?.balance ?? '\u2014'}</Text>
        </View>
      </View>
      {summaryDock.docked && <View accessible={false} pointerEvents="none"
        style={[styles.stickyDivider, { backgroundColor: dividerColor }]} />}
    </StickySummarySurface>
    <View style={[styles.detailInset, styles.historyContent]}>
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
          <Text accessibilityLabel={'Deposit: ' + day.deposit} style={[amount, styles.dayAmount, { color: colors.transactionDeposit }]}>{day.deposit}</Text>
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

/** ScrollView's sticky wrapper replaces its immediate child's style with flex: 1.
 * Keep the actual summary surface intrinsically sized inside that wrapper,
 * rather than forwarding the injected style into the unbounded scroll layout.
 */
function StickySummarySurface({ backgroundColor, children }: PropsWithChildren<{ backgroundColor: string }>) {
  return <View collapsable={false} style={[styles.stickySummarySurface, { backgroundColor }]}>{children}</View>;
}

const styles = StyleSheet.create({
  paymentHeader: { flexDirection: 'row', alignItems: 'center', gap: settingsRow.columnGap },
  paymentHeading: { flex: 1, minWidth: 0, minHeight: accountFormTokens.touchSize, flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.paymentMode.disclosureGap },
  paymentHeadingLabel: { flexShrink: 1 },
  balanceCard: { padding: spacing.lg, gap: spacing.lg },
  balanceValue: { gap: spacing.sm },
  detailInset: { paddingHorizontal: layout.screenHorizontalPadding },
  historyContent: { gap: settingsLayoutTokens.sectionGap },
  stickySummarySurface: { alignSelf: 'stretch', flexShrink: 0, minHeight: transactionHistoryTokens.summary.minHeight, justifyContent: 'center' },
  stickySummary: { paddingHorizontal: layout.screenHorizontalPadding + spacing.lg, paddingVertical: transactionHistoryTokens.summary.paddingVertical, flexShrink: 0 },
  stickyDivider: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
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
