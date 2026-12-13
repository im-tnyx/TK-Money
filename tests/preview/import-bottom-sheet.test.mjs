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
