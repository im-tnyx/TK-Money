import assert from 'node:assert/strict';
import test from 'node:test';

import { size, opacity } from '../../src/shared/theme/primitives';
import { palette, accentPalette } from '../../src/shared/theme/palette';
import { themeColors, resolveThemeColors, spacing, radius, layout, selectionBorder, iconTokens, resolveSheetHorizontalPadding, buttonTokens, inputTokens, toggleTokens, sheetTokens, accountFormTokens, currencySelectorTokens, surfaceShape, cardTokens, popupTokens, surfaceMaterialTokens, topBar, bottomNavigation, settingsRow, selectionRowTokens, swipeAction, typographyTokens, transactionHistoryTokens, accountListTokens } from '../../src/shared/theme/tokens';
import * as physical from '../../src/shared/theme/tokens/primitive/values';
import * as foundationPalette from '../../src/shared/theme/tokens/foundation/palette';
import * as geometry from '../../src/shared/theme/tokens/foundation/geometry';
import * as semantic from '../../src/shared/theme/tokens/semantic/colors';
import * as button from '../../src/shared/theme/tokens/components/button';
import * as input from '../../src/shared/theme/tokens/components/input';
import * as toggle from '../../src/shared/theme/tokens/components/toggle';
import * as sheet from '../../src/shared/theme/tokens/components/sheet';
import * as accountForm from '../../src/shared/theme/tokens/components/account-form';
import * as surface from '../../src/shared/theme/tokens/components/surface';
import * as navigation from '../../src/shared/theme/tokens/components/navigation';
import * as settings from '../../src/shared/theme/tokens/components/settings';
import { accountListTokens as accountListGeometry } from '../../src/shared/theme/tokens/components/account-list';
import { transactionHistoryTokens as historyTokens } from '../../src/shared/theme/tokens/components/transaction-history';
import * as typography from '../../src/shared/theme/tokens/typography/roles';

test('public theme entry points expose the same canonical declarations', () => {
  assert.equal(size, physical.size);
  assert.ok(Object.values(size).every(Number.isInteger));
  assert.equal(size.dp18, 18);
  assert.equal(opacity, physical.opacity);
  assert.equal(palette, foundationPalette.palette);
  assert.equal(accentPalette, foundationPalette.accentPalette);
  assert.equal(themeColors, semantic.themeColors);
  assert.equal(resolveThemeColors, semantic.resolveThemeColors);
  assert.equal(spacing, geometry.spacing);
  assert.equal(radius, geometry.radius);
  assert.equal(layout, geometry.layout);
  assert.equal(selectionBorder, geometry.selectionBorder);
  assert.equal(iconTokens, geometry.iconTokens);
  assert.deepEqual(selectionBorder, { unselected: 0.5, selected: 1 });
  assert.deepEqual(iconTokens, { settingsRow: 24, sheetRadio: 22, swatchCheck: 16, emptyState: 48, backupSummary: 64 });
  assert.equal(resolveSheetHorizontalPadding, geometry.resolveSheetHorizontalPadding);
  assert.equal(buttonTokens, button.buttonTokens);
  assert.equal(inputTokens, input.inputTokens);
  assert.equal(toggleTokens, toggle.toggleTokens);
  assert.equal(sheetTokens, sheet.sheetTokens);
  assert.equal(accountFormTokens, accountForm.accountFormTokens);
  assert.equal(currencySelectorTokens, accountForm.currencySelectorTokens);
  assert.equal(surfaceShape, surface.surfaceShape);
  assert.equal(cardTokens, surface.cardTokens);
  assert.equal(topBar, navigation.topBar);
  assert.equal(bottomNavigation, navigation.bottomNavigation);
  assert.equal(settingsRow, settings.settingsRow);
  assert.equal(selectionRowTokens, settings.selectionRowTokens);
  assert.equal(swipeAction, settings.swipeAction);
  assert.equal(typographyTokens, typography.typographyTokens);
});

test('light and dark semantic color contract preserves existing values, deposit and utilisation roles', () => {
  assert.deepEqual(themeColors.light, {
    canvas: '#F5FAF7', surface: '#E7F0EA', surfaceGlass: 'rgba(224, 241, 250, 0.06)',
    surfaceGlassFallback: 'rgba(240, 247, 250, 0.54)', surfaceLiquidSheet: 'rgba(240, 247, 250, 0.88)',
    surfaceGlassCard: 'rgba(224, 241, 250, 0.14)', surfaceLiquidBorder: 'rgba(70, 85, 95, 0.16)',
    sheetBackdropSolid: 'rgba(0, 0, 0, 0.4)', sheetBackdropLiquid: 'rgba(0, 0, 0, 0.22)',
    toggleThumbOn: '#FFFFFF', toggleThumbOff: '#14362A', surfaceBorder: '#96AC9F',
    backButtonBorder: 'rgba(20, 54, 42, 0.12)', textPrimary: '#14362A', textSecondary: '#456155',
    transactionDeposit: '#174F89', loanPrincipalProgress: '#1B553C', creditUtilisationOnTrack: '#1B553C', creditUtilisationUtilised: '#8A5300',
    destructive: '#C62828', destructivePressed: '#A51F1F', destructiveSurface: 'rgba(198, 40, 40, 0.08)', onDestructive: '#FFFFFF',
  });
  assert.deepEqual(themeColors.dark, {
    canvas: '#0D1117', surface: '#1A222C', surfaceGlass: 'rgba(22, 41, 56, 0.04)',
    surfaceGlassFallback: 'rgba(35, 44, 54, 0.40)', surfaceLiquidSheet: 'rgba(20, 28, 38, 0.86)',
    surfaceGlassCard: 'rgba(22, 41, 56, 0.12)', surfaceLiquidBorder: 'rgba(160, 175, 190, 0.18)',
    sheetBackdropSolid: 'rgba(0, 0, 0, 0.4)', sheetBackdropLiquid: 'rgba(0, 0, 0, 0.22)',
    toggleThumbOn: '#0D1117', toggleThumbOff: '#FFFFFF', surfaceBorder: '#53687A',
    backButtonBorder: 'rgba(240, 246, 252, 0.14)', textPrimary: '#F0F6FC', textSecondary: '#ABB9C8',
    transactionDeposit: '#AACFFF', loanPrincipalProgress: '#9CDBBC', creditUtilisationOnTrack: '#9CDBBC', creditUtilisationUtilised: '#FFCA72',
    destructive: '#FF5C5C', destructivePressed: '#A51F1F', destructiveSurface: 'rgba(255, 92, 92, 0.12)', onDestructive: '#FFFFFF',
  });
  const accents = {
    green: ['#1B553C', '#9CDBBC'], blue: ['#174F89', '#AACFFF'],
    violet: ['#613A82', '#D9BBFF'], teal: ['#105457', '#85DCD7'],
    red: ['#C62828', '#FF5C5C'],
  } as const;
  for (const name of ['green', 'blue', 'violet', 'teal', 'red'] as const) {
    assert.deepEqual(resolveThemeColors('light', name), { ...themeColors.light, accent: accents[name][0] });
    assert.deepEqual(resolveThemeColors('dark', name), { ...themeColors.dark, accent: accents[name][1] });
  }
});

test('existing component and typography metrics retain their exact values', () => {
  assert.deepEqual(radius, { md: 12, xl: 24, full: 999 });
  assert.deepEqual(spacing, { sm: 8, md: 12, lg: 16 });
  assert.deepEqual(layout, { screenHorizontalPadding: 16, sheetHorizontalPadding: 16, cardHorizontalPadding: 16 });
  assert.deepEqual(surfaceShape, { cornerRadius: 24 });
  assert.deepEqual(bottomNavigation, { height: 50, iconSize: 24, labelMinimumFontScale: 0.75 });
  assert.deepEqual(topBar, { height: 50, backButtonSize: 36, backIconSize: 28, textActionSideWidth: 88, trailingIconActionSideWidth: 104, sidePadding: 16 });
  assert.deepEqual(swipeAction, { circleSize: 36, iconSize: 20, labelGap: 2, labelLineHeight: 14, cardGap: 8 });
  assert.deepEqual(typographyTokens.brandTitle, { fontSize: 32, fontWeight: '700', textAlign: 'center' });
  assert.deepEqual(typographyTokens.displayBalance, { fontSize: 32, fontWeight: '700', fontVariant: ['tabular-nums'] });
  assert.deepEqual(typographyTokens.compactBalance, { fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] });
  assert.deepEqual(typographyTokens.financialAmount, { fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] });
  assert.deepEqual(typographyTokens.sheetTitle, { fontSize: 18, fontWeight: '600' });
  assert.deepEqual(typographyTokens.sectionHeading, { fontSize: 14, fontWeight: '700' });
  assert.deepEqual(typographyTokens.body, { fontSize: 16, fontWeight: '400' });
  assert.deepEqual(typographyTokens.bodyEmphasis, { fontSize: 16, fontWeight: '600' });
  assert.deepEqual(typographyTokens.secondary, { fontSize: 14, fontWeight: '400' });
  assert.deepEqual(typographyTokens.caption, { fontSize: 12, fontWeight: '400' });
  assert.deepEqual(typographyTokens.button, { fontSize: 16, fontWeight: '600' });
  assert.deepEqual(typographyTokens.screenTitle('ios'), { fontSize: 17, fontWeight: '600' });
  assert.deepEqual(typographyTokens.screenTitle('android'), { fontSize: 20, fontWeight: '500' });
  assert.deepEqual(typographyTokens.navigationLabel, { fontSize: 11, lineHeight: 14, fontWeight: '200' });
  assert.deepEqual(typographyTokens.navigationLabelActive, { fontSize: 11, lineHeight: 14, fontWeight: '300' });
});

test('inline account currency choices preserve the amount editing width and circular touch geometry', () => {
  assert.equal(accountFormTokens.amountInputMinWidth, size.dp88);
  assert.equal(currencySelectorTokens.touchSize, size.dp44);
  assert.equal(currencySelectorTokens.iconSize, size.dp32);
  assert.equal(currencySelectorTokens.radius, radius.full);
  assert.equal(currencySelectorTokens.gap, 0);
  assert.equal(currencySelectorTokens.touchSize - currencySelectorTokens.iconSize + currencySelectorTokens.gap, 12);
  assert.equal(3 * currencySelectorTokens.touchSize + 2 * currencySelectorTokens.gap, 132);
  assert.equal(accountFormTokens.paymentMode.listGap, 4);
  assert.equal(accountFormTokens.paymentMode.disclosureIconSize, size.dp32);
  assert.equal(accountFormTokens.paymentMode.disclosureGap, size.dp6);
});

test('account field icon, inset, height and display roles use the canonical scale', () => {
  assert.equal(accountFormTokens.leading.iconSize, size.dp20);
  assert.equal(accountFormTokens.date.gridGap, size.dp4);
  assert.equal(accountFormTokens.date.dayBorderWidth, selectionBorder.unselected);
  assert.equal(accountFormTokens.date.selectedDayBorderWidth, selectionBorder.selected);
  assert.equal(currencySelectorTokens.borderWidth, selectionBorder.unselected);
  assert.equal(currencySelectorTokens.selectedBorderWidth, selectionBorder.selected);
  assert.equal(accountFormTokens.date.dayMinWidth, size.dp36);
  assert.equal(accountFormTokens.date.dayMinHeight, size.dp40);
  assert.equal(accountFormTokens.touchSize, size.dp44);
  assert.equal(accountFormTokens.date.maxColumns, 8);
  assert.equal(accountFormTokens.date.periodColumns, 3);
  assert.equal(accountFormTokens.date.yearPageSize, 12);
  assert.equal(accountFormTokens.date.periodMinWidth, size.dp56);
  assert.equal(accountFormTokens.date.periodLabelWidthEm, 2.8);
  assert.equal(accountFormTokens.date.dayLabelWidthEm, 1.35);
  assert.equal(accountFormTokens.date.rowLabelHeightEm, 1.5);
  assert.equal(accountFormTokens.date.iconSize, size.dp20);
  assert.equal(accountFormTokens.date.arrowIconSize, size.dp24);
  assert.equal(accountFormTokens.date.arrowInset, size.dp2);
  assert.equal(accountFormTokens.date.swipeSettleMs, 200);
  assert.equal(accountFormTokens.date.swipeReturnMs, 160);
  assert.equal(accountFormTokens.date.navigationFlex, 1);
  assert.equal(accountFormTokens.date.navigationGap, size.dp4);
  assert.equal(accountFormTokens.date.modeVisualSize, size.dp32);
  assert.equal(accountFormTokens.date.modeRadius, radius.full);
  assert.ok(accountFormTokens.date.modeVisualSize < accountFormTokens.touchSize);
  assert.equal(accountFormTokens.touchSize, size.dp44);
  assert.equal(accountFormTokens.leading.slotWidth, size.dp24);
  assert.equal(accountFormTokens.leading.columnGap, spacing.lg);
  assert.equal(accountFormTokens.leading.labelInset, accountFormTokens.leading.slotWidth + accountFormTokens.leading.columnGap);
  assert.equal(accountFormTokens.rowMinHeight, inputTokens.plain.minHeight);
  assert.equal(accountFormTokens.rowMinHeight, inputTokens.outline.minHeight);
  assert.equal(accountFormTokens.fieldValueMinHeight, 56);
  assert.equal(accountFormTokens.captionMinHeight, 16);
  assert.equal(accountFormTokens.horizontalPadding, 16);
  assert.equal(accountFormTokens.topPadding, 8);
  assert.equal(accountFormTokens.verticalPadding, 16);
  assert.equal(accountFormTokens.sectionGap, 8);
  assert.deepEqual(accountFormTokens.calculatedValues, { rowGap: spacing.lg, trackHeight: size.dp3, trackRadius: radius.full });
  assert.ok(accountFormTokens.fieldValueMinHeight >= currencySelectorTokens.iconSize + currencySelectorTokens.labelGap + accountFormTokens.captionMinHeight);
  assert.equal(accountFormTokens.paymentMode.addButtonWidth, 68);
  assert.equal(accountFormTokens.paymentMode.menuVisualSize, 28);
  assert.equal(accountFormTokens.paymentMode.menuIconSize, 16);
  assert.equal(popupTokens.maxWidth, 144);
  assert.equal(popupTokens.anchorGap, 4);
  assert.equal(popupTokens.edgeGap, 8);
  assert.equal(popupTokens.paddingHorizontal, spacing.md);
  assert.equal(popupTokens.paddingVertical, spacing.sm);
  assert.equal(popupTokens.radius, surfaceShape.cornerRadius);
  assert.equal(popupTokens.actionMinHeight, 44);
  assert.deepEqual(surfaceMaterialTokens, { blurIntensity: 28, blurReductionFactor: 2 });
  assert.equal(accountFormTokens.touchSize, 44);
  assert.equal(inputTokens.displayName.fontSize, 24);
  assert.equal(inputTokens.displayAmount.fontSize, inputTokens.displayName.fontSize);
});

test('history density is token-owned and keeps settings geometry unchanged', () => {
  assert.equal(transactionHistoryTokens, historyTokens);
  assert.deepEqual(transactionHistoryTokens, {
    summary: { minHeight: 48, paddingVertical: 6, labelGap: 2 },
    accountCard: { columnGap: 4, trackHeight: 6, reminderMinHeight: 46 },
    header: { minHeight: 40, paddingVertical: 6, paddingHorizontal: 16, gap: 4 },
    cardBottomPadding: 4,
    leading: { size: 36, iconSize: 20, radius: 999 },
    row: { minHeight: 48, paddingVertical: 4, paddingHorizontal: 16 },
  });
  assert.equal(transactionHistoryTokens.header.paddingHorizontal, layout.cardHorizontalPadding);
  assert.equal(transactionHistoryTokens.row.paddingHorizontal, transactionHistoryTokens.header.paddingHorizontal);
  assert.equal(transactionHistoryTokens.row.paddingVertical + transactionHistoryTokens.cardBottomPadding, 8);
  assert.equal(transactionHistoryTokens.leading.radius, radius.full);
  assert.ok(transactionHistoryTokens.leading.radius >= transactionHistoryTokens.leading.size / 2);
  assert.ok(transactionHistoryTokens.leading.size + 2 * transactionHistoryTokens.row.paddingVertical <= transactionHistoryTokens.row.minHeight);
  assert.ok(transactionHistoryTokens.leading.iconSize < transactionHistoryTokens.leading.size);
  assert.ok(transactionHistoryTokens.accountCard.reminderMinHeight >= accountFormTokens.touchSize);
  assert.equal(settingsRow.minHeight, 56);
  assert.equal(settingsRow.paddingVertical, 14);
  assert.equal(settingsRow.compactPaddingVertical, 10);
  assert.equal(settingsRow.compactLabelGap, 2);
});

test('account list compact metrics have their own token owner', () => {
  assert.equal(accountListTokens, accountListGeometry);
  assert.deepEqual(accountListTokens, {
    header: { minHeight: 40, paddingVertical: 6 },
    row: { minHeight: 48, paddingVertical: 6 },
  });
  assert.equal(settingsRow.minHeight, 56);
  assert.equal(transactionHistoryTokens.row.paddingVertical, 4);
});
