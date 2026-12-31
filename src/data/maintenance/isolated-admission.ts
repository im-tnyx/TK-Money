/** An isolated owner capability for synthetic maintenance validation. Production
 * financial, preference, reminder and backup owners do not use this issuer.
 * No native identity, process lock or durable generation is inferred here. */
export function createIsolatedMaintenanceAdmission() {
  let generation = 0, active = 0, held = false, replacedBy: string | null = null;
  function assertWriterAllowed(issued: number) {
    if (held || issued !== generation) throw new Error('Stale or blocked maintenance capability');
  }
  return Object.freeze({
    capability() {
      const issued = generation;
      return Object.freeze({
        async run<T>(work: (check: () => void) => Promise<T>): Promise<T> {
          assertWriterAllowed(issued);
          active++;
          try {
            const check = () => assertWriterAllowed(issued);
            check();
            const value = await work(check);
            check();
            return value;
          } finally { active--; }
        },
      });
    },
    claimExclusive() {
      if (active !== 0) throw new Error('Financial operation active');
      held = true;
    },
    isCurrent: () => held,
    releaseVerified() {
      if (!held) throw new Error('Maintenance owner unavailable');
      held = false;
    },
    replaceGeneration(operationId: string) {
      if (!held || !/^[a-f0-9]{32}$/.test(operationId)) throw new Error('Maintenance owner unavailable');
      if (replacedBy === operationId) return generation;
      if (replacedBy !== null) throw new Error('Generation already replaced');
      generation++;
      replacedBy = operationId;
      return generation;
    },
    generation: () => generation,
    active: () => active,
  });
}
