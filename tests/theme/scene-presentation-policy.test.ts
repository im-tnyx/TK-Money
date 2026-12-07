import assert from 'node:assert/strict';
import test from 'node:test';
import { scheduleAfterSceneLayout } from '../../src/shared/ui/scene-presentation-policy';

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
