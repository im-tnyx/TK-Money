import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(path, 'utf8');

test('application lifecycle starts storage once; both splashes share bounded root readiness', () => {
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const layout = read('src/app/_layout.tsx');
  const launch = read('src/features/splash/use-launch.ts');
  const adapter = read('src/features/accounts/integrated-account-screen-adapter.ts');
  assert.match(provider, /useEffect\(\(\) => \{\s*if \(selection.status !== 'selected'\) return;/);
  assert.match(provider, /void selected.startup.start\(\).then\(\(\) => \{ if \(!selected.financialReady\(\)\) recover\(\); \}\);/);
  assert.match(provider, /const recover = \(\) => \{ void selected.resumeReset\(\).then\(ok => \{/);
  assert.match(provider, /if \(ok && selected.financialReady\(\)\) \{ try \{ preferenceStartup\?\.releaseVerified\(\); reconcile\(\);/);
  assert.doesNotMatch(provider, /useFocusEffect|\.close\(|\.initialize\(/);
  assert.match(layout, /appStartupReady\(isReady, fontLoadStatus !== 'loading',\s*currency.isReady \|\| currency.hasReadError, accountsReady, startupElapsed\)/);
  assert.match(layout, /setTimeout\(\(\) => setStartupElapsed\(true\), 12000\)/);
  assert.match(layout, /shouldDismissNativeSplash\(startupReady\)/);
  assert.match(layout, /AppStartupReadyContext.Provider value=\{startupReady\}/);
  assert.match(launch, /useAppStartupReady\(\)/);
  assert.match(launch, /if \(startupReady && splashElapsed\) router.replace/);
  assert.match(adapter, /options.automaticStartup && shown.status === 'idle'/);
  assert.match(adapter, /options.automaticStartup && \(action === 'initialize' \|\| action === 'continue-upgrade'\)\) return null/);
  const account = read('src/app/(tabs)/account.tsx');
  assert.doesNotMatch(account, /Initialize synthetic account storage/);
  assert.match(account, /startupState === 'timed-out' && !model.overview && !model.recovery/);
  assert.match(account, /fully restart the app; do not reset storage or repeat a Save/);
});
