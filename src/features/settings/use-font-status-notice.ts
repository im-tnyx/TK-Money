import { useAppTheme } from '../../shared/theme/theme-provider';
import { appFontLabels } from './appearance-labels';

export function useFontStatusNotice() {
  const { font, fontLoadStatus, retryFontLoad } = useAppTheme();
  if (font === 'system' || fontLoadStatus === 'ready') return null;
  const label = appFontLabels[font];
  const loading = fontLoadStatus === 'loading';
  return {
    loading,
    message: loading
      ? `Loading ${label}. Showing System for now.`
      : `${label} couldn’t load. Showing System. Tap to retry.`,
    onRetry: retryFontLoad,
  };
}
