import { View } from 'react-native';

import { swipeAction } from '../../shared/theme/tokens';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { CurrencyHeading, CurrencyMessage } from '../currency/currency-ui';
import { SwipeDeleteRow } from '../../shared/ui/swipe-delete-row';
import { SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE } from '../settings/android-elastic-pull';
import { SettingsScaffold } from '../settings/settings-scaffold';
import { AccountGroupIcon } from './account-group-icon';
import { CustomGroupSheet } from './custom-group-sheet';
import type { useAccountGroups } from './use-account-groups';

/** Catalogue presentation only; preference reads, writes and actions belong to the controller. */
export function AccountGroupsScreen({ rows, customRows, canAdd, sheet, customMessage, onRetryCustom, onAdd, onOutsideTouch, onScrollBeginDrag, onBack }: ReturnType<typeof useAccountGroups>) {
  return (
    <SettingsScaffold title="Account Groups" onBack={onBack}
      rightAction={{ label: '+', icon: 'add', accessibilityLabel: 'Add Account Group', disabled: !canAdd, onPress: onAdd }}
      overlay={<CustomGroupSheet sheet={sheet} />} elasticPullCaptureDistance={SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE.currency}
      onContentTouchStart={onOutsideTouch} onScrollBeginDrag={onScrollBeginDrag}>
      <CurrencyHeading>Account Groups</CurrencyHeading>
      <Card>
        {rows.map(({ id, label }, index) =>
          <SelectionRow key={id} label={label} separator={index > 0} leading={<AccountGroupIcon group={id} />} />)}
      </Card>
      {customRows.length > 0 && <>
        <CurrencyHeading>Custom Groups</CurrencyHeading>
        <View style={{ gap: swipeAction.cardGap }}>
          {customRows.map(({ id, name, swipeOpen, swipeDisabled, onRevealStart, onActionThreshold, onRevealEnd, onRowTouchStart, deleteLabel, onDelete, onPress }) =>
            <SwipeDeleteRow key={id} open={swipeOpen} disabled={swipeDisabled} onRevealStart={onRevealStart}
              onActionThreshold={onActionThreshold} onRevealEnd={onRevealEnd} onRowTouchStart={onRowTouchStart}
              deleteLabel={deleteLabel} onDelete={onDelete}>
              <Card><SelectionRow label={name} onPress={onPress} disabled={swipeDisabled}
                onDelete={onDelete} deleteLabel={deleteLabel} /></Card>
            </SwipeDeleteRow>)}
        </View>
      </>}
      {customMessage && <CurrencyMessage message={customMessage} action={onRetryCustom ? 'Retry' : undefined} onPress={onRetryCustom} />}
    </SettingsScaffold>
  );
}
