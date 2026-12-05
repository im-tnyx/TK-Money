import assert from 'node:assert/strict';
import test from 'node:test';

import { createAndroidElasticPull, SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE } from '../../src/features/settings/android-elastic-pull';

test('Android elastic pull starts only for a downward gesture at the scroll top', () => {
  let scrollOffset = 0;
  let offset = 0;
  let stopped = 0;
  let reset = 0;
  const pull = createAndroidElasticPull({
    platform: 'android', reduceMotion: false,
    getScrollOffset: () => scrollOffset,
    setOffset: (value) => { offset = value; },
    stopAnimation: () => { stopped += 1; },
    resetAnimation: () => { offset = 0; reset += 1; },
  });
  assert.equal(pull.shouldCapture(0, 9), true);
  assert.equal(pull.shouldCapture(8, 9), false);
  assert.equal(pull.shouldCapture(0, -10), false);
  scrollOffset = 1;
  assert.equal(pull.shouldCapture(0, 20), false);
  scrollOffset = 0;
  pull.grant();
  pull.move(1000);
  assert.equal(offset, 56);
  pull.release();
  assert.equal(offset, 0);
  assert.equal(stopped, 1);
  assert.equal(reset, 1);
});

test('Reduce Motion and iOS bypass Android elastic capture; negative movement stays at zero', () => {
  let offset = 1;
  for (const [platform, reduceMotion] of [['android', true], ['ios', false]] as const) {
    const pull = createAndroidElasticPull({
      platform, reduceMotion, getScrollOffset: () => 0,
      setOffset: (value) => { offset = value; },
      stopAnimation: () => {}, resetAnimation: () => { offset = 0; },
    });
    assert.equal(pull.shouldCapture(0, 20), false);
    pull.move(-10);
    assert.equal(offset, 0);
    pull.release();
    assert.equal(offset, 0);
  }
});

test('tap-heavy currency screens can require a larger Android drag before stealing a press', () => {
  let scrollOffset = 0;
  const pull = createAndroidElasticPull({
    platform: 'android', reduceMotion: false, captureDistance: SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE.currency,
    getScrollOffset: () => scrollOffset, setOffset: () => {},
    stopAnimation: () => {}, resetAnimation: () => {},
  });
  for (const dy of [0, 8, 9, 12, 16]) assert.equal(pull.shouldCapture(0, dy), false);
  assert.equal(pull.shouldCapture(0, 17), true);
  assert.equal(pull.shouldCapture(15, 20), false);
  scrollOffset = 1;
  assert.equal(pull.shouldCapture(0, 30), false);
});

test('named elastic capture distances preserve the established standard and Currency thresholds', () => {
  assert.deepEqual(SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE, { standard: 8, currency: 16 });
});
