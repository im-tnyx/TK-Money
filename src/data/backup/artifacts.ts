import { backupDigest, openBackup, sealBackup, type BackupPayload } from './container';
export type BackupFileInfo = Readonly<{ id: string; bytes: number; status: 'not-rechecked' | 'incomplete' }>;
export type BackupFiles = Readonly<{
  list(): Promise<readonly BackupFileInfo[]>;
  create(id: string, content: string): Promise<void>;
  finalize(id: string): Promise<void>;
  read(id: string, stage: 'incomplete' | 'final'): Promise<string>;
}>;
/** No password or payload retained in snapshots. No automatic retry after uncertain finalization. */
export function createBackupArtifacts(files: BackupFiles, random: (size: number) => Promise<Uint8Array>) {
  let busy = false;
  return Object.freeze({
    history: () => files.list(),
    async create(capture: () => Promise<BackupPayload>, password: string, progress: (phase: string) => void) {
      if (busy) throw new Error('Backup already running');
      busy = true;
      const report = (phase: string) => { try { progress(phase); } catch { /* presentation cannot interrupt storage */ } };
      try {
        report('Capturing consistent snapshot…');
        const payload = await capture();
        report('Encrypting backup…');
        const content = await sealBackup(payload, password, random);
        const idBytes = await random(16);
        if (!(idBytes instanceof Uint8Array) || idBytes.length !== 16) throw new Error('Secure random unavailable');
        const id = Array.from(idBytes, v => v.toString(16).padStart(2, '0')).join('');
        report('Writing encrypted backup…');
        await files.create(id, content);
        async function verify(stage: 'incomplete' | 'final') {
          const written = await files.read(id, stage);
          if (written !== content) throw new Error('Backup read-back differs');
          const decoded = await openBackup(written, password);
          if (JSON.stringify(decoded) !== JSON.stringify(payload)) throw new Error('Backup payload differs');
          return written;
        }
        report('Verifying incomplete backup…');
        await verify('incomplete');
        // Move exactly once. A missing response is not permission to repeat it.
        await files.finalize(id);
        report('Verifying saved backup…');
        const written = await verify('final');
        return Object.freeze({ id, createdAt: payload.createdAt, bytes: written.length, digest: backupDigest(written) });
      } finally { busy = false; }
    },
  });
}
