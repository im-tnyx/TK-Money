import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
test('Data & Backup is a sibling below App settings and unavailable actions have no callbacks', () => {
  const more = read('src/features/settings/more-screen.tsx');
  assert.ok(more.indexOf('label="Data & Backup"') > more.indexOf('label="App settings"'));
  assert.match(read('src/features/settings/use-more-screen.ts'), /router.push\('\/\(tabs\)\/more\/data-backup'\)/);
  const screen = read('src/features/settings/data-backup-screen.tsx');
  for (const label of ['Restore backup', 'Export data', 'Reset financial data', 'Reset entire app']) {
    const row = screen.slice(screen.indexOf('<SelectionRow label="' + label + '"')).split('/>')[0];
    assert.match(row, /[Uu]navailable/); assert.doesNotMatch(row, /onPress/);
  }
  assert.match(screen, /secureTextEntry autoCapitalize="none" autoCorrect=\{false\}/);
  const controller = read('src/features/settings/use-data-backup.ts');
  assert.match(controller, /canCreate: .*state.availability.status === 'ready'/);
  assert.match(controller, /const \{ password: pass, confirmation: confirmed \} = secrets.current/);
  assert.match(controller, /secrets.current = \{ password: '', confirmation: '' \}/);
  assert.match(screen, /lost password cannot be recovered/);
  assert.match(screen, /uninstall or device loss/);
  assert.match(screen, /tone="destructive"/);
  assert.match(read('src/shared/ui/input-field.tsx'), /secureTextEntry=\{secureTextEntry\}/);
});
test('native backup is scoped and uses only asynchronous native secure randomness', () => {
  const native = read('src/platform/backup/native-local-backup.ts');
  assert.match(native, /getRandomBytesAsync\(size\)/); assert.doesNotMatch(native, /Math\.random\(/);
  const files = read('src/platform/backup/local-backup-files.ts');
  assert.match(files, /verifyBackupDirectory\(admission, defaultDatabaseDirectory, Paths.document.uri\)/);
  assert.doesNotMatch(files, /\.delete\(|shareAsync|fetch\(/);
  const adapter = read('src/platform/backup/native-backup-file-adapter.ts');
  assert.match(adapter, /overwrite: false/);
  assert.match(adapter, /\.incomplete/);
  assert.match(adapter, /stage === 'incomplete'/);
  assert.match(adapter, /await temporary.write\(content\)/);
  assert.match(adapter, /await native.move\(source, target/);
  assert.match(files, /await new File\(directory, source\).move/);
  assert.match(native, /verifyBackupCryptoCapabilities\(random\)/);
  assert.match(native, /owner.subscribe\(session.invalidateAdmission\)/);
});
