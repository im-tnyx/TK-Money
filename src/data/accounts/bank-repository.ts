import { BANK_CREATE_PAYLOAD_VERSION, type BankCreateSnapshot } from '../../domain/accounts/bank/create-codec';
import { planAccountOpening } from '../../domain/ledger/opening';
import type { SqliteValue, WriteSession } from '../sqlite/database';
import { loadVerifiedSharedHistory, loadVerifiedV4SharedHistory, loadVerifiedV5SharedHistory, loadVerifiedV6SharedHistory, loadVerifiedV7SharedHistory, loadVerifiedV8SharedHistory, loadVerifiedV9SharedHistory, loadVerifiedV10SharedHistory, planVerifiedV6BasicOpening, requireSharedEvidence } from './shared-storage-evidence';

async function insert(session: WriteSession, sql: string, params: readonly SqliteValue[]): Promise<void> {
  requireSharedEvidence((await session.run(sql, params)).changes === 1);
}

/** Trusted shared-journal writer only. The dispatcher must verify the exact
 * prepared slot in the SAME transaction before calling; no independent writer.
 * The caller must atomically update and verify the committed slot afterward. */
export async function writeBankCreateInSession(session: WriteSession, snapshot: BankCreateSnapshot, version: 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 = 3): Promise<string> {
  const { command, plan } = snapshot;
  const verified = version === 10 ? await loadVerifiedV10SharedHistory(session) : version === 9 ? await loadVerifiedV9SharedHistory(session) : version === 8 ? await loadVerifiedV8SharedHistory(session) : version === 7 ? await loadVerifiedV7SharedHistory(session) : version === 6 ? await loadVerifiedV6SharedHistory(session) : version === 5 ? await loadVerifiedV5SharedHistory(session) :
    version === 4 ? await loadVerifiedV4SharedHistory(session) : await loadVerifiedSharedHistory(session);
  requireSharedEvidence(!verified.receipts.some(row => row.operation_key === command.operationKey ||
    row.operation_key === command.opening?.operationKey || row.result_account_id === command.accountId));
  requireSharedEvidence(!verified.history.events.some(event => event.header.operationKey === command.operationKey));
  requireSharedEvidence(command.paymentModes.every(mode => !verified.modeIds.has(mode.id)));
  if (version >= 4) {
    requireSharedEvidence(!verified.reservedKeys.has(command.operationKey) &&
      (command.opening === null || !verified.reservedKeys.has(command.opening.operationKey)) &&
      command.paymentModes.every(mode => !verified.modeOwners.has(mode.id)));
  }
  const { id, name, type, currency } = plan.account;
  const result = version >= 6 ? planVerifiedV6BasicOpening(verified, plan) :
    planAccountOpening({ id, name, type, currency }, plan.amount, plan.opening, verified.history.accounts, verified.history.events);
  const account = result.account;
  await insert(session, 'INSERT INTO accounts(id,name,type,currency,status) VALUES (?,?,?,?,?)', [account.id, account.name, account.type, account.currency, account.status]);
  if (result.opening) {
    const { header, entries } = result.opening;
    await insert(session, 'INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)',
      [header.id, header.kind, header.effectiveDate, header.recordedAt, header.operationKey]);
    for (const entry of entries) await insert(session, 'INSERT INTO ledger_entries(id,event_id,account_id,currency,minor_units) VALUES (?,?,?,?,?)',
      [entry.id, entry.eventId, entry.accountId, entry.money.currency, entry.money.minorUnits]);
  }
  for (const [position, mode] of command.paymentModes.entries()) {
    await insert(session, 'INSERT INTO bank_payment_modes(mode_id,account_id,owner_type,kind,nickname,position) VALUES (?,?,?,?,?,?)',
      [mode.id, account.id, 'bank', mode.kind, mode.name, position]);
  }
  await insert(session, 'INSERT INTO account_create_operations(operation_key,payload_version,canonical_payload,result_account_id) VALUES (?,?,?,?)',
    [command.operationKey, BANK_CREATE_PAYLOAD_VERSION, snapshot.canonicalPayload, account.id]);
  await insert(session, 'INSERT INTO bank_create_evidence(operation_key,command_json) VALUES (?,?)',
    [command.operationKey, snapshot.json]);
  return account.id;
}
