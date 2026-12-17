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
  return createVerifiedBackupArtifacts(files, {
    seal: (payload, password) => sealBackup(payload, password, random),
    open: openBackup,
    async identity() {
      const bytes = await random(16);
      try {
        if (!(bytes instanceof Uint8Array) || bytes.length !== 16) throw new Error('Secure random unavailable');
        return Array.from(bytes, v => v.toString(16).padStart(2, '0')).join('');
      } finally { bytes.fill(0); }
    },
  });
}
/** Shared v1/v2 artifact lifecycle. The codec is admitted by its composition owner. */
export function createVerifiedBackupArtifacts<Credential>(files: BackupFiles, codec: {
  seal(payload: BackupPayload, credential: Credential): Promise<string>;
  open(raw: string, credential: Credential): Promise<BackupPayload>;
  identity(raw: string): Promise<string>;
}) {
  let busy = false;
  return Object.freeze({
    history: () => files.list(),
    async create(capture: () => Promise<BackupPayload>, password: Credential, progress: (phase: string) => void) {
      if (busy) throw new Error('Backup already running');
      busy = true;
      const report = (phase: string) => { try { progress(phase); } catch { /* presentation cannot interrupt storage */ } };
      try {
        report('Capturing consistent snapshot…');
        const payload = await capture();
        report('Encrypting backup…');
        const content = await codec.seal(payload, password);
        const id = await codec.identity(content);
        if (!/^[a-f0-9]{32}$/.test(id)) throw new Error('Invalid backup identity');
        report('Writing encrypted backup…');
        await files.create(id, content);
        async function verify(stage: 'incomplete' | 'final') {
          const written = await files.read(id, stage);
          if (written !== content) throw new Error('Backup read-back differs');
          const decoded = await codec.open(written, password);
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
