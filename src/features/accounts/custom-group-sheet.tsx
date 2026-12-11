import { Text } from 'react-native';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { MAX_CUSTOM_GROUP_NAME_LENGTH } from '../../shared/account-groups/custom-account-groups';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/button';
import { InputField } from '../../shared/ui/input-field';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import type { useAccountGroups } from './use-account-groups';

type Sheet = ReturnType<typeof useAccountGroups>['sheet'];

export function CustomGroupSheet({ sheet }: { sheet: Sheet }) {
  const { colors, fontStyle } = useAppTheme();
  const reduceMotion = useReduceMotion();
  const disabled = !sheet || sheet.isSaving;
  const deleting = sheet?.kind === 'delete';

  return <BottomSheet visible={sheet !== null} contentMounted={sheet !== null}
    title={sheet?.title ?? ''} backdropLabel="Dismiss account group editor"
    dismissLabel="Cancel" dismissDisabled={disabled} onDismiss={sheet?.onDismiss} onPressDismiss={sheet?.onPressDismiss}
    reduceMotion={reduceMotion} keyboardAvoiding headerGap="compact" contentGap="roomy" actionPresentation="ghost"
    footer={sheet && <Button label={deleting ? 'Delete' : 'Save'}
            accessibilityLabel={deleting ? 'Confirm delete custom group' : 'Save custom group'}
            variant="filled" tone={deleting ? 'destructive' : 'accent'} size="md" width="full"
            disabled={disabled} loading={sheet.isSaving} loadingLabel="Saving…" onPress={sheet.onSave} />}>
    {sheet && <>
      {deleting ? <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>
        Delete the custom label "{sheet.name}"? This does not delete any financial accounts.
      </Text> : <>
        <InputField key={sheet.key} accessibilityLabel="Group Name" disabled={disabled} variant="outline" padding="inset"
          value={sheet.name} onChangeText={sheet.onName} autoCapitalize="words" autoCorrect={false} multiline={false}
          maxLength={MAX_CUSTOM_GROUP_NAME_LENGTH} placeholder="Group Name" />
        <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>
          Custom groups are display labels only, not financial account types.
        </Text>
      </>}
          {sheet.error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
            style={[typographyTokens.secondary, fontStyle('400'), { color: colors.destructive }]}>{sheet.error}</Text>}

    </>}
  </BottomSheet>;
}
