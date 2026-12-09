import { parseNewOpeningAmount } from '../../domain/money/amount-policy';
import { normalizeNewAccountName } from '../../domain/accounts/account-validation';
import { CASH_CREATE_PAYLOAD_VERSION, prepareCashCreate, type CashCreatePlanInput } from '../../domain/accounts/cash/create-command';
import { projectLedgerBalances } from '../../domain/ledger/balance';
import { planAccountOpening, planNewAccountOpening } from '../../domain/ledger/opening';
import type { CashRepository, CashCreateResult } from '../../features/accounts/application/cash-repository';
import type { createSqliteDatabase, SqliteValue, WriteSession } from '../sqlite/database';
import { loadBasicHistory } from './basic-history';
import { manageCashAccount } from './cash-lifecycle';
import { loadVerifiedV6SharedHistory, loadVerifiedV7SharedHistory, loadVerifiedV8SharedHistory, loadVerifiedV9SharedHistory, loadVerifiedV10SharedHistory, planVerifiedV6BasicOpening } from './shared-storage-evidence';

type OperationRow = { payload_version: number; canonical_payload: string; result_account_id: string };

async function replay(session: WriteSession, row: OperationRow, command: CashCreatePlanInput): Promise<CashCreateResult> {
  if (row.payload_version !== CASH_CREATE_PAYLOAD_VERSION) throw new Error('Unsupported create payload version');
  if (row.canonical_payload !== command.canonicalPayload) return Object.freeze({ status: 'conflict' });
  // Replay never runs new-account admission. Reject corrupt or unsupported stored history.
  const history = await loadBasicHistory(session);
  const account = history.accounts.find(item => item.id === row.result_account_id);
  if (!account || account.type !== 'cash' || account.currency !== command.amount.currency) throw new Error('Invalid create result');
  // The original name may have changed. Verify the original opening, not the current balance.
  const opening = history.events.filter(event => event.header.kind === 'opening' && event.entries[0].accountId === account.id);
  if (command.amount.minorUnits === 0 ? opening.length !== 0 : opening.length !== 1 ||
      opening[0].header.effectiveDate !== command.effectiveDate || opening[0].entries[0].money.currency !== command.amount.currency ||
      opening[0].entries[0].money.minorUnits !== command.amount.minorUnits) throw new Error('Invalid create opening evidence');
  return Object.freeze({ status: 'replayed', accountId: account.id });
}

async function insert(session: WriteSession, sql: string, params: readonly SqliteValue[]): Promise<void> {
  if ((await session.run(sql, params)).changes !== 1) throw new Error('Unexpected insert result');
}

type CashCreateAdmission = Readonly<{ kind: 'new-or-replay'; rawName: string; rawOpeningAmount: string }> | Readonly<{ kind: 'verified-journal' | 'verified-v6-journal' | 'verified-v7-journal' | 'verified-v8-journal' | 'verified-v9-journal' | 'verified-v10-journal' }>;

/** Trusted data-layer helper: caller owns the serialized write and admission gate.
 * Verified journal commands were admitted at stage; historical pending slots must remain recoverable. */
export async function writeCashCreateInSession(session: WriteSession, command: CashCreatePlanInput, admission: CashCreateAdmission): Promise<CashCreateResult> {
  const prior = await session.first<OperationRow>('SELECT payload_version,canonical_payload,result_account_id FROM account_create_operations WHERE operation_key=?', [command.operationKey]);
  if (prior) {
    if (admission.kind === 'verified-v6-journal' || admission.kind === 'verified-v7-journal' || admission.kind === 'verified-v8-journal' || admission.kind === 'verified-v9-journal' || admission.kind === 'verified-v10-journal') throw new Error('Cash mixed prepared receipt conflict');
    return replay(session, prior, command);
  }
  if (admission.kind === 'new-or-replay') {
    normalizeNewAccountName(admission.rawName);
    const amount = parseNewOpeningAmount('cash', command.amount.currency, admission.rawOpeningAmount);
    if (amount.minorUnits !== command.amount.minorUnits) throw new Error('Opening amount mismatch');
  }
  const { id, name, type, currency } = command.account;
  const planner = admission.kind === 'new-or-replay' ? planNewAccountOpening : planAccountOpening;
  const plan = admission.kind === 'verified-v10-journal'
    ? planVerifiedV6BasicOpening(await loadVerifiedV10SharedHistory(session), command)
    : admission.kind === 'verified-v9-journal'
    ? planVerifiedV6BasicOpening(await loadVerifiedV9SharedHistory(session), command)
    : admission.kind === 'verified-v8-journal'
    ? planVerifiedV6BasicOpening(await loadVerifiedV8SharedHistory(session), command)
    : admission.kind === 'verified-v7-journal'
    ? planVerifiedV6BasicOpening(await loadVerifiedV7SharedHistory(session), command)
    : admission.kind === 'verified-v6-journal'
    ? planVerifiedV6BasicOpening(await loadVerifiedV6SharedHistory(session), command)
    : await (async () => {
      const history = await loadBasicHistory(session);
      return planner({ id, name, type, currency }, command.amount, command.opening, history.accounts, history.events);
    })();
  const account = plan.account;
  await insert(session, 'INSERT INTO accounts(id,name,type,currency,status) VALUES (?,?,?,?,?)', [account.id, account.name, account.type, account.currency, account.status]);
  if (plan.opening) {
    const { header, entries } = plan.opening;
    await insert(session, 'INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)', [header.id, header.kind, header.effectiveDate, header.recordedAt, header.operationKey]);
    for (const entry of entries) await insert(session, 'INSERT INTO ledger_entries(id,event_id,account_id,currency,minor_units) VALUES (?,?,?,?,?)', [entry.id, entry.eventId, entry.accountId, entry.money.currency, entry.money.minorUnits]);
  }
  await insert(session, 'INSERT INTO account_create_operations(operation_key,payload_version,canonical_payload,result_account_id) VALUES (?,?,?,?)', [command.operationKey, CASH_CREATE_PAYLOAD_VERSION, command.canonicalPayload, account.id]);
  return Object.freeze({ status: 'created' as const, accountId: account.id });
}

/** Isolated Cash repository candidate. Never construct from a production connection until activation is approved. */
export function createCashRepository(database: ReturnType<typeof createSqliteDatabase>): CashRepository {
  return Object.freeze({
    async create(input) {
      const rawName = input.name;
      const rawOpeningAmount = input.openingAmount;
      const command = prepareCashCreate(input);
      return database.write(async session => {
        if ((await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version !== 1) throw new Error('Cash journal required');
        return writeCashCreateInSession(session, command, { kind: 'new-or-replay', rawName, rawOpeningAmount });
      });
    },
    manage: command => manageCashAccount(database, command),
    list: () => database.read(async session => {
      const history = await loadBasicHistory(session);
      const projection = projectLedgerBalances(history.accounts, history.events);
      const balances = new Map(projection.accounts.map(row => [row.accountId, row.balance]));
      return Object.freeze(history.accounts.filter(account => account.type === 'cash').map(account => {
        const balance = balances.get(account.id);
        if (!balance) throw new Error('Missing account balance');
        return Object.freeze({ account, balance });
      }));
    }),
  });
}
