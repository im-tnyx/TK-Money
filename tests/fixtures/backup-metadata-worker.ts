import { createNativeBackupMetadata } from '../../src/platform/backup/native-backup-metadata';
import { createDurableCloudJournal } from '../../src/data/backup/durable-cloud-journal';
import { candidateAdmission, hostSqlite } from './backup-candidate';
async function main() {
const database = hostSqlite(process.argv[2]);
try {
  const port = await createNativeBackupMetadata(database);
  const manager = createDurableCloudJournal(candidateAdmission(), port, work => work(new Uint8Array(32).fill(21)));
  const { journal } = await manager.fenceRuntime();
  const claimed = await journal.claim({ version: 1, operationId: process.argv[3], provider: 'google-drive', accountId: 'synthetic-account',
    connectionId: 'synthetic-connection', phase: 'claimed', artifactId: null, digest: null, createdAt: null, remoteId: null });
  process.stdout.write(claimed ? 'claimed' : 'refused');
} catch { process.stdout.write('fenced'); } finally { await database.closeAsync(); }

}
void main();
