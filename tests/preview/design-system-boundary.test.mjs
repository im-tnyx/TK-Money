import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const root = process.cwd();
const slash = file => file.split(path.sep).join('/');
const walk = directory => readdirSync(path.join(root, directory), { withFileTypes: true }).flatMap(entry => {
  const file = slash(path.join(directory, entry.name));
  return entry.isDirectory() ? walk(file) : [file];
});
const visualNumber = /^(?:padding(?:Horizontal|Vertical|Top|Bottom|Left|Right|Start|End)?|margin(?:Horizontal|Vertical|Top|Bottom|Left|Right|Start|End)?|gap|rowGap|columnGap|border(?:TopLeft|TopRight|BottomLeft|BottomRight|TopStart|TopEnd|BottomStart|BottomEnd)?Radius|border(?:Top|Bottom|Left|Right|Start|End)?Width|(?:min|max)?(?:Width|Height)|width|height|fontSize|lineHeight|letterSpacing|opacity|iconSize|top|bottom|left|right|start|end)$/;
const colorProperty = /^(?:color|backgroundColor|border(?:Top|Bottom|Left|Right|Start|End)?Color|shadowColor|tintColor|fill|stroke|placeholderTextColor|selectionColor|cursorColor)$/;
const literalColor = /^(?:#[\da-f]{3,8}|(?:rgba?|hsla?)\([^)]*\)|white|black|red|green|blue|gray|grey|yellow|orange|purple|pink|cyan|magenta|navy|teal|lime|silver|maroon|olive|aqua|fuchsia)$/i;

// These two existing route shells still own focused Android target integration.
// New feature code must use shared UI; do not broaden these explicit exceptions.
const backdropTargetOwners = new Set(['src/features/accounts/add-account-screen.tsx', 'src/features/settings/settings-scaffold.tsx']);
// Specialized option/selection controls, not standalone containers. Planned for shared option-row consolidation.
const directSurfaceOwners = new Set([
  'src/features/accounts/account-group-picker.tsx',
  'src/features/accounts/calendar-date-choices.tsx',
  'src/features/currency/currency-option-sheet.tsx',
  'src/features/settings/appearance-options.tsx',
]);
const nativeOwners = {
  Modal: 'src/shared/ui/bottom-sheet.tsx',
  TextInput: 'src/shared/ui/input-field.tsx',
  BlurView: 'src/shared/ui/surface-background.tsx',
};
function numeric(node) {
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(node.operand)) return -Number(node.operand.text);
  return null;
}
function inspect(file, source) {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const violations = [];
  const report = (node, message) => violations.push((ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1) + ': ' + message);
  const feature = file.startsWith('src/features/') || file.startsWith('src/app/');
  const checkValue = (name, value, node, jsx = false) => {
    if (!value) return;
    const number = numeric(value);
    if ((visualNumber.test(name) || (jsx && name === 'size')) && number !== null && number !== 0 && !(name === 'opacity' && number === 1)) {
      report(node, name + ' must use a shared role or exact primitive, not ' + number);
    }
    if (colorProperty.test(name) && ts.isStringLiteralLike(value) && literalColor.test(value.text)) {
      report(node, name + ' must use a resolved semantic color, not ' + value.text);
    }
  };
  function visit(node) {
    if (ts.isPropertyAssignment(node)) {
      const name = ts.isIdentifier(node.name) || ts.isStringLiteralLike(node.name) ? node.name.text : '';
      checkValue(name, node.initializer, node);
    }
    if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name)) {
      const value = node.initializer && ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer;
      checkValue(node.name.text, value, node, true);
    }
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const module = node.moduleSpecifier.text;
      const bindings = node.importClause?.namedBindings;
      if (bindings && ts.isNamedImports(bindings)) {
        for (const item of bindings.elements) {
          if (item.isTypeOnly || node.importClause?.isTypeOnly) continue;
          const name = (item.propertyName ?? item.name).text;
          if ((module === 'react-native' || module === 'expo-blur') && name in nativeOwners && nativeOwners[name] !== file) report(item, 'use shared owner of ' + name + ': ' + nativeOwners[name]);
          if (module === 'expo-blur' && name === 'BlurTargetView' && !backdropTargetOwners.has(file)) report(item, 'native backdrop target belongs to the governed scene shell');
          if (feature && name === 'SurfaceBackground' && !directSurfaceOwners.has(file)) report(item, 'use a shared Card, BottomSheet or PopupMenu instead of composing material locally');
        }
      }
      if (feature && /\/theme\/tokens\//.test(module)) report(node, 'import public theme token entry points');
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return violations;
}

test('routes, feature views and shared UI have no direct nonzero visual size or literal color overrides', () => {
  const files = ['src/app', 'src/features', 'src/shared/ui'].flatMap(walk).filter(file => file.endsWith('.tsx'));
  assert.ok(files.length > 40);
  const violations = files.flatMap(file => inspect(file, readFileSync(path.join(root, file), 'utf8')).map(message => file + ':' + message));
  assert.deepEqual(violations, []);
});

test('design-system guard catches common duplicate native owners and raw styles, while accepting layout structure and semantic tokens', () => {
  const bad = inspect('src/features/example.tsx', "import { Modal, TextInput as Input } from 'react-native'; import { SurfaceBackground } from '../../shared/ui/surface-background'; const style = { padding: 16, borderRadius: 24, color: '#fff', opacity: 0.5 }; const view = <Icon size={20} color='red' />;");
  assert.equal(bad.length, 9);
  const good = inspect('src/features/example.tsx', "const style = { padding: spacing.lg, borderRadius: radius.xl, color: colors.textPrimary, opacity: 1, flex: 1, top: 0, width: '100%' }; const view = <Card><Icon size={iconTokens.settingsRow} color={colors.accent}/></Card>;");
  assert.deepEqual(good, []);
});
