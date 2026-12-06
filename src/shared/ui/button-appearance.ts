import { palette } from '../theme/palette';
import type { resolveThemeColors } from '../theme/tokens';

export type ButtonVariant = 'filled' | 'outline' | 'ghost';
export type ButtonTone = 'accent' | 'neutral' | 'destructive';
export type ButtonSize = 'sm' | 'md' | 'lg';
export type ButtonWidth = 'auto' | 'full' | number;

export const buttonMetrics = {
  sm: { minHeight: 44, horizontalPadding: 12, iconSize: 16 },
  md: { minHeight: 48, horizontalPadding: 12, iconSize: 20 },
  lg: { minHeight: 56, horizontalPadding: 16, iconSize: 24 },
} as const;

type ButtonColors = Pick<ReturnType<typeof resolveThemeColors>, 'accent' | 'textPrimary' | 'destructive'>;

/** All current semantic fills are dark in Light mode and light in Dark mode.
 * Keep the foreground contrast independent of the selected accent.
 */
export function resolveButtonAppearance(colors: ButtonColors, isDark: boolean, variant: ButtonVariant, tone: ButtonTone) {
  const foreground = tone === 'neutral' ? colors.textPrimary : tone === 'destructive' ? colors.destructive : colors.accent;
  return {
    foreground: variant === 'filled' ? isDark ? palette.midnight : palette.white : foreground,
    backgroundColor: variant === 'filled' ? foreground : 'transparent',
    borderColor: variant === 'outline' ? foreground : 'transparent',
    outlined: variant === 'outline',
  };
}

/** Numeric widths are in dp; never shrink the intrinsic minimum touch target. */
export function resolveButtonWidth(width: ButtonWidth, size: ButtonSize): number | '100%' | undefined {
  if (width === 'full') return '100%';
  if (typeof width === 'number' && Number.isFinite(width) && width > 0) {
    return Math.max(width, buttonMetrics[size].minHeight);
  }
  return undefined;
}

export function isButtonBlocked(disabled: boolean, loading: boolean): boolean {
  return disabled || loading;
}
