import { useReduceMotion } from '../../platform/use-reduce-motion';
import { FontRecoveryTypography } from '../../shared/theme/theme-provider';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { AppearanceOptionsContainer } from './appearance-options-container';
import type { useAppSettings } from './use-app-settings';

export function AppearanceSheet({ group, isSaving, onDismiss, onPressDismiss }: ReturnType<typeof useAppSettings>['sheetProps']) {
  const reduceMotion = useReduceMotion();
  const title = group === 'theme' ? 'Theme' : group === 'surface' ? 'Surface style' : group === 'font' ? 'Font' : 'Accent color';

  return <FontRecoveryTypography active={group === 'font'}><BottomSheet visible={group !== null} title={title} backdropLabel="Close appearance options"
    dismissDisabled={isSaving} onDismiss={onDismiss} onPressDismiss={onPressDismiss}
    reduceMotion={reduceMotion} contentGap="none" actionPresentation="right-text">
    {group && <AppearanceOptionsContainer key={group} group={group} />}
  </BottomSheet></FontRecoveryTypography>;
}
