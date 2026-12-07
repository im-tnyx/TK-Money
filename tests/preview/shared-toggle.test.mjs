import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const read = (file) => readFileSync(file, 'utf8');
function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}

test('Haptic Feedback and disabled Auto Pay share one toggle renderer, without changing their owners', () => {
  const haptic = read('src/features/settings/app-settings-screen.tsx');
  const autoPay = read('src/features/accounts/credit-card-fields.tsx');
  const shared = read('src/shared/ui/toggle.tsx');
  assert.match(haptic, /<SelectionRow label="Haptic feedback" accessibilityRole="switch"[\s\S]*?checked=\{hapticsOn\} disabled=\{!hapticsReady \|\| hapticsSaving\}[\s\S]*?onPress=\{toggleHaptics\}[\s\S]*?trailing=\{<ToggleIndicator value=\{hapticsOn\} \/>\}/);
  assert.match(autoPay, /<Toggle value=\{false\} disabled accessibilityLabel="Auto Pay" accessibilityHint="Not available yet" \/>/);
  assert.doesNotMatch(haptic + autoPay, /toggleThumbOn|toggleThumbOff|toggleTrack|toggleThumb|ios_backgroundColor|trackColor=/);
  assert.match(shared, /<ToggleIndicator value=\{value\} \/>/);
  assert.match(shared, /const blocked = disabled \|\| !onValueChange/);
  assert.match(shared, /accessibilityState=\{\{ checked: value, disabled: blocked \}\} disabled=\{blocked\}/);
  assert.match(shared, /if \(!blocked\) onValueChange\?\.\(!value\)/);
  assert.match(shared, /pointerEvents="none" accessible=\{false\} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"/);
  assert.match(shared, /minWidth: toggleTokens\.touchSize, minHeight: toggleTokens\.touchSize/);
  assert.match(shared, /value \? colors\.accent : colors\.surfaceBorder/);
  assert.match(shared, /value \? colors\.toggleThumbOn : colors\.toggleThumbOff/);
  assert.match(shared, /resolveToggleThumbOffset\(value, I18nManager\.isRTL\)/);
  assert.match(shared, /\{value && <MaterialSymbol name="check" weight=\{300\} size=\{toggleTokens\.checkSize\} color=\{colors\.accent\} \/>\}/);
  assert.match(shared, /thumb: \{ width: toggleTokens\.thumbSize, height: toggleTokens\.thumbSize, borderRadius: toggleTokens\.thumbRadius,\s*alignItems: 'center', justifyContent: 'center'/);
  assert.doesNotMatch(shared, /\bPlatform\b|useState\(|useHapticFeedback|AsyncStorage|fetch\(/);
});

test('application source cannot bypass the shared toggle using a React Native Switch import', () => {
  for (const file of walk('src').filter((name) => /\.(tsx?|jsx?)$/.test(name))) {
    const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
    const nativeNamespaces = new Set();
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier) || statement.moduleSpecifier.text !== 'react-native') continue;
      const clause = statement.importClause;
      if (clause?.name) nativeNamespaces.add(clause.name.text);
      const bindings = clause?.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) nativeNamespaces.add(bindings.name.text);
      if (bindings && ts.isNamedImports(bindings)) {
        for (const binding of bindings.elements) {
          assert.notEqual((binding.propertyName ?? binding.name).text, 'Switch', file + ': use shared Toggle instead');
        }
      }
    }
    function visit(node) {
      if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && nativeNamespaces.has(node.expression.text)) {
        assert.notEqual(node.name.text, 'Switch', file + ': use shared Toggle instead');
      }
      if (ts.isElementAccessExpression(node) && ts.isIdentifier(node.expression) && nativeNamespaces.has(node.expression.text) && ts.isStringLiteral(node.argumentExpression)) {
        assert.notEqual(node.argumentExpression.text, 'Switch', file + ': use shared Toggle instead');
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
    if (file.startsWith('src' + path.sep + 'features' + path.sep)) {
      assert.doesNotMatch(read(file), /\b(?:toggleThumbOn|toggleThumbOff|toggleTrack|toggleThumb|resolveHapticToggleThumbOffset)\b/, file + ': toggle geometry/colors belong to shared UI');
    }
  }
});
