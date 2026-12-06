import { StyleSheet, Switch, Text, View } from 'react-native';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, settingsRow, swipeAction, typographyTokens } from '../../shared/theme/tokens';
import { CurrencyCard, CurrencyHeading, CurrencyMessage, CurrencyRow } from '../currency/currency-ui';
import { SwipeDeleteRow } from '../../shared/ui/swipe-delete-row';
import { SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE } from '../settings/android-elastic-pull';
import { SettingsScaffold } from '../settings/settings-scaffold';
import { CustomGroupSheet } from './custom-group-sheet';
import type { useAccountGroups } from './use-account-groups';

/** Catalogue presentation only; preference reads, writes and actions belong to the controller. */
export function AccountGroupsScreen({ rows, customRows, canAdd, sheet, showDescriptions, disabled, message, customMessage, onRetry, onRetryCustom, onToggleDescriptions, onAdd, onOutsideTouch, onScrollBeginDrag, onBack }: ReturnType<typeof useAccountGroups>) {
  const { colors, fontStyle } = useAppTheme();
  return (
    <SettingsScaffold title="Account Groups" onBack={onBack}
      rightAction={{ label: '+', icon: 'add', accessibilityLabel: 'Add Account Group', disabled: !canAdd, onPress: onAdd }}
      overlay={<CustomGroupSheet sheet={sheet} />} elasticPullCaptureDistance={SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE.currency}
      onContentTouchStart={onOutsideTouch} onScrollBeginDrag={onScrollBeginDrag}>
      <CurrencyCard>
        <View style={styles.row}>
          <Text style={[styles.label, typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }]}>Show Descriptions</Text>
          <Switch accessibilityRole="switch" accessibilityLabel="Show Descriptions"
            accessibilityState={{ checked: showDescriptions, disabled }}
            value={showDescriptions} disabled={disabled} onValueChange={onToggleDescriptions}
            trackColor={{ false: colors.surfaceBorder, true: colors.accent }}
            ios_backgroundColor={colors.surfaceBorder}
            thumbColor={showDescriptions ? colors.toggleThumbOn : colors.toggleThumbOff} />
        </View>
      </CurrencyCard>
      <CurrencyHeading>Account Groups</CurrencyHeading>
      <CurrencyCard>
        {rows.map(({ id, label, detail }, index) =>
          <CurrencyRow key={id} label={label} subtitle={detail} separator={index > 0} />)}
      </CurrencyCard>
      {customRows.length > 0 && <>
        <CurrencyHeading>Custom Groups</CurrencyHeading>
        <View style={{ gap: swipeAction.cardGap }}>
          {customRows.map(({ id, name, swipeOpen, swipeDisabled, onRevealStart, onActionThreshold, onRevealEnd, onRowTouchStart, deleteLabel, onDelete, onPress }) =>
            <SwipeDeleteRow key={id} open={swipeOpen} disabled={swipeDisabled} onRevealStart={onRevealStart}
              onActionThreshold={onActionThreshold} onRevealEnd={onRevealEnd} onRowTouchStart={onRowTouchStart}
              deleteLabel={deleteLabel} onDelete={onDelete}>
              <CurrencyCard><CurrencyRow label={name} onPress={onPress} disabled={swipeDisabled}
                onDelete={onDelete} deleteLabel={deleteLabel} /></CurrencyCard>
            </SwipeDeleteRow>)}
        </View>
      </>}
      {customMessage && <CurrencyMessage message={customMessage} action={onRetryCustom ? 'Retry' : undefined} onPress={onRetryCustom} />}
      {message && <CurrencyMessage message={message} action={onRetry ? 'Retry' : undefined} onPress={onRetry} />}
    </SettingsScaffold>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: settingsRow.minHeight, paddingVertical: settingsRow.paddingVertical,
    paddingHorizontal: layout.cardHorizontalPadding, flexDirection: 'row', alignItems: 'center', columnGap: settingsRow.columnGap },
  label: { flex: 1 },
});
