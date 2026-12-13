import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { iconTokens, layout, spacing, typographyTokens } from '../../shared/theme/tokens';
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
    <Card>
      <View style={styles.hero}>
        <MaterialSymbol name="download_file" size={iconTokens.backupSummary} color={colors.accent} />
        <Text accessibilityRole="header" style={[heading, styles.centerText]}>Bring your data to TK Money</Text>
        <Text style={[caption, styles.centerText]}>Add supported Cash accounts and opening balances in a few simple steps.</Text>
      </View>
    </Card>
    <Text accessibilityRole="header" style={heading}>Preparing your file</Text>
    <Text style={caption}>Use a TK Money v2 records file. Download the sample to see the required format.</Text>
    <Card>
      <SelectionRow label="Download sample CSV" subtitle="Synthetic example · INR · zero opening balance"
        onPress={m.downloadImportSample} disabled={!m.canOpen}
        leading={<MaterialSymbol name="download_file" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
      <SelectionRow label="File format & requirements" separator dropdown expanded={m.importRequirements}
        onPress={m.toggleImportRequirements} disabled={!m.canOpen} />
      {m.importRequirements && <View style={styles.requirements}>
        <Text style={caption}>CSV, JSON and supported TK Money v2 XLSX files only. Keep the original v2 field names and encoding.</Text>
        <Text style={caption}>Active Cash accounts only; zero balance or exactly one opening entry. Up to 100 accounts, 200 records and 4 MB per file. Currency must already be enabled. The sample uses INR.</Text>
        <Text style={caption}>Ordinary transaction history, bank statements and other account types are not supported yet.</Text>
      </View>}
    </Card>
    {m.importSampleSaved && <Text accessibilityLiveRegion="polite" style={caption}>Sample CSV saved. No personal financial data exported.</Text>}
    <Card border="outline">
      <View style={styles.hero}>
        <MaterialSymbol name="upload_file" size={iconTokens.emptyState} color={colors.textSecondary} />
        <Text style={heading}>Select a file to import</Text>
        <Text style={[caption, styles.centerText]}>CSV, Excel (.xlsx), JSON</Text>
      </View>
    </Card>
    <Text style={[caption, styles.centerText]}>Review your records before importing. Existing accounts are not replaced.</Text>
  </>;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: spacing.md },
  centerText: { textAlign: 'center' },
  hero: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: layout.cardHorizontalPadding },
  requirements: { gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: layout.cardHorizontalPadding },
});
