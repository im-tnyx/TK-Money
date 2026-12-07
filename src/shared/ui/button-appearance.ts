import { palette } from '../theme/palette';
import { buttonTokens, type resolveThemeColors } from '../theme/tokens';

export type ButtonVariant = 'filled' | 'outline' | 'ghost';
export type ButtonTone = 'accent' | 'neutral' | 'destructive';
export type ButtonSize = keyof typeof buttonTokens.sizes;
export type ButtonWidth = 'auto' | 'full' | number;

type ButtonColors = Pick<ReturnType<typeof resolveThemeColors>, 'accent' | 'textPrimary' | 'destructive'>;

/** Red filled actions retain white text on the existing contrast-safe strong red.
 * Bright red remains the Dark-mode accent for unfilled controls.
 */
export function resolveButtonAppearance(colors: ButtonColors, isDark: boolean, variant: ButtonVariant, tone: ButtonTone) {
  const foreground = tone === 'neutral' ? colors.textPrimary : tone === 'destructive' ? colors.destructive : colors.accent;
  const darkRedFill = isDark && foreground === palette.redBright;
  return {
    foreground: variant === 'filled' ? isDark && !darkRedFill ? palette.midnight : palette.white : foreground,
    backgroundColor: variant === 'filled' ? darkRedFill ? palette.redStrong : foreground : 'transparent',
    borderColor: variant === 'outline' ? foreground : 'transparent',
    outlined: variant === 'outline',
  };
}

/** Numeric widths are in dp; never shrink the intrinsic minimum touch target. */
export function resolveButtonWidth(width: ButtonWidth, size: ButtonSize): number | '100%' | undefined {
  if (width === 'full') return '100%';
  if (typeof width === 'number' && Number.isFinite(width) && width > 0) {
    return Math.max(width, buttonTokens.sizes[size].touchHeight);
  }
  return undefined;
}

export function isButtonBlocked(disabled: boolean, loading: boolean): boolean {
  return disabled || loading;
}

type ToolbarButtonColors = ButtonColors & Pick<ReturnType<typeof resolveThemeColors>, 'backButtonBorder' | 'textSecondary' | 'surfaceLiquidBorder'>;

/** Preserve the toolbar surface and border independently of its foreground tone. */
export function resolveToolbarButtonAppearance(colors: ToolbarButtonColors, tone: ButtonTone, visibleDisabled: boolean, glass = false) {
  const foreground = visibleDisabled ? colors.textSecondary
    : tone === 'neutral' ? colors.textPrimary : tone === 'destructive' ? colors.destructive : colors.accent;
  return { foreground, backgroundColor: 'transparent', borderColor: glass ? colors.surfaceLiquidBorder : colors.backButtonBorder, outlined: true };
}

export function shouldMuteButton(pressed: boolean, blocked: boolean, visibleDisabled: boolean): boolean {
  return pressed || (blocked && !visibleDisabled);
}
