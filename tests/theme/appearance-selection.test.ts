import assert from 'node:assert/strict';
import test from 'node:test';

import { selectAppearanceOption } from '../../src/features/settings/appearance-selection';

function fixture(overrides: Partial<Parameters<typeof selectAppearanceOption>[0]> = {}) {
  const events: string[] = [];
  const action = {
    disabled: false,
    selected: false,
    tap: () => { events.push('tap'); },
    clearSaveError: () => { events.push('clear'); },
    write: async () => { events.push('write'); },
    reportSaveError: () => { events.push('error'); },
    ...overrides,
  };
  return { action, events };
}

test('selecting the current appearance choice taps without writing or clearing errors', async () => {
  const { action, events } = fixture({ selected: true });
  await selectAppearanceOption(action);
  assert.deepEqual(events, ['tap']);
});

test('a disabled preference write is ignored after the existing tap callback', async () => {
  const { action, events } = fixture({ disabled: true });
  await selectAppearanceOption(action);
  assert.deepEqual(events, ['tap']);
});

test('a different appearance choice clears the old error and writes once', async () => {
  const { action, events } = fixture();
  await selectAppearanceOption(action);
  assert.deepEqual(events, ['tap', 'clear', 'write']);
});

test('failed preference writes report an error and allow the next retry', async () => {
  const { action, events } = fixture();
  await selectAppearanceOption({ ...action, write: async () => {
    events.push('write');
    throw new Error('storage failed');
  } });
  await selectAppearanceOption(action);
  assert.deepEqual(events, ['tap', 'clear', 'write', 'error', 'tap', 'clear', 'write']);
});
