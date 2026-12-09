import { validateAccountId } from '../../domain/accounts/account-validation';
import { BANK_CREATE_PAYLOAD_VERSION, verifyBankCreateEvidence, type BankCreateSnapshot } from '../../domain/accounts/bank/create-codec';
import { projectLedgerBalances } from '../../domain/ledger/balance';
import { validateOperationKey } from '../../domain/ledger/operation-key';
import type { ReadSession } from '../sqlite/database';
import { loadBasicHistory } from './basic-history';
import { verifyCashReceipt, type AccountCreateReceipt } from './cash-storage-evidence';

type BankEvidenceRow = { operation_key: string; command_json: string };
type ModeRow = { mode_id: string; account_id: string; owner_type: string; kind: string; nickname: string; position: number };

export function requireSharedEvidence(condition: unknown): asserts condition {
  if (!condition) throw new Error('Shared account evidence inconsistent');
}

/** C3c accepts only Cash and Bank, with one receipt per account and complete
 * original Bank evidence. Bank lifecycle is not yet admitted; current Bank
 * metadata must equal its original snapshot until that separate contract exists. */
async function loadVerifiedCreationHistory(session: ReadSession, version: 3 | 4) {
  requireSharedEvidence((await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version === version);
  requireSharedEvidence((await session.first<{ foreign_keys: number }>('PRAGMA foreign_keys', []))?.foreign_keys === 1);
  requireSharedEvidence(await session.first('PRAGMA foreign_key_check', []) === null);
  const history = await loadBasicHistory(session);
  const projection = projectLedgerBalances(history.accounts, history.events);
  const accounts = new Map(history.accounts.map(account => [account.id, account]));
  requireSharedEvidence(history.accounts.every(account => account.type === 'cash' || account.type === 'bank'));
  const receipts = await session.all<AccountCreateReceipt>('SELECT operation_key,payload_version,canonical_payload,result_account_id FROM account_create_operations', []);
  const evidence = await session.all<BankEvidenceRow>('SELECT operation_key,command_json FROM bank_create_evidence', []);
  const modes = await session.all<ModeRow>('SELECT mode_id,account_id,owner_type,kind,nickname,position FROM bank_payment_modes ORDER BY account_id,position', []);
  requireSharedEvidence(receipts.length === accounts.size);
  const originals = new Map(evidence.map(row => [row.operation_key, row.command_json]));
  requireSharedEvidence(originals.size === evidence.length);
  const bankSnapshots = new Map<string, BankCreateSnapshot>();
  const seenAccounts = new Set<string>();
  const seenKeys = new Set<string>();
  const seenModes = new Set<string>();
  const eventKeys = new Set(history.events.map(event => event.header.operationKey));
  for (const row of receipts) {
    const account = accounts.get(validateAccountId(row.result_account_id));
    const key = validateOperationKey(row.operation_key);
    requireSharedEvidence(account && !seenAccounts.has(account.id) && !seenKeys.has(key) && !eventKeys.has(key));
    seenAccounts.add(account.id); seenKeys.add(key);
    if (account.status === 'archived') {
      requireSharedEvidence(projection.accounts.find(item => item.accountId === account.id)?.balance.minorUnits === 0);
    }
    if (account.type === 'cash') {
      requireSharedEvidence(!originals.has(key));
      verifyCashReceipt(history, account, row);
      continue;
    }
    requireSharedEvidence(row.payload_version === BANK_CREATE_PAYLOAD_VERSION && originals.has(key));
    const snapshot = verifyBankCreateEvidence(row.payload_version, row.canonical_payload, originals.get(key));
    const { command, plan } = snapshot;
    requireSharedEvidence(command.accountId === account.id && command.operationKey === key &&
      command.currency === account.currency && command.name === account.name && account.status === 'active');
    const ownedModes = modes.filter(mode => mode.account_id === account.id);
    requireSharedEvidence(ownedModes.length === command.paymentModes.length);
    command.paymentModes.forEach((mode, position) => {
      const stored = ownedModes[position];
      requireSharedEvidence(stored.mode_id === mode.id && stored.owner_type === 'bank' && stored.position === position &&
        stored.kind === mode.kind && stored.nickname === mode.name && !seenModes.has(mode.id));
      seenModes.add(mode.id);
    });
    const openings = history.events.filter(event => event.header.kind === 'opening' && event.entries[0].accountId === account.id);
    if (command.opening === null) requireSharedEvidence(openings.length === 0);
    else {
      requireSharedEvidence(openings.length === 1);
      const event = openings[0]; const opening = command.opening; const entry = event.entries[0];
      requireSharedEvidence(event.header.id === opening.eventId && event.header.operationKey === opening.operationKey &&
        event.header.effectiveDate === command.effectiveDate && event.header.recordedAt === opening.recordedAt &&
        entry.id === opening.entryId && entry.money.currency === command.currency && entry.money.minorUnits === plan.amount.minorUnits);
    }
    bankSnapshots.set(account.id, snapshot);
  }
  requireSharedEvidence(seenAccounts.size === accounts.size && bankSnapshots.size === evidence.length && seenModes.size === modes.length);
  return { history, projection, receipts, bankSnapshots, modeIds: seenModes };
}
/** Existing shared runtime still admits V3 only. */
export function loadVerifiedSharedHistory(session: ReadSession) {
  return loadVerifiedCreationHistory(session, 3);
}

/** Read-only pre-activation V4 verification, not a lifecycle receipt decoder.
 * A nonempty operation log or changed creation metadata fails closed until the
 * next slice can independently reconstruct and verify the lifecycle history. */
export async function verifyPristineBankLifecycleHistory(session: ReadSession): Promise<void> {
  await loadVerifiedCreationHistory(session, 4);
  requireSharedEvidence(await session.first('SELECT 1 FROM pending_account_create LIMIT 1', []) === null);
  requireSharedEvidence(await session.first('SELECT 1 FROM bank_lifecycle_operations LIMIT 1', []) === null);
  type Identity = { mode_id: string; account_id: string; owner_type: string };
  const stored = await session.all<Identity>('SELECT mode_id,account_id,owner_type FROM bank_mode_identities ORDER BY mode_id', []);
  const live = await session.all<Identity>('SELECT mode_id,account_id,owner_type FROM bank_payment_modes ORDER BY mode_id', []);
  requireSharedEvidence(stored.length === live.length);
  for (let i = 0; i < live.length; i++) {
    requireSharedEvidence(stored[i].mode_id === live[i].mode_id && stored[i].account_id === live[i].account_id &&
      stored[i].owner_type === live[i].owner_type);
  }
}

export type VerifiedSharedHistory = Awaited<ReturnType<typeof loadVerifiedSharedHistory>>;
