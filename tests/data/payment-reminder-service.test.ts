import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_REMINDER_RULES } from '../../src/domain/reminders/payment-reminder';
import { validateReminderSaveCommand, type ReminderPreferences, type ReminderSaveCommand, type ReminderSaveResult } from '../../src/domain/reminders/payment-reminder-preferences';
import { createPaymentReminderService, type ReminderPreferencePort, type ReminderSchedulingPort } from '../../src/features/accounts/application/payment-reminder-service';
import type { ReminderSchedulerResult } from '../../src/platform/reminders/payment-reminder-scheduler';

const command = (accountId = 'card-a', expectedRevision = 0, operationKey = 'save-1') => ({
  payloadVersion: 1, accountId, expectedRevision, expectedDueDay: 8, operationKey, rules: DEFAULT_REMINDER_RULES,
});
function preference(accountId = 'card-a'): ReminderPreferences {
  return { accountId, dueDay: 8, revision: 0, rules: null };
}
function fixture() {
  const state = {
    preferences: new Map([['card-a', preference()], ['card-b', preference('card-b')]]),
    commands: new Map<string, ReminderSaveCommand>(), calls: [] as string[], readFault: false, saveFault: false,
    lostSave: false, scheduleFault: false, permissionFault: false,
    badSave: undefined as ReminderSaveResult | undefined,
    scheduleResult: undefined as ReminderSchedulerResult | undefined,
    onReconcile: undefined as (() => void) | undefined,
  };
  const repository: ReminderPreferencePort = {
    async read(id) {
      state.calls.push('read:' + id);
      if (state.readFault || !state.preferences.has(id)) throw new Error('private read failure');
      return state.preferences.get(id)!;
    },
    async save(input) {
      state.calls.push('save:' + input.accountId);
      if (state.saveFault) throw new Error('private save failure');
      if (state.badSave) return state.badSave;
      const current = state.preferences.get(input.accountId)!;
      const previous = state.commands.get(input.accountId);
      if (previous?.operationKey === input.operationKey) {
        if (JSON.stringify(previous) !== JSON.stringify(input)) throw new Error('conflict');
        return { status: 'replayed', preferences: current };
      }
      if (current.revision !== input.expectedRevision || current.dueDay !== input.expectedDueDay) throw new Error('stale');
      const preferences = { accountId: input.accountId, dueDay: input.expectedDueDay, revision: input.expectedRevision + 1, rules: input.rules };
      state.preferences.set(input.accountId, preferences);
      state.commands.set(input.accountId, input);
      if (state.lostSave) throw new Error('private lost commit response');
      return { status: 'saved', preferences };
    },
  };
  const scheduler: ReminderSchedulingPort = {
    async reconcile(id) {
      state.calls.push('reconcile:' + id);
      if (state.scheduleFault) throw new Error('private native error');
      const current = state.preferences.get(id)!;
      const result: ReminderSchedulerResult = state.scheduleResult ?? {
        status: 'reconciled', accountId: id, preferenceRevision: current.revision, permission: 'granted',
        retained: current.rules?.length ?? 0, scheduled: 0, cancelled: 0, deferred: 0, unresolved: 0, expired: 0,
      };
      state.onReconcile?.();
      return result;
    },
    async requestPermission() {
      state.calls.push('prompt');
      if (state.permissionFault) throw new Error('private permission error');
      return { status: 'observed', permission: 'granted' };
    },
  };
  return { state, repository, scheduler, service: createPaymentReminderService(repository, scheduler) };
}

test('load presents defaults only as a draft; explicitly disabled preferences stay empty', async () => {
  const { state, service } = fixture();
  assert.deepEqual(await service.load('card-a'), { status: 'loaded', preferences: preference(), draftRules: DEFAULT_REMINDER_RULES });
  state.preferences.set('card-a', { ...preference(), revision: 1, rules: [] });
  assert.deepEqual(await service.load('card-a'), { status: 'loaded', preferences: { ...preference(), revision: 1, rules: [] }, draftRules: [] });
  assert.deepEqual(state.calls, ['read:card-a', 'read:card-a']);
});

test('validated save commits before reconciliation, detaches draft inputs and does not prompt', async () => {
  const { state, service } = fixture();
  const draft = [{ days: 0, minutes: 540 }, { days: 7, minutes: 540 }];
  const promise = service.save({ ...command(), rules: draft });
  draft[0].minutes = 720; draft.push({ days: 3, minutes: 480 });
  const result = await promise;
  assert.deepEqual(result, { status: 'confirmed', persistence: 'saved', preferences: { ...preference(), revision: 1, rules: DEFAULT_REMINDER_RULES },
    scheduling: { status: 'reconciled', permission: 'granted', pending: 2, deferred: 0, unresolved: 0, expired: 0 } });
  assert.deepEqual(state.calls, ['save:card-a', 'reconcile:card-a', 'read:card-a']);
  assert.ok(Object.isFrozen(result));
});

test('uncertain repository response retains exact command, never starts native effects; explicit replay recovers', async () => {
  const { state, repository, scheduler, service } = fixture();
  state.lostSave = true;
  const attempt = await service.save(command());
  assert.equal(attempt.status, 'save-unconfirmed');
  assert.deepEqual(attempt.command, validateReminderSaveCommand(command()));
  assert.ok(Object.isFrozen(attempt.command) && Object.isFrozen(attempt.command.rules));
  assert.deepEqual(state.calls, ['save:card-a']);
  state.lostSave = false;
  const restarted = createPaymentReminderService(repository, scheduler);
  const recovered = await restarted.save(attempt.command);
  assert.equal(recovered.status, 'confirmed');
  assert.equal(recovered.persistence, 'replayed');
  assert.equal(recovered.preferences.revision, 1);
  assert.deepEqual(state.calls, ['save:card-a', 'save:card-a', 'reconcile:card-a', 'read:card-a']);
});

test('save failure and inconsistent receipt never schedule or report a confirmed write', async () => {
  const { state, service } = fixture();
  state.saveFault = true;
  assert.equal((await service.save(command())).status, 'save-unconfirmed');
  state.saveFault = false;
  for (const preferences of [
    { ...preference('card-b'), revision: 1, rules: DEFAULT_REMINDER_RULES },
    { ...preference(), revision: 2, rules: DEFAULT_REMINDER_RULES },
    { ...preference(), revision: 1, rules: [] },
    { ...preference(), revision: 1, dueDay: 9, rules: DEFAULT_REMINDER_RULES },
  ]) {
    state.badSave = { status: 'saved', preferences };
    assert.equal((await service.save(command())).status, 'save-unconfirmed');
  }
  assert.ok(state.calls.every(call => call === 'save:card-a'));
});

test('confirmed persistence survives native failure; reconciliation retry does not write preferences again', async () => {
  const { state, service } = fixture();
  state.scheduleFault = true;
  const saved = await service.save(command());
  assert.equal(saved.status, 'confirmed');
  assert.equal(saved.persistence, 'saved');
  assert.deepEqual(saved.scheduling, { status: 'retry-required', reason: 'scheduler' });
  assert.equal(state.preferences.get('card-a')?.revision, 1);
  state.scheduleFault = false;
  const recovered = await service.reconcile('card-a');
  assert.equal(recovered.status, 'observed');
  assert.equal(recovered.scheduling.status, 'reconciled');
  assert.equal(state.calls.filter(call => call === 'save:card-a').length, 1);
});

test('permission denial and deferred capacity remain distinct from confirmed persistence', async () => {
  const { state, service } = fixture();
  const base = { accountId: 'card-a', preferenceRevision: 1, retained: 0, scheduled: 0, cancelled: 0, deferred: 0, unresolved: 0, expired: 0 };
  state.scheduleResult = { ...base, status: 'permission-denied', permission: 'denied' };
  const saved = await service.save(command());
  assert.equal(saved.status, 'confirmed');
  assert.equal(saved.scheduling.status, 'permission-denied');
  state.scheduleResult = { ...base, status: 'permission-required', permission: 'undetermined' };
  const pending = await service.reconcile('card-a');
  assert.equal(pending.status, 'observed');
  assert.equal(pending.scheduling.status, 'permission-required');
  state.scheduleResult = { ...base, status: 'incomplete', permission: 'granted', deferred: 1, retained: 1 };
  const partial = await service.reconcile('card-a');
  assert.equal(partial.status, 'observed');
  assert.deepEqual(partial.scheduling, { status: 'incomplete', permission: 'granted', pending: 1, deferred: 1, unresolved: 0, expired: 0 });
  assert.ok(!state.calls.includes('prompt'));
});

test('reconciliation checks account, revision, count and permission consistency', async () => {
  const { state, service } = fixture();
  const base = { status: 'reconciled' as const, accountId: 'card-a', preferenceRevision: 1, permission: 'granted' as const,
    retained: 2, scheduled: 0, cancelled: 0, deferred: 0, unresolved: 0, expired: 0 };
  await service.save(command());
  for (const result of [{ ...base, accountId: 'card-b' }, { ...base, retained: -1 }, { ...base, deferred: 1 },
    { ...base, permission: 'denied' as const }]) {
    state.scheduleResult = result;
    const observed = await service.reconcile('card-a');
    assert.equal(observed.status, 'observed');
    assert.deepEqual(observed.scheduling, { status: 'retry-required', reason: 'inconsistent-result' });
  }
  state.scheduleResult = { ...base, preferenceRevision: 2 };
  const observed = await service.reconcile('card-a');
  assert.equal(observed.status, 'observed');
  assert.deepEqual(observed.scheduling, { status: 'retry-required', reason: 'preference-changed' });
});

test('changed due-day terms or failed post-effect read cannot claim current reconciliation', async () => {
  const { state, service } = fixture();
  state.onReconcile = () => state.preferences.set('card-a', { ...state.preferences.get('card-a')!, dueDay: 31 });
  const saved = await service.save(command());
  assert.equal(saved.status, 'confirmed');
  assert.deepEqual(saved.scheduling, { status: 'retry-required', reason: 'preference-changed' });
  state.onReconcile = () => { state.readFault = true; };
  const observed = await service.reconcile('card-a');
  assert.equal(observed.status, 'observed');
  assert.deepEqual(observed.scheduling, { status: 'retry-required', reason: 'observation' });
});

test('explicit permission action requires an available account, never saves or schedules', async () => {
  const { state, service } = fixture();
  assert.deepEqual(await service.requestPermission('missing'), { status: 'unavailable', accountId: 'missing' });
  assert.deepEqual(await service.requestPermission('card-a'), { status: 'observed', permission: 'granted' });
  state.permissionFault = true;
  assert.deepEqual(await service.requestPermission('card-a'), { status: 'retry-required' });
  assert.deepEqual(state.calls, ['read:missing', 'read:card-a', 'prompt', 'read:card-a', 'prompt']);
});

test('unavailable storage does not synthesize preferences or run reconciliation', async () => {
  const { state, service } = fixture();
  state.readFault = true;
  assert.deepEqual(await service.load('card-a'), { status: 'unavailable', accountId: 'card-a' });
  assert.deepEqual(await service.reconcile('card-a'), { status: 'unavailable', accountId: 'card-a' });
  assert.deepEqual(state.calls, ['read:card-a', 'read:card-a']);
});

test('one admission queue serializes saves across accounts, stale drafts fail without native effects', async () => {
  const { state, service } = fixture();
  const [a, stale, b, loaded] = await Promise.all([
    service.save(command()), service.save(command('card-a', 0, 'stale')),
    service.save(command('card-b')), service.load('card-a'),
  ]);
  assert.equal(a.status, 'confirmed');
  assert.equal(stale.status, 'save-unconfirmed');
  assert.equal(b.status, 'confirmed');
  assert.equal(loaded.status, 'loaded');
  assert.equal(loaded.preferences.revision, 1);
  assert.deepEqual(state.calls, ['save:card-a', 'reconcile:card-a', 'read:card-a', 'save:card-a',
    'save:card-b', 'reconcile:card-b', 'read:card-b', 'read:card-a']);
});

test('malformed commands and target identities are rejected before admission', () => {
  const { state, service } = fixture();
  for (const patch of [{ rules: null }, { expectedRevision: -1 }, { expectedDueDay: 32 }, { operationKey: '' }, { payloadVersion: 2 }, { extra: true }]) {
    assert.throws(() => service.save({ ...command(), ...patch }));
  }
  assert.throws(() => service.load(''));
  assert.throws(() => service.reconcile(' card-a'));
  assert.throws(() => service.requestPermission(null));
  assert.deepEqual(state.calls, []);
});
