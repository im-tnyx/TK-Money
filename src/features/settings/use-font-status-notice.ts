import { useAppTheme } from '../../shared/theme/theme-provider';
import { appFontLabels } from './appearance-labels';

export function useFontStatusNotice() {
  const { requestedFont, resolvedFont, fontLoadStatus, fontLoadFailure, isSaving, retryFontLoad } = useAppTheme();
  // Routine background loads must not insert a row or change either layout.
  if (!fontLoadFailure) return null;
  const label = appFontLabels[requestedFont];
  const current = appFontLabels[resolvedFont];
  return {
    busy: fontLoadStatus === 'loading' || isSaving,
    message: fontLoadFailure === 'load'
      ? `${label} couldn’t load. Using ${current}. Tap to retry.`
      : `Couldn’t save ${label}. Using ${current}. Tap to retry.`,
    onRetry: retryFontLoad,
  };
}
