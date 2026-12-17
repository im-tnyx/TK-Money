/** Evidence gaps, not a feature flag that a screen can override. No live
 * destructive native adapter is issued until these prerequisites are resolved. */
export const NATIVE_MAINTENANCE_BLOCKERS = Object.freeze([
  'Isolated device storage has not been verified for replacement or deletion.',
  'Ownership of scheduled reminders and uncertain notification cleanup is not yet verified.',
  'Recovery after interrupted Restore or Reset is not yet verified.',
  'Restart protection for open editors, callbacks and cached financial records is not yet verified.',
]);
export const nativeMaintenanceUnavailable = () => NATIVE_MAINTENANCE_BLOCKERS.join(' ');
