import assert from 'node:assert/strict';
import test from 'node:test';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import { applyPreferenceImage, resetPreferencePolicy } from '../../src/data/maintenance/preference-policy';
import { claimNativeMaintenancePreferences } from '../../src/data/maintenance/native-preference-port';
import { createPreferenceAdmission, preferenceAdmission } from '../../src/data/preferences/preference-admission';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';

test('claimed native preference port fences ordinary writes and applies only seven owned keys', async () => {
  const values = new Map<string, string>([['unrelated', 'preserve'],
    [BACKUP_PREFERENCE_KEYS[0], JSON.stringify(defaultCurrencyPreferences())]]);
  const storage = {
    async multiGet(keys: readonly string[]) { return keys.map(key => [key, values.get(key) ?? null] as const); },
    async setItem(key: string, value: string) { values.set(key, value); },
    async removeItem(key: string) { values.delete(key); },
  };
  const port = await claimNativeMaintenancePreferences(storage);
  try {
    assert.equal(port.isCurrent(), true);
    await assert.rejects(preferenceAdmission.write(async () => values.set(BACKUP_PREFERENCE_KEYS[0], 'stale')));
    const original = await port.read();
    assert.deepEqual(resetPreferencePolicy('reset-financial', original), original);
    const defaults = resetPreferencePolicy('reset-app', original);
    await applyPreferenceImage(port, defaults);
    assert.deepEqual(await port.read(), defaults);
    assert.equal(values.get('unrelated'), 'preserve');
    await assert.rejects(port.set('unrelated', 'changed'));
  } finally { port.releaseVerified(); }
  assert.equal(port.isCurrent(), false);
  await preferenceAdmission.write(async () => values.set('unrelated', 'allowed'));
  assert.equal(values.get('unrelated'), 'allowed');
});

test('startup fence blocks provider writes until verified release and rejects stale startup callbacks', async () => {
  const admission = createPreferenceAdmission();
  const first = admission.beginStartup();
  let writes = 0;
  await assert.rejects(admission.write(async () => { writes++; }));
  const second = admission.beginStartup();
  assert.throws(first.releaseVerified);
  await assert.rejects(admission.write(async () => { writes++; }));
  assert.equal(writes, 0);
  second.releaseVerified();
  second.releaseVerified();
  await admission.write(async () => { writes++; });
  assert.equal(writes, 1);
});

test('startup fence permits retained maintenance claim but cannot release over it', async () => {
  const admission = createPreferenceAdmission();
  const startup = admission.beginStartup();
  const claim = await admission.claimMaintenance();
  await assert.rejects(admission.write(async () => {}));
  assert.throws(startup.releaseVerified);
  await claim.run(async () => {});
  claim.releaseVerified();
  await assert.rejects(admission.write(async () => {}));
  startup.releaseVerified();
  await admission.write(async () => {});
});
