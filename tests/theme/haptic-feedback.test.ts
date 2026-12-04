import assert from 'node:assert/strict';
import test from 'node:test';

import { parseHapticFeedback } from '../../src/data/preferences/haptic-feedback-preference';
import { playHapticTap } from '../../src/platform/haptic-feedback-adapter';
import { createHapticFeedbackController } from '../../src/platform/haptic-feedback-controller';

test('missing preference defaults On; invalid values remain Off', () => {
  assert.equal(parseHapticFeedback(null), true);
  assert.equal(parseHapticFeedback('on'), true);
  assert.equal(parseHapticFeedback('off'), false);
  assert.equal(parseHapticFeedback('invalid'), false);
});

test('hydration blocks taps until stored preference resolves, then honors persisted Off', async () => {
  let resolveRead!: (value: boolean) => void;
  const read = new Promise<boolean>((resolve) => { resolveRead = resolve; });
  let taps = 0;
  const controller = createHapticFeedbackController({
    read: () => read, write: async () => {}, playTap: () => { taps += 1; },
  });
  assert.equal(controller.getSnapshot().enabled, true);
  assert.equal(controller.getSnapshot().isReady, false);
  controller.tap();
  const hydration = controller.hydrate();
  controller.tap();
  resolveRead(false);
  await hydration;
  controller.tap();
  assert.deepEqual(controller.getSnapshot(), {
    enabled: false, isReady: true, isSaving: false, hasReadError: false,
  });
  assert.equal(taps, 0);
});

test('fresh install hydrates to On and enables taps after the read', async () => {
  let taps = 0;
  const controller = createHapticFeedbackController({
    read: async () => parseHapticFeedback(null),
    write: async () => {}, playTap: () => { taps += 1; },
  });
  await controller.hydrate();
  assert.equal(controller.getSnapshot().enabled, true);
  assert.equal(controller.getSnapshot().isReady, true);
  controller.tap();
  assert.equal(taps, 1);
});

test('failed read falls back Off and a retry recovers the saved preference', async () => {
  let attempts = 0;
  let taps = 0;
  const controller = createHapticFeedbackController({
    read: async () => {
      if (++attempts === 1) throw Error('storage unavailable');
      return true;
    },
    write: async () => {}, playTap: () => { taps += 1; },
  });
  await controller.hydrate();
  assert.equal(controller.getSnapshot().enabled, false);
  assert.equal(controller.getSnapshot().isReady, false);
  assert.equal(controller.getSnapshot().hasReadError, true);
  controller.tap();
  await controller.setEnabled(true);
  assert.equal(taps, 0);
  await controller.hydrate();
  assert.equal(controller.getSnapshot().enabled, true);
  assert.equal(controller.getSnapshot().isReady, true);
  assert.equal(controller.getSnapshot().hasReadError, false);
  controller.tap();
  assert.equal(taps, 1);
});

test('failed write preserves Off, then retry persists On before tapping', async () => {
  let attempts = 0;
  let taps = 0;
  const controller = createHapticFeedbackController({
    read: async () => false,
    write: async () => { if (++attempts === 1) throw Error('write failed'); },
    playTap: () => { taps += 1; },
  });
  await controller.hydrate();
  await assert.rejects(controller.setEnabled(true), /write failed/);
  assert.equal(controller.getSnapshot().enabled, false);
  assert.equal(controller.getSnapshot().isSaving, false);
  assert.equal(taps, 0);
  await controller.setEnabled(true);
  assert.equal(controller.getSnapshot().enabled, true);
  assert.equal(taps, 1);
});

test('failed write also preserves a previously enabled setting', async () => {
  const controller = createHapticFeedbackController({
    read: async () => true,
    write: async () => { throw Error('write failed'); },
    playTap: () => {},
  });
  await controller.hydrate();
  await assert.rejects(controller.setEnabled(false), /write failed/);
  assert.equal(controller.getSnapshot().enabled, true);
  assert.equal(controller.getSnapshot().isSaving, false);
});

test('rapid toggles cannot start concurrent writes or change state before persistence', async () => {
  let finishWrite!: () => void;
  const write = new Promise<void>((resolve) => { finishWrite = resolve; });
  const writes: boolean[] = [];
  const controller = createHapticFeedbackController({
    read: async () => true,
    write: (enabled) => { writes.push(enabled); return write; },
    playTap: () => {},
  });
  await controller.hydrate();
  const first = controller.setEnabled(false);
  await controller.setEnabled(false);
  await controller.setEnabled(true);
  assert.deepEqual(writes, [false]);
  assert.equal(controller.getSnapshot().enabled, true);
  assert.equal(controller.getSnapshot().isSaving, true);
  finishWrite();
  await first;
  assert.equal(controller.getSnapshot().enabled, false);
  assert.equal(controller.getSnapshot().isSaving, false);
});

test('native adapter uses Android default-amplitude pulse and iOS selection, without blocking taps', async () => {
  const pulses: number[] = [];
  let selections = 0;
  const vibrate = (duration: number) => { pulses.push(duration); };
  const select = async () => { selections += 1; };
  playHapticTap('android', vibrate, select);
  playHapticTap('ios', vibrate, select);
  playHapticTap('web', vibrate, select);
  assert.deepEqual(pulses, [50]);
  assert.equal(selections, 1);
  assert.doesNotThrow(() => playHapticTap('android', () => { throw Error('no motor'); }, select));
  assert.doesNotThrow(() => playHapticTap('ios', vibrate, () => { throw Error('no engine'); }));
  playHapticTap('ios', vibrate, async () => { throw Error('rejected'); });
  await new Promise((resolve) => setImmediate(resolve));
});
