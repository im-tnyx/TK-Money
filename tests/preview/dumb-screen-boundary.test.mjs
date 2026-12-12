import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const root = path.join(process.cwd(), 'src/features');
function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}

const statefulCalls = new Set([
  'useState', 'useReducer', 'useEffect', 'useLayoutEffect', 'useFocusEffect',
  'usePreventRemove', 'useRouter', 'useNavigation', 'useRef', 'setTimeout', 'setInterval', 'fetch', 'useAmountKeypad',
  'useCardBillingSelection', 'useAccountDetailBilling',
]);
const presentationalFiles = new Set([
  'appearance-options.tsx', 'appearance-sheet.tsx', 'account-group-picker.tsx', 'bank-payment-modes.tsx', 'account-form-fields.tsx', 'account-disclosure-chevron.tsx', 'credit-card-fields.tsx', 'loan-fields.tsx', 'calendar-date-choices.tsx', 'date-choice-grid.tsx', 'investment-fields.tsx',
  'currency-ui.tsx', 'currency-display-settings.tsx', 'currency-option-sheet.tsx', 'custom-group-sheet.tsx',
]);

test('feature screen views avoid direct state, lifecycle, navigation and persistence orchestration', () => {
  const files = walk(root).filter((file) => file.endsWith('-screen.tsx') || presentationalFiles.has(path.basename(file)));
  assert.ok(files.length >= 6, 'Expected settings, home and splash views');
  for (const file of files) {
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const findings = [];
    function visit(node) {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        const specifier = node.moduleSpecifier.text;
        if (/expo-router|@react-native-async-storage|expo-sqlite|(?:^|\/)data\/|(?:^|\/)domain\//.test(specifier)) {
          findings.push('direct dependency: ' + specifier);
        }
      }
      if (ts.isCallExpression(node)) {
        const callee = ts.isIdentifier(node.expression) ? node.expression.text
          : ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : '';
        if (statefulCalls.has(callee)) findings.push('orchestration call: ' + callee);
      }
      if (ts.isAwaitExpression(node) || ts.isTryStatement(node)) findings.push('async/error workflow');
      ts.forEachChild(node, visit);
    }
    visit(source);
    assert.deepEqual(findings, [], path.relative(process.cwd(), file));
  }
});


test('AddAccountScreen renders keypad props without feature orchestration or direct controller calls', () => {
  const file = path.join(root, 'accounts/add-account-screen.tsx');
  const screen = readFileSync(file, 'utf8');
  assert.doesNotMatch(screen, /\buseAmountKeypad\b|\.controller\b|\bblocksSave\b|\bkeypadEnabled\b|\bkeypadSession\b/);
  assert.match(screen, /<AmountKeypadContext.Provider value=\{amountKeypadContext\}>/);
  assert.match(screen, /keyboardDock=\{amountKeypad \? <AmountKeypad \{\.\.\.amountKeypad\} \/> : undefined\}/);
  assert.match(screen, /onBack: onClose, backIcon: 'close'/);
  assert.match(screen, /rightAction: saveAction/);
});

test('AccountDetailScreen renders controller-owned billing selection, activity and history', () => {
  const screen = readFileSync(path.join(root, 'accounts/account-detail-screen.tsx'), 'utf8');
  const selector = readFileSync(path.join(root, 'accounts/credit-card-billing-selector.tsx'), 'utf8');
  const hook = readFileSync(path.join(root, 'accounts/use-account-detail-billing.ts'), 'utf8');
  const live = readFileSync(path.join(root, 'accounts/use-integrated-account-detail.ts'), 'utf8');
  const fixture = readFileSync(path.join(root, 'accounts/use-isolated-v9-account-read.ts'), 'utf8');
  assert.doesNotMatch(screen, /\buse(?:CardBillingSelection|AccountDetailBilling)\b|model\?\.days\.filter\(|\bconst (?:activity|visibleDays)\s*=/);
  assert.match(screen, /AccountDetailScreen\(\{ model, cycle, selectCycle, activity, visibleDays,/);
  assert.match(screen, /selected=\{cycle\} onSelect=\{selectCycle\}/);
  assert.match(screen, /activity\?\.deposit[\s\S]*?activity\?\.withdraw[\s\S]*?activity\?\.total/);
  assert.match(screen, /visibleDays\?\.map/);
  assert.doesNotMatch(selector, /useCardBillingSelection|useAccountDetailBilling|AccountDetailModel/);
  assert.match(hook, /useState<AccountDetailBillingSelection \| null>\(null\)/);
  assert.match(hook, /projectAccountDetailBilling\(model, selection\)/);
  assert.match(hook, /model\.cardBillingCycles\?\.some\(item => item.end === end\)/);
  assert.match(hook, /setSelection\(\{ accountId: model.accountId, end \}\)/);
  for (const controller of [live, fixture]) {
    assert.match(controller, /useAccountDetailBilling\(model\)/);
    assert.match(controller, /model, \.\.\.billing, monthPicker/);
  }
  assert.match(fixture, /resetBillingSelection\(\); setSelection\(null\)/);
});
