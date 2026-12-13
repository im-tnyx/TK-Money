export type ReminderEditorTicket = Readonly<{ epoch: object | null }>;
type Lease = Readonly<{ epoch: object }>;

/** Focus and displayed-view admission for the reminder editor. A row edit or
 * operation invalidates its displayed callbacks synchronously, before React
 * renders again. Storage/native completion may update only its live epoch.
 * A new focus waits for old work to settle, then reloads the latest selection. */
export function createReminderEditorAdmission() {
  let epoch: object | null = null, displayed: ReminderEditorTicket | null = null;
  let busy: Lease | null = null;
  let queued: Readonly<{ epoch: object; read: () => void }> | null = null;
  const live = (value: object | null): value is object => value !== null && value === epoch;
  const current = (value: ReminderEditorTicket): boolean => displayed === value && live(value.epoch);
  function begin(value: object | null): Lease | null {
    if (!live(value) || busy) return null;
    displayed = null;
    busy = Object.freeze({ epoch: value });
    return busy;
  }
  return Object.freeze({
    activate(): object { epoch = {}; displayed = null; queued = null; return epoch; },
    deactivate(value: object) { if (live(value)) { epoch = null; displayed = null; queued = null; } },
    getEpoch: () => epoch,
    isBusy: () => busy !== null,
    isLive: live,
    isCurrent: current,
    display(): ReminderEditorTicket { displayed = Object.freeze({ epoch }); return displayed; },
    invalidate(value: ReminderEditorTicket): boolean {
      if (busy || !current(value)) return false;
      displayed = null; return true;
    },
    claim(value: ReminderEditorTicket): Lease | null { return current(value) ? begin(value.epoch) : null; },
    claimLoad: begin,
    requestLoad(value: object | null, read: () => void): boolean {
      if (!live(value)) return false;
      if (busy) queued = Object.freeze({ epoch: value, read });
      else read();
      return true;
    },
    release(value: Lease): boolean {
      if (busy !== value) return false;
      busy = null; displayed = null;
      const next = queued; queued = null;
      if (next && live(next.epoch)) next.read();
      return true;
    },
  });
}
