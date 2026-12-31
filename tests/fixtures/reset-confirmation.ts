// Test harness drives the actual five-second lifecycle with a fake monotonic
// clock. It cannot mint evidence directly and is never imported by app code.
import { createResetHold, type ResetHoldBinding } from '../../src/data/maintenance/reset-hold';
import { createMaintenanceCoordinator as actual, type MaintenancePorts } from '../../src/data/maintenance/coordinator';
export function createMaintenanceCoordinator(ports: MaintenancePorts) {
  let expected: ResetHoldBinding | null = null;
  const coordinator = actual({ ...ports, resetHoldBinding: () => expected });
  return {
    resume: coordinator.resume,
    async start(request: Parameters<typeof coordinator.start>[0], target: Parameters<typeof coordinator.start>[1]) {
      if (request.kind === 'restore' || request.typed !== 'RESET') return coordinator.start(request, target);
      expected = { operationId: request.id, kind: request.kind, uiSession: 'test-maintenance',
        databaseId: 'synthetic-fixture', generation: 3 };
      let now = 0, callback: (() => void) | undefined, result: Promise<boolean> | undefined;
      const hold = createResetHold({
        now: () => now, binding: () => expected, active: () => true, soft() {},
        schedule(next) { callback = next; return () => { callback = undefined; }; },
        confirmed(value) { result = coordinator.start({ ...request, typed: undefined, hold: value }, target); },
      });
      hold.arm(); hold.press(1);
      for (let i = 0; i < 313; i++) { now += i === 312 ? 8 : 16; callback?.(); }
      return result ? await result : false;
    },
  };
}
