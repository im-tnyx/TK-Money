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

// Runtime native hosts have one owner. Require explicit named value imports
// for these modules; namespace/default imports and re-exports conceal ownership.
const nativeOwners = {
  Modal: 'src/shared/ui/bottom-sheet.tsx',
  TextInput: 'src/shared/ui/input-field.tsx',
  BlurView: 'src/shared/ui/surface-background.tsx',
  BlurTargetView: 'src/shared/ui/screen-scaffold.tsx',
};
const nativeModules = new Set(['react-native', 'expo-blur']);
const surfaceModule = module => /(?:^|\/)surface-background(?:\.tsx?)?$/.test(module);
const tokenInternals = module => /\/theme\/tokens\//.test(module);

// These exact data declarations are not rendered style objects: one is a
// measured gesture interpolation curve; the other is original SVG bounds.
// Do not exempt their files, unrelated properties, or consumers.
const dataProperties = new Map([
  ['src/shared/ui/swipe-reveal.ts', { declaration: 'SWIPE_ACTION_REVEAL_STOPS', property: 'opacity' }],
  ['src/shared/ui/toolbar-optical-geometry.ts', { declaration: 'toolbarGlyphBounds', property: 'height' }],
]);
function isDataProperty(file, node, name) {
  const allowed = dataProperties.get(file);
  if (!allowed || name !== allowed.property) return false;
  for (let current = node.parent; current; current = current.parent) {
    if (ts.isVariableDeclaration(current)) {
      return ts.isIdentifier(current.name) && current.name.text === allowed.declaration;
    }
  }
  return false;
}

function unwrap(node) {
  while (node && (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) || ts.isTypeAssertionExpression(node) || ts.isNonNullExpression(node))) {
    node = node.expression;
  }
  return node;
}

function programFor(sources) {
  const options = { target: ts.ScriptTarget.Latest, jsx: ts.JsxEmit.Preserve,
    noResolve: true, noLib: true, types: [] };
  const host = ts.createCompilerHost(options);
  host.getSourceFile = file => {
    const source = sources.get(slash(file));
    return source === undefined ? undefined : ts.createSourceFile(file, source, options.target, true);
  };
  host.fileExists = file => sources.has(slash(file));
  host.readFile = file => sources.get(slash(file));
  return ts.createProgram([...sources.keys()], options, host);
}

function constInitializer(symbol, ast) {
  const declaration = symbol?.valueDeclaration;
  return declaration && declaration.getSourceFile() === ast &&
    ts.isVariableDeclaration(declaration) &&
    (declaration.parent.flags & ts.NodeFlags.Const) !== 0
    ? declaration.initializer : undefined;
}

const binaryOps = new Map([
  [ts.SyntaxKind.PlusToken, (a, b) => a + b],
  [ts.SyntaxKind.MinusToken, (a, b) => a - b],
  [ts.SyntaxKind.AsteriskToken, (a, b) => a * b],
  [ts.SyntaxKind.SlashToken, (a, b) => a / b],
  [ts.SyntaxKind.PercentToken, (a, b) => a % b],
  [ts.SyntaxKind.AsteriskAsteriskToken, (a, b) => a ** b],
]);
const mathOps = new Map([
  ['min', Math.min], ['max', Math.max], ['round', Math.round],
  ['floor', Math.floor], ['ceil', Math.ceil], ['abs', Math.abs],
]);
const branchOps = new Set([ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken]);
const unique = values => [...new Set(values)].slice(0, 32);

function inspect(file, ast, checker) {
  const violations = [];
  const report = (node, message) => violations.push((ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1) + ': ' + message);
  const feature = file.startsWith('src/features/') || file.startsWith('src/app/');

  // Bounded, source-local constant analysis. No evaluation of user code,
  // function bodies, imported token definitions, or measured runtime values.
  function localExpression(value, seen = new Set(), depth = 0) {
    const node = unwrap(value);
    if (!node || depth > 24 || seen.has(node)) return undefined;
    const next = new Set(seen).add(node);
    if (ts.isIdentifier(node)) {
      const initializer = constInitializer(checker.getSymbolAtLocation(node), ast);
      return initializer ? localExpression(initializer, next, depth + 1) : node;
    }
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const object = localExpression(node.expression, next, depth + 1);
      const key = ts.isPropertyAccessExpression(node) ? node.name.text
        : values(node.argumentExpression, next, depth + 1)[0];
      if (object && ts.isObjectLiteralExpression(object) && typeof key === 'string') {
        const property = [...object.properties].reverse().find(p => ts.isPropertyAssignment(p) && nameOf(p.name, next, depth + 1) === key);
        if (property && !object.properties.some(ts.isSpreadAssignment)) return localExpression(property.initializer, next, depth + 1);
      }
      if (object && ts.isArrayLiteralExpression(object) && typeof key === 'number' && Number.isInteger(key) && key >= 0 && key < object.elements.length && !object.elements.some(ts.isSpreadElement)) {
        return localExpression(object.elements[key], next, depth + 1);
      }
    }
    return node;
  }

  function values(value, seen = new Set(), depth = 0) {
    const node = localExpression(value, seen, depth);
    if (!node || depth > 24 || seen.has(node)) return [];
    const next = new Set(seen).add(node);
    const read = child => values(child, next, depth + 1);
    if (ts.isNumericLiteral(node)) return [Number(node.text)];
    if (ts.isStringLiteralLike(node)) return [node.text];
    if (ts.isPrefixUnaryExpression(node) && (node.operator === ts.SyntaxKind.MinusToken || node.operator === ts.SyntaxKind.PlusToken)) {
      return read(node.operand).filter(v => typeof v === 'number').map(v => node.operator === ts.SyntaxKind.MinusToken ? -v : v);
    }
    if (ts.isConditionalExpression(node)) return unique([...read(node.whenTrue), ...read(node.whenFalse)]);
    if (ts.isBinaryExpression(node)) {
      if (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) return read(node.right);
      const left = read(node.left);
      const right = read(node.right);
      if (branchOps.has(node.operatorToken.kind)) return unique([...left, ...right]);
      const operation = binaryOps.get(node.operatorToken.kind);
      if (operation) {
        return unique(left.flatMap(a => right.filter(b => node.operatorToken.kind === ts.SyntaxKind.PlusToken ||
          (typeof a === 'number' && typeof b === 'number')).map(b => operation(a, b))));
      }
    }
    if (ts.isTemplateExpression(node)) {
      let result = [node.head.text];
      for (const span of node.templateSpans) {
        result = unique(result.flatMap(prefix => read(span.expression).map(v => prefix + v + span.literal.text)));
      }
      return result;
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) && node.expression.expression.text === 'Math' &&
      !checker.getSymbolAtLocation(node.expression.expression)) {
      const operation = mathOps.get(node.expression.name.text);
      const args = node.arguments.map(read);
      if (operation && args.every(a => a.length === 1 && typeof a[0] === 'number')) return [operation(...args.map(a => a[0]))];
    }
    return [];
  }

  function nameOf(name, seen = new Set(), depth = 0) {
    if (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) return name.text;
    if (ts.isComputedPropertyName(name)) {
      const keys = values(name.expression, seen, depth + 1);
      return keys.length === 1 && typeof keys[0] === 'string' ? keys[0] : '';
    }
    return '';
  }

  function checkValue(name, value, node, jsx = false) {
    if (!value || isDataProperty(file, node, name)) return;
    const numberProperty = visualNumber.test(name) || (jsx && name === 'size');
    if (!numberProperty && !colorProperty.test(name)) return;
    for (const literal of unique(values(value))) {
      if (numberProperty && typeof literal === 'number' && literal !== 0 && !(name === 'opacity' && literal === 1)) {
        report(node, name + ' must use a shared role or exact primitive, not ' + literal);
      }
      if (colorProperty.test(name) && typeof literal === 'string' && literalColor.test(literal.trim())) {
        report(node, name + ' must use a resolved semantic color, not ' + literal);
      }
    }
  }

  function checkMember(module, name, node) {
    if (nativeModules.has(module) && name in nativeOwners && nativeOwners[name] !== file) {
      report(node, 'use shared owner of ' + name + ': ' + nativeOwners[name]);
    }
    if (feature && name === 'SurfaceBackground') {
      report(node, 'use a shared Card, BottomSheet, PopupMenu, OptionRow or SelectionModeSurface instead of composing material locally');
    }
  }
  const governedModule = module => nativeModules.has(module) || (feature && surfaceModule(module));

  function visit(node) {
    if (ts.isPropertyAssignment(node)) checkValue(nameOf(node.name), node.initializer, node);
    if (ts.isShorthandPropertyAssignment(node)) {
      const initializer = constInitializer(checker.getShorthandAssignmentValueSymbol(node), ast);
      checkValue(node.name.text, initializer, node);
    }
    if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name)) {
      const value = node.initializer && ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer;
      checkValue(node.name.text, value, node, true);
    }
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const module = node.moduleSpecifier.text;
      const clause = node.importClause;
      if (clause && !clause.isTypeOnly) {
        const bindings = clause.namedBindings;
        if (governedModule(module) && (clause.name || (bindings && ts.isNamespaceImport(bindings)))) {
          report(node, 'use explicit named value imports for governed UI modules: ' + module);
        }
        if (bindings && ts.isNamedImports(bindings)) {
          for (const item of bindings.elements) {
            if (!item.isTypeOnly) checkMember(module, (item.propertyName ?? item.name).text, item);
          }
        }
      }
      if (feature && tokenInternals(module)) report(node, 'import public theme token entry points');
    }
    if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const module = node.moduleSpecifier.text;
      const clause = node.exportClause;
      if (governedModule(module) && (!clause || ts.isNamespaceExport(clause))) {
        report(node, 'do not re-export governed UI modules through a wildcard or namespace');
      }
      if (clause && ts.isNamedExports(clause)) {
        for (const item of clause.elements) {
          if (!item.isTypeOnly) checkMember(module, (item.propertyName ?? item.name).text, item);
        }
      }
      if (feature && tokenInternals(module)) report(node, 'import public theme token entry points');
    }
    if (ts.isCallExpression(node) && node.arguments.length > 0 &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      for (const module of values(node.arguments[0])) {
        if (typeof module === 'string' && governedModule(module)) report(node, 'use explicit named value imports for governed UI modules: ' + module);
        if (typeof module === 'string' && feature && tokenInternals(module)) report(node, 'import public theme token entry points');
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return violations;
}

function inspectSources(sources) {
  const program = programFor(sources);
  const checker = program.getTypeChecker();
  return [...sources.keys()].flatMap(file => inspect(file, program.getSourceFile(file), checker).map(message => file + ':' + message));
}
const fixture = (file, source) => inspectSources(new Map([[file, source]]));

test('routes, feature and shared UI TS/TSX follow visual token and native host boundaries', () => {
  const files = ['src/app', 'src/features', 'src/shared/ui'].flatMap(walk).filter(file => /\.tsx?$/.test(file) && !file.endsWith('.d.ts'));
  assert.ok(files.some(file => file.endsWith('.ts')) && files.some(file => file.endsWith('.tsx')));
  assert.ok(files.length > 40);
  assert.deepEqual(inspectSources(new Map(files.map(file => [file, readFileSync(path.join(root, file), 'utf8')]))), []);
});

test('guard retains direct numeric/color and named native ownership checks', () => {
  const bad = fixture('src/features/example.tsx', "import { Modal, TextInput as Input } from 'react-native'; import { SurfaceBackground } from '../../shared/ui/surface-background'; const style = { padding: 16, borderRadius: 24, color: '#fff', opacity: 0.5 }; const view = <Icon size={20} color='red' />;");
  assert.equal(bad.length, 9);
  assert.deepEqual(fixture('src/features/example.tsx', "const style = { padding: spacing.lg, borderRadius: radius.xl, color: colors.textPrimary, opacity: 1, flex: 1, top: 0, width: '100%' }; const view = <Card><Icon size={iconTokens.settingsRow} color={colors.accent}/></Card>;"), []);
});

test('guard detects local const chains, computed values, shorthand and alternate static branches in .ts and .tsx', () => {
  const sample = [
    "const raw = 8; const alias = raw; const color = '#' + 'fff';",
    "const padding = alias * 2; const metrics = { amount: 12 } as const;",
    "const key = 'borderRadius'; const dims = [24] as const;",
    "const style = { padding, color, [key]: dims[0], gap: metrics.amount,",
    "  width: flag ? tokens.width : Math.max(18, 20), opacity: 1 / 2 };",
  ].join('\n');
  for (const file of ['src/features/example.ts', 'src/shared/ui/example.tsx']) {
    const result = fixture(file, sample);
    assert.equal(result.length, 6, result.join('\n'));
    for (const property of ['padding', 'color', 'borderRadius', 'gap', 'width', 'opacity']) assert.ok(result.some(line => line.includes(property + ' must use')));
  }
  assert.equal(fixture('src/features/example.tsx', "const amount = 20; const color = 'red'; const view = <Icon size={amount} color={color}/>;").length, 2);
  assert.deepEqual(fixture('src/features/example.ts', "const padding = tokens.gutter; function measure(padding: number) { return { padding }; } const ok = { padding, height: measured * 2, width: '100%', opacity: disabled ? tokens.dim : 1, top: 0 };"), []);
});

test('guard rejects namespace/default and wildcard native ownership bypasses while allowing type-only imports', () => {
  const bad = fixture('src/features/example.tsx', [
    "import * as RN from 'react-native';",
    "import Blur from 'expo-blur';",
    "import * as Surface from '../../shared/ui/surface-background';",
    "export * from 'react-native';",
    "export { BlurView as Hidden } from 'expo-blur';",
    "const name = 'react-native'; const RN2 = require(name);",
    "const RN3 = import('expo-blur');",
  ].join('\n'));
  assert.equal(bad.length, 7, bad.join('\n'));
  assert.deepEqual(fixture('src/features/example.ts', "import type * as RN from 'react-native'; import { View, type TextInput } from 'react-native'; export type { Modal } from 'react-native';"), []);
  assert.deepEqual(fixture('src/shared/ui/screen-scaffold.tsx', "import { BlurTargetView } from 'expo-blur';"), []);
  assert.equal(fixture('src/features/example.ts', "import { BlurTargetView } from 'expo-blur';").length, 1);
});

test('guard preserves only the named interaction and SVG data properties, not adjacent styles', () => {
  assert.deepEqual(fixture('src/shared/ui/swipe-reveal.ts', "const SWIPE_ACTION_REVEAL_STOPS = [{ progress: 1 / 3, opacity: 0.12 }] as const;"), []);
  assert.equal(fixture('src/shared/ui/swipe-reveal.ts', "const SWIPE_ACTION_REVEAL_STOPS = [{ opacity: 0.12, width: 24 }]; const style = { opacity: 0.5 };").length, 2);
  assert.deepEqual(fixture('src/shared/ui/toolbar-optical-geometry.ts', "const toolbarGlyphBounds = { save: { height: 640 } } as const;"), []);
  assert.equal(fixture('src/shared/ui/toolbar-optical-geometry.ts', "const toolbarGlyphBounds = { save: { height: 640 } }; const style = { height: 24 };").length, 1);
  assert.equal(fixture('src/features/example.ts', "const toolbarGlyphBounds = { save: { height: 640 } };").length, 1);
});
