import assert from 'node:assert/strict';
import test from 'node:test';
import { createResetPreview } from '../../src/features/settings/reset-preview';

function fixture() {
  let now = 0;
  const pending = new Map<number, { due: number; callback: () => void }>();
  let id = 0;
  const preview = createResetPreview({ now: () => now, schedule(callback, delay) {
    const key = ++id; pending.set(key, { due: now + delay, callback }); return () => { pending.delete(key); };
  } });
  function advance(ms: number) {
    const end = now + ms;
    while (true) {
      const next = [...pending.entries()].sort((a,b) => a[1].due - b[1].due)[0];
      if (!next || next[1].due > end) break;
      pending.delete(next[0]); now = next[1].due; next[1].callback();
    }
    now = end;
  }
  return { preview, pending, advance };
}
test('reset preview ticks five seconds and completes once without an execution callback', () => {
  const { preview, pending, advance } = fixture();
  const snapshots: number[] = [];
  const unsubscribe = preview.subscribe(() => snapshots.push(preview.getSnapshot().seconds));
  assert.equal(preview.start(() => true), true);
  assert.equal(preview.start(() => true), false);
  advance(4999);
  assert.deepEqual(preview.getSnapshot(), { stage: 'countdown', seconds: 1 });
  advance(1);
  assert.deepEqual(preview.getSnapshot(), { stage: 'complete', seconds: 0 });
  advance(10000);
  assert.deepEqual(snapshots, [5,4,3,2,1,0]);
  assert.equal(pending.size, 0);
  unsubscribe();
});
test('cancel invalidates stale timer callbacks even after reopening', () => {
  const { preview, pending, advance } = fixture();
  preview.start(() => true);
  const stale = [...pending.values()][0].callback;
  preview.cancel();
  assert.equal(pending.size, 0);
  assert.equal(preview.getSnapshot().stage, 'confirm');
  preview.start(() => true);
  stale();
  assert.equal(pending.size, 1);
  advance(1000);
  assert.equal(preview.getSnapshot().seconds, 4);
  preview.cancel();
  advance(10000);
  assert.equal(preview.getSnapshot().stage, 'confirm');
});
test('admission is checked on start and every tick, including the final tick', () => {
  const { preview, pending, advance } = fixture();
  let active = false;
  assert.equal(preview.start(() => active), false);
  assert.equal(pending.size, 0);
  active = true;
  preview.start(() => active);
  advance(4000);
  active = false;
  advance(1000);
  assert.deepEqual(preview.getSnapshot(), { stage: 'confirm', seconds: 5 });
  assert.equal(pending.size, 0);
});
