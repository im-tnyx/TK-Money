import assert from 'node:assert/strict';
import test from 'node:test';

import { clearOwnedTarget } from '../../src/shared/ui/backdrop-target-state';

test('blur target cleanup affects only the screen that registered it', () => {
  const more = { screen: 'more' };
  const settings = { screen: 'settings' };
  assert.equal(clearOwnedTarget(more, more), null);
  assert.equal(clearOwnedTarget(settings, more), settings);
  assert.equal(clearOwnedTarget(settings, settings), null);

  // More can take ownership again after returning from App settings.
  const afterSettingsBlur = clearOwnedTarget(settings, settings);
  const onMoreReturn = more;
  assert.equal(afterSettingsBlur, null);
  assert.equal(clearOwnedTarget(onMoreReturn, settings), more);
});
