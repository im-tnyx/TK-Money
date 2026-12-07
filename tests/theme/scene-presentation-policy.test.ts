import assert from 'node:assert/strict';
import test from 'node:test';
import { accountEntryAnimation, isSceneOpeningReady, recordSceneOpeningEnd, scheduleAfterSceneLayout } from '../../src/shared/ui/scene-presentation-policy';

function frameDriver() {
  let nextId = 0;
  const queued = new Map<number, () => void>();
  const cancelled: number[] = [];
  return {
    request: (callback: () => void) => { const id = ++nextId; queued.set(id, callback); return id; },
    cancel: (id: number) => { cancelled.push(id); queued.delete(id); },
    step: () => {
      const callbacks = [...queued.values()];
      queued.clear();
      callbacks.forEach((callback) => callback());
    },
    captured: () => [...queued.values()][0]!,
    count: () => queued.size,
    cancelled,
  };
}

test('initial overlay admission waits for two separate frame callbacks and completes once', () => {
  const driver = frameDriver();
  let presentations = 0;
  const dispose = scheduleAfterSceneLayout(driver.request, driver.cancel, () => presentations++);
  assert.equal(driver.count(), 1);
  assert.equal(presentations, 0);
  driver.step();
  assert.equal(presentations, 0);
  assert.equal(driver.count(), 1);
  driver.step();
  assert.equal(presentations, 1);
  driver.step();
  dispose();
  assert.equal(presentations, 1);
  assert.deepEqual(driver.cancelled, []);
});

test('blur/unmount cancellation suppresses callbacks even when a frame is already queued', () => {
  for (const framesBeforeBlur of [0, 1]) {
    const driver = frameDriver();
    let presentations = 0;
    const dispose = scheduleAfterSceneLayout(driver.request, driver.cancel, () => presentations++);
    if (framesBeforeBlur) driver.step();
    const stale = driver.captured();
    dispose();
    dispose();
    stale();
    driver.step();
    assert.equal(presentations, 0);
    assert.equal(driver.count(), 0);
    assert.deepEqual(driver.cancelled, [framesBeforeBlur + 1]);
  }
});

test('a new focus can schedule a fresh presentation independently after cancellation', () => {
  const driver = frameDriver();
  const calls: string[] = [];
  const dispose = scheduleAfterSceneLayout(driver.request, driver.cancel, () => calls.push('stale'));
  driver.step();
  const stale = driver.captured();
  dispose();
  scheduleAfterSceneLayout(driver.request, driver.cancel, () => calls.push('current'));
  stale();
  driver.step();
  assert.deepEqual(calls, []);
  driver.step();
  assert.deepEqual(calls, ['current']);
});

test('Android entry uses native fade unless Reduce Motion is enabled; other platforms keep their policy', () => {
  assert.equal(accountEntryAnimation('android', false), 'fade');
  assert.equal(accountEntryAnimation('android', true), 'none');
  assert.equal(accountEntryAnimation('ios', false), 'none');
  assert.equal(accountEntryAnimation('web', false), 'none');
});

test('only a matching opening completion admits a pushed animated scene; cold and reduced motion entries do not wait', () => {
  assert.equal(isSceneOpeningReady('fade', 'a', null, false), false);
  assert.equal(isSceneOpeningReady('fade', 'a', 'old', false), false);
  assert.equal(recordSceneOpeningEnd(null, 'a', true), null);
  const completed = recordSceneOpeningEnd(null, 'a', false);
  assert.equal(isSceneOpeningReady('fade', 'a', completed, false), true);
  assert.equal(isSceneOpeningReady('fade', 'b', completed, false), false);
  assert.equal(isSceneOpeningReady('fade', 'a', null, true), true);
  assert.equal(isSceneOpeningReady('none', 'a', null, false), true);
  assert.equal(recordSceneOpeningEnd(completed, 'b', true), 'a');
});
