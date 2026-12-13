import type { PropsWithChildren } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Text as SvgText } from 'react-native-svg';
import { Button } from '../../shared/ui/button';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { iconTokens, layout, radius, spacing, typographyTokens } from '../../shared/theme/tokens';
import { opacity, size } from '../../shared/theme/primitives';
import type { useDataManagement } from './use-data-management';

type Props = { management: ReturnType<typeof useDataManagement> };

/** Render-only body for the existing single shared BottomSheet. */
export function ImportFlowContent({ management: m }: Props) {
  const { colors, fontStyle } = useAppTheme();
  const body = [typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }];
  const heading = [typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }];
  const caption = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];

  if (m.importCommitting) return <View style={styles.center}>
    <ActivityIndicator size="large" color={colors.accent} />
    <Text accessibilityRole="header" style={[heading, styles.centerText]}>Importing verified accounts</Text>
  </View>;

  if (m.importResult) return <View style={styles.center}>
    {m.importResult === 'success' && <MaterialSymbol name="check" size={iconTokens.emptyState} color={colors.accent} />}
    <Text accessibilityRole="header" style={[heading, styles.centerText]}>
      {m.importResult === 'success' ? 'Import complete' : 'Import not confirmed'}
    </Text>
    {m.importResult === 'success' && <Text accessibilityLiveRegion="polite" style={[body, styles.centerText]}>{m.state.phase}</Text>}
  </View>;

  if (m.state.importPreview) return <>
    <Text style={body}>Review the verified records. Nothing has been added yet.</Text>
    <Card>
      <SelectionRow label="File format" value={m.state.importPreview.format.toUpperCase()} showChevron={false} />
      <SelectionRow label="Accounts to add" value={String(m.state.importPreview.accounts)} separator showChevron={false} />
      {m.state.importPreview.items.map((item, index) => <SelectionRow key={index}
        label={item.name} value={item.amount + ' ' + item.currency} separator showChevron={false} />)}
      <SelectionRow label="Duplicates to skip" value={String(m.state.importPreview.duplicates)} separator showChevron={false} />
    </Card>
    <Text style={caption}>Import adds supported accounts; it never replaces existing accounts.</Text>
    <Card><SelectionRow label="Choose another file" onPress={m.backImport} disabled={!m.canOpen}
      leading={<MaterialSymbol name="download_file" size={iconTokens.settingsRow} color={colors.textPrimary} />} /></Card>
  </>;

  return <>
    <ImportHero />
    <View style={styles.guide}>
      <Text accessibilityRole="header" style={[typographyTokens.sheetTitle, fontStyle('600'), { color: colors.textPrimary }]}>Preparing your file for import</Text>
      <Text style={[body, { color: colors.textSecondary }]}>Before importing, make sure your file follows the TK Money v2 format and contains supported Cash accounts and opening balances.</Text>
      <Text style={caption}>CSV, JSON and compatible TK Money v2 Excel (.xlsx) files are accepted. Ordinary transaction history is not supported yet.</Text>
      <Pressable accessibilityRole="link" accessibilityLabel="Download sample CSV"
        accessibilityHint="Save a synthetic INR example file to a folder of your choice"
        accessibilityState={{ disabled: !m.canOpen }} disabled={!m.canOpen} onPress={m.downloadImportSample}
        style={({ pressed }) => [styles.sampleLink, (pressed || !m.canOpen) && styles.dim]}>
        <Text style={[heading, styles.underline]}>Download a sample CSV file.</Text>
      </Pressable>
      {m.importSampleSaved && <Text accessibilityLiveRegion="polite" style={caption}>Sample CSV saved. No personal financial data exported.</Text>}
      <Button label={m.importRequirements ? 'Hide details' : 'See more details'} accessibilityLabel={m.importRequirements ? 'Hide file format & requirements' : 'See more details: File format & requirements'}
        variant="outline" tone="neutral" width="full" onPress={m.toggleImportRequirements} disabled={!m.canOpen} />
      {m.importRequirements && <Card>
        <View style={styles.requirements}>
          <Text style={heading}>File format & requirements</Text>
          <Text style={caption}>Keep the original v2 field names and encoding. Active Cash accounts only: zero balance or exactly one opening entry.</Text>
          <Text style={caption}>Up to 100 accounts, 200 records and 4 MB per file. Currency must already be enabled. The sample uses INR.</Text>
          <Text style={caption}>Ordinary transaction history, bank statements and other account types are not supported yet.</Text>
        </View>
      </Card>}
    </View>
  </>;
}

/** Original, theme-aware diagram; no external asset or real financial records. */
function ImportHero() {
  const { colors, fontStyle } = useAppTheme();
  return <Card>
    <View style={styles.hero}>
      <View style={styles.illustration} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width="100%" height="100%" viewBox="0 0 160 112">
          <Path d="M38 23 C69 23 58 49 88 49 M38 57 C63 57 68 56 88 56 M38 91 C66 91 63 65 88 65" fill="none" stroke={colors.textSecondary} strokeDasharray="3 4" />
          <Path d="M5 8 H32 L40 16 V36 H5 Z M5 42 H32 L40 50 V70 H5 Z M5 76 H32 L40 84 V104 H5 Z" fill={colors.canvas} stroke={colors.surfaceBorder} />
          <Path d="M32 8 V16 H40 M32 42 V50 H40 M32 76 V84 H40" fill="none" stroke={colors.textSecondary} />
          <SvgText x="22" y="27" textAnchor="middle" fontSize={typographyTokens.caption.fontSize} fill={colors.textPrimary}>CSV</SvgText>
          <SvgText x="22" y="61" textAnchor="middle" fontSize={typographyTokens.caption.fontSize} fill={colors.textPrimary}>XLSX</SvgText>
          <SvgText x="22" y="95" textAnchor="middle" fontSize={typographyTokens.caption.fontSize} fill={colors.textPrimary}>JSON</SvgText>
          <Path d="M99 4 H142 Q151 4 151 13 V99 Q151 108 142 108 H99 Q90 108 90 99 V13 Q90 4 99 4 Z" fill={colors.canvas} stroke={colors.textSecondary} strokeWidth="1.5" />
          <Path d="M112 11 H129 M99 25 H141 M112 91 H140 M112 76 H140 M112 61 H140 M112 46 H140" fill="none" stroke={colors.textSecondary} strokeLinecap="round" />
          <Path d="M99 43 L102 46 L107 40 M99 58 L102 61 L107 55 M99 73 L102 76 L107 70 M99 88 L102 91 L107 85" fill="none" stroke={colors.accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
      <View style={styles.heroCopy}>
        <Text style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>Import your data to</Text>
        <Text accessibilityRole="header" style={[typographyTokens.compactBalance, fontStyle('700'), { color: colors.textPrimary }]}>TK Money</Text>
      </View>
    </View>
  </Card>;
}

/** Sticky preparation footer. The button is supplied by the existing sheet. */
export function ImportFilePanel({ children }: PropsWithChildren) {
  const { colors, fontStyle } = useAppTheme();
  return <Card>
    <View style={styles.panelOuter}>
      <View style={[styles.filePanel, { borderColor: colors.surfaceBorder }]}>
        <View style={styles.filePrompt}>
          <MaterialSymbol name="download_file" size={iconTokens.emptyState} color={colors.textSecondary} />
          <View style={styles.fileCopy}>
            <Text style={[typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }]}>Select a file to import</Text>
            <Text style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>CSV, Excel (.xlsx), JSON</Text>
          </View>
        </View>
        {children}
        <Text style={[typographyTokens.caption, fontStyle('400'), styles.centerText, { color: colors.textSecondary }]}>Review your records before importing.</Text>
      </View>
    </View>
  </Card>;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: spacing.md },
  centerText: { textAlign: 'center' },
  guide: { gap: spacing.md, paddingVertical: spacing.sm },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg, paddingHorizontal: layout.cardHorizontalPadding },
  illustration: { width: '46%', aspectRatio: 1.4, minHeight: size.dp88 },
  heroCopy: { flex: 1, minWidth: 0, gap: spacing.sm },
  sampleLink: { alignSelf: 'flex-start', minHeight: size.dp48, justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
  dim: { opacity: opacity.opacity65 },
  requirements: { gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: layout.cardHorizontalPadding },
  panelOuter: { padding: spacing.sm },
  filePanel: { borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', borderRadius: radius.xl, padding: spacing.md, gap: spacing.md, alignItems: 'center' },
  filePrompt: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  fileCopy: { flexShrink: 1, minWidth: 0, gap: spacing.sm },
});
