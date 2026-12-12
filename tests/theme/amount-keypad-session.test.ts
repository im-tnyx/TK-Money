import assert from 'node:assert/strict';
import test from 'node:test';
import { createAmountKeypadOutsideTap, createAmountKeypadSession, type AmountKeypadPublication, type AmountKeypadTarget } from '../../src/shared/ui/amount-keypad-session';
import type { EditorInputHandle } from '../../src/shared/ui/editor-input-focus';

function fixture(onKeyAdmitted = () => {}) {
  let publication: AmountKeypadPublication = { session: null, revision: 0 };
  const controller = createAmountKeypadSession(next => { publication = next; }, onKeyAdmitted);
  const applied: string[] = [];
  function target(id: string, value = '') {
    let focused = true, current = true;
    const input = { isFocused: () => focused, blur: () => { focused = false; } } as unknown as EditorInputHandle;
    const ticket: AmountKeypadTarget = {
      id, label: id, value, policy: { currency: 'INR', allowNegative: id === 'bank' }, input,
      isCurrent: () => current,
      apply: amount => { assert.equal(controller.blocksSave(), true); applied.push(id + ':' + amount); },
    };
    return { ticket, input, detach: () => { current = false; }, refocus: () => { focused = true; } };
  }
  return { controller, target, applied, view: () => publication.session, publication: () => publication,
    ready: () => { controller.setEnabled(true); controller.setFocused(true); },
    rendered: () => controller.rendered(publication) };
}

test('direct Save claims complete literals and evaluated results without another OK, then resumes only once after render', () => {
  for (const [id, text, equals, expected] of [
    ['cash', '5000', false, '5000.00'], ['wallet', '5000.50', false, '5000.50'],
    ['bank', '-500', false, '-500.00'], ['cash', '5000+200', true, '5200.00'],
  ] as const) {
    const f = fixture(), field = f.target(id, '100'); f.ready(); f.controller.open(field.ticket);
    f.controller.replace(field.ticket, text); if (equals) f.controller.press(field.ticket, '=');
    const proposal = f.controller.proposeSave(f.view()!); assert.ok(proposal);
    assert.equal(proposal.amount, expected);
    let saves = 0;
    const application = f.controller.applyForSave(proposal, amount => { field.ticket.apply(amount); return true; });
    assert.ok(application); assert.equal(f.view(), null); assert.deepEqual(f.applied, [id + ':' + expected]);
    assert.equal(f.controller.applyForSave(proposal, () => { throw Error('duplicate'); }), null);
    assert.equal(f.controller.finishSave(application, true, () => { saves++; }), false);
    f.rendered();
    assert.equal(f.controller.finishSave(application, true, () => { saves++; assert.equal(f.controller.blocksSave(), false); }), true);
    assert.equal(f.controller.finishSave(application, true, () => { saves++; }), false); assert.equal(saves, 1);
  }
});

test('unresolved calculations and rejected edits cannot save a retained old amount', () => {
  for (const text of ['5000+200', '5000-200', '5000+10%', '5000÷0', '5000+', '5.001', '10000000', '-500']) {
    const f = fixture(), field = f.target('cash', '100'); f.ready(); f.controller.open(field.ticket);
    f.controller.replace(field.ticket, text);
    assert.equal(f.controller.proposeSave(f.view()!), null, text); assert.deepEqual(f.applied, []);
  }
});

test('direct Save waits for the exact closed publication; initial/open/previous acknowledgements cannot resume it', () => {
  const f = fixture(), field = f.target('cash', '100'); f.ready(); const initial = f.publication();
  f.controller.open(field.ticket); const opened = f.publication(); const proposal = f.controller.proposeSave(f.view()!); assert.ok(proposal);
  const application = f.controller.applyForSave(proposal, () => true); assert.ok(application); const closed = f.publication();
  let saves = 0;
  for (const stale of [initial, opened, { session: null, revision: closed.revision - 1 }]) {
    f.controller.rendered(stale); assert.equal(f.controller.finishSave(application, true, () => { saves++; }), false);
  }
  assert.equal(saves, 0); f.controller.rendered(closed);
  assert.equal(f.controller.finishSave(application, true, () => { saves++; }), true); assert.equal(saves, 1);
});

test('admitted Save protects amount application from outside cancellation, blur and reentrant key callbacks', () => {
  const f = fixture(), field = f.target('cash', '100'); f.ready(); f.controller.open(field.ticket);
  const proposal = f.controller.proposeSave(f.view()!); assert.ok(proposal);
  const tap = createAmountKeypadOutsideTap(8, f.controller.cancel);
  const point = { id: '1', x: 2, y: 2 }; tap.begin(field.ticket, point);
  const application = f.controller.applyForSave(proposal, amount => {
    tap.finish(point); f.controller.cancel(field.ticket); f.controller.blur(field.ticket.id, field.input);
    assert.equal(f.controller.dismiss(), false); f.controller.press(field.ticket, 'OK'); f.controller.replace(field.ticket, '999');
    field.ticket.apply(amount); return true;
  });
  assert.ok(application); assert.deepEqual(f.applied, ['cash:100.00']); f.rendered();
  let saves = 0; assert.equal(f.controller.finishSave(application, true, () => { saves++; }), true); assert.equal(saves, 1);
});

test('disabled, detached, blurred, replaced and explicitly invalidated Save applications never resume', () => {
  for (const cancel of ['disable', 'blur', 'field', 'replace', 'explicit', 'verification'] as const) {
    const f = fixture(), field = f.target('cash', '100'); f.ready(); f.controller.open(field.ticket);
    const proposal = f.controller.proposeSave(f.view()!); assert.ok(proposal);
    const application = f.controller.applyForSave(proposal, () => true); assert.ok(application);
    if (cancel === 'disable') f.controller.setEnabled(false);
    if (cancel === 'blur') f.controller.setFocused(false);
    if (cancel === 'field') f.controller.invalidate(field.ticket.id);
    if (cancel === 'replace') f.controller.open(f.target('wallet').ticket);
    if (cancel === 'explicit') f.controller.cancelSave();
    f.rendered(); let saves = 0;
    assert.equal(f.controller.finishSave(application, cancel !== 'verification', () => { saves++; }), false);
    assert.equal(saves, 0);
  }
});

test('stale proposals and failed apply callbacks cannot close or save a different revision', () => {
  const f = fixture(), field = f.target('cash', '100'); f.ready(); f.controller.open(field.ticket);
  const stale = f.controller.proposeSave(f.view()!); assert.ok(stale); f.controller.replace(field.ticket, '500');
  assert.equal(f.controller.applyForSave(stale, () => { throw Error('stale application'); }), null);
  const fresh = f.controller.proposeSave(f.view()!); assert.ok(fresh);
  assert.equal(f.controller.applyForSave(fresh, () => false), null); assert.ok(f.view()?.draft.error);
  assert.equal(f.controller.proposeSave(f.view()!), null); assert.deepEqual(f.applied, []);
});

test('optional OK applies the current field once and Save waits for the closed render', () => {
  const f = fixture(), field = f.target('cash');
  f.controller.open(field.ticket); assert.equal(f.view(), null);
  f.ready(); f.controller.open(field.ticket);
  assert.equal(f.controller.blocksSave(), true);
  f.controller.replace(field.ticket, '250×4');
  f.controller.press(field.ticket, '=');
  assert.equal(f.view()?.draft.text, '1000.00'); assert.deepEqual(f.applied, []);
  f.controller.press(field.ticket, 'OK');
  assert.deepEqual(f.applied, ['cash:1000.00']); assert.equal(f.view(), null);
  assert.equal(field.input.isFocused(), false); assert.equal(f.controller.blocksSave(), true);
  f.controller.press(field.ticket, 'OK'); assert.equal(f.applied.length, 1);
  f.rendered(); assert.equal(f.controller.blocksSave(), false);
});

test('switching fields, cancelling, revision and overlay loss reject stale key callbacks', () => {
  const f = fixture(), old = f.target('cash', '10'), next = f.target('bank', '20');
  f.ready(); f.controller.open(old.ticket); f.controller.replace(old.ticket, '100+5');
  f.controller.open(next.ticket);
  assert.equal(old.input.isFocused(), false); assert.equal(f.view()?.target, next.ticket);
  f.controller.press(old.ticket, 'OK'); f.controller.cancel(old.ticket); f.controller.blur(old.ticket.id, old.input);
  assert.equal(f.view()?.target, next.ticket); assert.deepEqual(f.applied, []);
  f.controller.replace(next.ticket, '-5'); next.detach();
  f.controller.press(next.ticket, 'OK'); assert.equal(f.view(), null); assert.deepEqual(f.applied, []);
  f.rendered(); assert.equal(f.controller.blocksSave(), false);
  const current = f.target('cash:USD:2'); f.controller.open(current.ticket);
  f.controller.setEnabled(false); assert.equal(f.view(), null);
  f.controller.press(current.ticket, 'OK'); assert.deepEqual(f.applied, []);
  f.rendered(); f.ready(); current.refocus(); f.controller.open(current.ticket);
  assert.equal(f.controller.dismiss(), true); assert.equal(f.controller.dismiss(), false);
  f.rendered(); assert.equal(f.controller.blocksSave(), false);
});

test('invalid input and native blur cannot silently apply a previous valid amount', () => {
  const f = fixture(), field = f.target('loan-principal', '100');
  f.ready(); f.controller.open(field.ticket);
  f.controller.replace(field.ticket, '100÷0');
  f.controller.press(field.ticket, 'OK'); assert.ok(f.view()?.draft.error);
  assert.deepEqual(f.applied, []); assert.equal(f.controller.blocksSave(), true);
  f.controller.replace(field.ticket, '10000000'); f.controller.press(field.ticket, 'OK');
  assert.equal(f.view()?.draft.rejected, true); assert.deepEqual(f.applied, []);
  f.controller.blur(field.ticket.id, field.input); f.rendered();
  assert.equal(f.view(), null); assert.equal(f.controller.blocksSave(), false);
  f.controller.press(field.ticket, 'OK'); assert.deepEqual(f.applied, []);
  const fresh = f.target('loan-emi'); f.controller.open(fresh.ticket);
  f.controller.setFocused(false); assert.equal(f.view(), null);
  f.controller.press(fresh.ticket, 'OK'); assert.deepEqual(f.applied, []);
});

test('outside tap cancels only uncommitted entry; drag, cancellation and later field sessions stay protected', () => {
  const f = fixture(), old = f.target('cash', '10'), next = f.target('bank', '20');
  const tap = createAmountKeypadOutsideTap(8, f.controller.cancel);
  const point = (x: number, y: number, id = '1') => ({ id, x, y });
  f.ready(); f.controller.open(old.ticket); f.controller.replace(old.ticket, '10+5');
  assert.equal(f.controller.activeTarget(), old.ticket);
  // A moved touch cannot be mistaken for a tap even when it returns to origin.
  tap.begin(old.ticket, point(10, 20)); tap.move(point(30, 20)); tap.finish(point(10, 20));
  assert.equal(f.controller.activeTarget(), old.ticket);
  tap.begin(old.ticket, point(10, 20)); tap.move(null); tap.finish(point(10, 20));
  assert.equal(f.controller.activeTarget(), old.ticket);
  tap.begin(old.ticket, point(10, 20)); tap.finish(point(10, 20, '2'));
  assert.equal(f.controller.activeTarget(), old.ticket);
  tap.begin(old.ticket, point(10, 20)); tap.reset(); tap.finish(point(10, 20));
  assert.equal(f.controller.activeTarget(), old.ticket);
  tap.begin(old.ticket, point(10, 20)); tap.finish(point(14, 22));
  assert.equal(f.controller.activeTarget(), null); assert.equal(f.view(), null);
  assert.deepEqual(f.applied, []); assert.equal(old.input.isFocused(), false);
  assert.equal(f.controller.blocksSave(), true); f.rendered(); assert.equal(f.controller.blocksSave(), false);
  old.refocus(); f.controller.open(old.ticket);
  tap.begin(old.ticket, point(1, 1)); f.controller.open(next.ticket);
  tap.finish(point(1, 1));
  assert.equal(f.controller.activeTarget(), next.ticket); assert.equal(next.input.isFocused(), true);
  f.controller.replace(next.ticket, '25'); f.controller.press(next.ticket, 'OK');
  assert.deepEqual(f.applied, ['bank:25.00']); assert.equal(f.controller.activeTarget(), null);
  tap.finish(point(1, 1)); assert.deepEqual(f.applied, ['bank:25.00']);
});


test('key feedback occurs exactly once after current-session admission, with silent cleanup and stale events', () => {
  let taps = 0;
  const f = fixture(() => { taps += 1; }), field = f.target('cash'), next = f.target('bank');
  f.controller.open(field.ticket);
  f.controller.press(field.ticket, '1');
  assert.equal(taps, 0);
  f.ready(); f.controller.open(field.ticket);
  assert.equal(taps, 0);
  f.controller.replace(field.ticket, '1000');
  assert.equal(taps, 0);
  f.controller.press(field.ticket, '+');
  f.controller.press(field.ticket, '1');
  f.controller.press(field.ticket, '0');
  f.controller.press(field.ticket, '%');
  assert.equal(taps, 4);
  f.controller.press(field.ticket, '=');
  assert.equal(f.view()?.draft.text, '1100.00');
  assert.equal(taps, 5);
  f.controller.press(field.ticket, 'OK');
  assert.deepEqual(f.applied, ['cash:1100.00']);
  assert.equal(taps, 6);
  f.controller.press(field.ticket, 'OK');
  f.rendered(); f.controller.open(next.ticket);
  f.controller.press(field.ticket, '000');
  assert.equal(taps, 6);
  f.controller.press(next.ticket, '2');
  f.controller.press(next.ticket, '00');
  f.controller.press(next.ticket, '000');
  assert.equal(f.view()?.draft.text, '200000');
  f.controller.press(next.ticket, '⌫');
  f.controller.press(next.ticket, 'Clear');
  assert.equal(taps, 11);
  f.controller.press(next.ticket, '%');
  assert.ok(f.view()?.draft.error);
  assert.equal(taps, 12);
  f.controller.cancel(next.ticket);
  f.controller.press(next.ticket, '1');
  f.rendered();
  assert.equal(taps, 12);
  assert.deepEqual(f.applied, ['cash:1100.00']);
});

test('a feedback failure cannot prevent calculation or applying the amount', () => {
  const f = fixture(() => { throw Error('No haptic motor'); }), field = f.target('cash');
  f.ready(); f.controller.open(field.ticket);
  f.controller.press(field.ticket, '2');
  f.controller.press(field.ticket, '000');
  f.controller.press(field.ticket, 'OK');
  assert.deepEqual(f.applied, ['cash:2000.00']);
  f.rendered();
  assert.equal(f.controller.blocksSave(), false);
});


test('calculator errors remain attached to their field session and clear on correction or cancellation', () => {
  const f = fixture(), principal = f.target('loan-principal', '100'), emi = f.target('loan-emi', '50');
  f.ready(); f.controller.open(principal.ticket);
  f.controller.replace(principal.ticket, '100÷0'); f.controller.press(principal.ticket, '=');
  assert.equal(f.view()?.target, principal.ticket);
  assert.match(f.view()?.draft.error ?? '', /zero/);
  assert.equal(f.controller.blocksSave(), true);
  f.controller.press(principal.ticket, 'OK'); assert.deepEqual(f.applied, []);
  f.controller.press(principal.ticket, '⌫'); f.controller.press(principal.ticket, '2');
  assert.equal(f.view()?.draft.error, null);
  f.controller.press(principal.ticket, '=');
  assert.equal(f.view()?.draft.text, '50.00');
  f.controller.replace(principal.ticket, '10000000');
  assert.ok(f.view()?.draft.error);
  f.controller.open(emi.ticket);
  assert.equal(f.view()?.target, emi.ticket); assert.equal(f.view()?.draft.error, null);
  f.controller.press(principal.ticket, 'OK');
  assert.deepEqual(f.applied, []);
  f.controller.replace(emi.ticket, '50÷0'); f.controller.press(emi.ticket, 'OK');
  assert.ok(f.view()?.draft.error);
  f.controller.cancel(emi.ticket); f.rendered();
  assert.equal(f.view(), null); assert.equal(f.controller.blocksSave(), false);
  assert.deepEqual(f.applied, []);
});


test('batched open and close publish a new closed revision and stale acknowledgments cannot unblock Save', () => {
  const f = fixture(), field = f.target('cash', '100');
  f.ready();
  const initial = f.publication(); f.rendered();
  f.controller.open(field.ticket); const opened = f.publication();
  f.controller.dismiss(); const closed = f.publication();
  assert.equal(initial.session, null); assert.equal(closed.session, null);
  assert.notEqual(initial, closed); assert.ok(closed.revision > opened.revision);
  assert.equal(f.controller.blocksSave(), true);
  f.controller.rendered(initial); f.controller.rendered(opened);
  assert.equal(f.controller.blocksSave(), true);
  f.controller.rendered(closed); assert.equal(f.controller.blocksSave(), false);
  field.refocus(); f.controller.open(field.ticket);
  f.controller.press(field.ticket, 'OK'); const applied = f.publication();
  assert.deepEqual(f.applied, ['cash:100.00']);
  f.controller.rendered(closed); assert.equal(f.controller.blocksSave(), true);
  f.controller.rendered(applied); assert.equal(f.controller.blocksSave(), false);
});

test('a synchronous reentrant key during OK cannot apply twice', () => {
  const f = fixture(), field = f.target('cash', '100');
  let writes = 0;
  const ticket = { ...field.ticket, apply: () => {
    writes += 1;
    assert.equal(f.controller.blocksSave(), true);
    f.controller.press(ticket, 'OK');
    f.controller.replace(ticket, '999');
  } };
  f.ready(); f.controller.open(ticket); f.controller.press(ticket, 'OK');
  assert.equal(writes, 1); assert.equal(f.view(), null);
  f.rendered(); assert.equal(f.controller.blocksSave(), false);
});


test('OK applies and closes for direct amounts and exact calculations, with or without equals', () => {
  for (const [id, keys, expected] of [
    ['cash', ['1', '000'], '1000.00'],
    ['bank', ['-', '5', '0'], '-50.00'],
    ['wallet', ['2', '.', '5'], '2.50'],
    ['credit-card', ['2', '5', '0', '×', '4'], '1000.00'],
    ['loan-principal', ['2', '5', '0', '×', '4', '='], '1000.00'],
    ['investment', ['1', '000', '+', '1', '0', '%'], '1100.00'],
    ['loan-emi', ['Clear'], ''],
  ] as const) {
    const f = fixture(), field = f.target(id);
    f.ready(); f.controller.open(field.ticket);
    for (const key of keys) {
      f.controller.press(field.ticket, key);
      assert.equal(f.view()?.target, field.ticket);
      assert.deepEqual(f.applied, []);
    }
    assert.equal(field.input.isFocused(), true);
    f.controller.press(field.ticket, 'OK');
    assert.deepEqual(f.applied, [id + ':' + expected]);
    assert.equal(f.view(), null);
    assert.equal(field.input.isFocused(), false);
    assert.equal(f.controller.blocksSave(), true);
    f.controller.press(field.ticket, 'OK');
    assert.deepEqual(f.applied, [id + ':' + expected]);
    f.rendered();
    assert.equal(f.controller.blocksSave(), false);
  }
});

test('invalid OK keeps the field and keypad open; valid correction applies and dismisses once', () => {
  for (const invalid of ['100÷0', '10÷3', '100+', '10000000']) {
    const f = fixture(), field = f.target('cash', '100');
    f.ready(); f.controller.open(field.ticket);
    f.controller.replace(field.ticket, invalid);
    f.controller.press(field.ticket, 'OK');
    assert.equal(f.view()?.target, field.ticket);
    assert.ok(f.view()?.draft.error);
    assert.equal(field.input.isFocused(), true);
    assert.deepEqual(f.applied, []);
    assert.equal(f.controller.blocksSave(), true);
    f.controller.press(field.ticket, 'Clear');
    f.controller.press(field.ticket, '2');
    f.controller.press(field.ticket, '00');
    f.controller.press(field.ticket, 'OK');
    assert.equal(f.view(), null);
    assert.equal(field.input.isFocused(), false);
    assert.deepEqual(f.applied, ['cash:200.00']);
    f.rendered();
    assert.equal(f.controller.blocksSave(), false);
  }
});
