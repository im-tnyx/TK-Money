import { CustodyError, type createProtectedCustody } from '../../data/backup/protected-custody';
import type { V2Roots } from '../../data/backup/v2-container';

/** Reverify retained custody before native artifact/journal access, including
 * first access after reopen or foreground invalidation. Never enroll or reset. */
export async function withNativeBackupKeys<T>(custody: ReturnType<typeof createProtectedCustody>, assertWindow: () => void,
  work: (roots: V2Roots, integrity: Uint8Array, generation: string) => Promise<T>): Promise<T> {
  assertWindow();
  const phase = await custody.inspect();
  assertWindow();
  if (phase !== 'ready') throw new CustodyError('unavailable');
  return custody.withKeys(async (roots, integrity, generation) => {
    assertWindow(); const result = await work(roots, integrity, generation); assertWindow(); return result;
  });
}
