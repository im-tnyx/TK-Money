import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');

test('import opens the shared sheet without launching the native picker until a deliberate action', () => {
  const hook = read('src/features/settings/use-data-management.ts');
  const sheet = read('src/features/settings/data-management-sheet.tsx');
  const content = read('src/features/settings/import-flow-content.tsx');
  assert.match(hook, /openImport: \(\) => open\('import'\)/);
  assert.match(hook, /pickImportFile: \(\) => \{[\s\S]*?session\.prepareImport\(\)/);
  assert.equal((hook.match(/session\.prepareImport\(/g) ?? []).length, 1);
  assert.match(sheet, /label="Select File"[\s\S]*?onPress=\{m\.pickImportFile\}/);
  assert.equal((sheet.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.match(sheet, /<ImportFlowContent management=\{m\}/);
  assert.match(content, /Download sample CSV/);
  assert.match(content, /File format & requirements/);
  assert.match(content, /Choose another file/);
  assert.match(content, /Ordinary transaction history, bank statements and other account types are not supported yet/);
  assert.doesNotMatch(content, /useState\(|useEffect\(|prepareImport\(|confirmImport\(/);
});

test('import preparation follows the reference hierarchy inside the original sticky sheet footer', () => {
  const sheet = read('src/features/settings/data-management-sheet.tsx');
  const content = read('src/features/settings/import-flow-content.tsx');
  assert.match(content, /<ImportHero \/>[\s\S]*?Preparing your file for import[\s\S]*?Download a sample CSV file\.[\s\S]*?See more details/);
  assert.match(content, /textDecorationLine: 'underline'/);
  assert.match(content, /borderStyle: 'dashed'/);
  assert.match(sheet, /footer=\{m.dialog === 'import'[\s\S]*?<ImportFilePanel><Button label="Select File" tone="neutral"[\s\S]*?onPress=\{m.pickImportFile\}[\s\S]*?<\/ImportFilePanel>/);
  assert.match(content, /<Svg width="100%" height="100%"/);
});

test('import file panel keeps a clearly visible inset dashed outline and centered neutral action', () => {
  const sheet = read('src/features/settings/data-management-sheet.tsx');
  const content = read('src/features/settings/import-flow-content.tsx');
  assert.match(content, /panelOuter: \{ paddingHorizontal: layout.cardHorizontalPadding, paddingTop: spacing.lg \}/);
  assert.match(content, /filePanel: \{ alignSelf: 'stretch', borderWidth: size.dp1, borderStyle: 'dashed', borderRadius: radius.xl/);
  assert.match(content, /filePrompt: \{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center'/);
  assert.match(content, /\[styles.filePanel, \{ borderColor: colors.surfaceLiquidBorder \}\]/);
  assert.match(sheet, /<ImportFilePanel><Button label="Select File" tone="neutral" size="lg"[\s\S]*?width="auto" \/><\/ImportFilePanel>/);
});

test('only import preparation uses the flush bottom material with an inset dashed box', () => {
  const sheet = read('src/features/settings/data-management-sheet.tsx');
  const content = read('src/features/settings/import-flow-content.tsx');
  assert.match(sheet, /const importPreparation = m.dialog === 'import' && !m.importCommitting && !m.importResult && !m.state.importPreview/);
  assert.match(sheet, /footerPresentation=\{importPreparation \? 'edge-to-edge' : 'inset'\}/);
  const panel = content.slice(content.indexOf('export function ImportFilePanel'), content.indexOf('const styles ='));
  assert.match(panel, /return <View style=\{styles.panelOuter\}>/);
  assert.doesNotMatch(panel, /<Card\b|useSafeAreaInsets/);
});

test('import footer uses a two-line prompt that matches current account-only capability', () => {
  const content = read('src/features/settings/import-flow-content.tsx');
  const panel = content.slice(content.indexOf('export function ImportFilePanel'), content.indexOf('const styles ='));
  assert.match(panel, /typographyTokens.bodyEmphasis[\s\S]*?\{'Select a file\\nImport accounts'\}/);
  assert.doesNotMatch(panel, /CSV, Excel|import transactions/);
  assert.match(content, /CSV, JSON and compatible TK Money v2 Excel/);
});

test('import footer uses the owner-selected Material Symbols download glyph on the 48dp canvas', () => {
  const content = read('src/features/settings/import-flow-content.tsx');
  const symbols = read('src/shared/ui/material-symbol.tsx');
  const panel = content.slice(content.indexOf('export function ImportFilePanel'), content.indexOf('const styles ='));
  assert.match(panel, /<MaterialSymbol name="download" size=\{iconTokens.emptyState\} color=\{colors.textSecondary\} \/>/);
  assert.doesNotMatch(panel, /name="download_file"/);
  assert.match(symbols, /download: \{\s*weight: 400, viewBox: '0 -960 960 960',/);
});

test('expanded import requirements rely on shared scroll content spacing', () => {
  const content = read('src/features/settings/import-flow-content.tsx');
  assert.match(content, /guide: \{ gap: spacing.md, paddingTop: spacing.sm \}/);
  assert.match(content, /\{m.importRequirements && <Card>/);
  assert.match(content, /panelOuter: \{ paddingHorizontal: layout.cardHorizontalPadding, paddingTop: spacing.lg \}/);
  assert.match(content, /filePanel: \{ alignSelf: 'stretch', borderWidth: size.dp1, borderStyle: 'dashed', borderRadius: radius.xl, padding: spacing.lg/);
});

test('import footer halves prompt and action gaps without changing panel padding', () => {
  const content = read('src/features/settings/import-flow-content.tsx');
  assert.match(content, /filePanel: \{ alignSelf: 'stretch', borderWidth: size.dp1, borderStyle: 'dashed', borderRadius: radius.xl, padding: spacing.lg, gap: spacing.sm, alignItems: 'center' \}/);
  assert.match(content, /filePrompt: \{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: size.dp6 \}/);
});

test('both details states use one shared scrollable 16dp trailing inset after all content', () => {
  const content = read('src/features/settings/import-flow-content.tsx');
  const shell = read('src/shared/ui/bottom-sheet.tsx');
  assert.match(content, /<View style=\{styles.guide\}>/);
  assert.doesNotMatch(content, /collapsedGuide/);
  assert.match(content, /guide: \{ gap: spacing.md, paddingTop: spacing.sm \}/);
  assert.match(shell, /edgeFooter && styles.edgeScrollContent/);
  assert.match(shell, /edgeScrollContent: \{ paddingBottom: sheetTokens.bottomContentGap \}/);
  const edge = shell.slice(shell.indexOf('{edgeFooter ? <Animated.View'), shell.indexOf(': footer && <View style={[styles.footer'));
  assert.doesNotMatch(edge, /marginTop|paddingTop|footerGap|roomyFooterGap/);
});
