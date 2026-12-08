import { normalizeAccountName, requireAccountFields, validateAccountId } from '../../domain/accounts/account-validation';
import { CASH_CREATE_PAYLOAD_VERSION } from '../../domain/accounts/cash/create-command';
import { projectLedgerBalances } from '../../domain/ledger/balance';
import { validateEffectiveDate } from '../../domain/ledger/financial-date';
import { validateOperationKey } from '../../domain/ledger/operation-key';
import { createMoney } from '../../domain/money/money';
import { loadBasicHistory } from '../accounts/basic-history';
import { inspectCashJournalInSession } from '../accounts/cash-journal';
import { ACCOUNT_JOURNAL_MIGRATIONS } from './account-journal-migrations';
import { createSqliteDatabase, SqliteFoundationError, type ReadSession, type SqliteDriver } from './database';

type SchemaRow = { name: string; type: string; sql: string };
type Receipt = { operation_key: string; payload_version: number; canonical_payload: string; result_account_id: string };

function requireConsistent(value: unknown): asserts value {
  if (!value) throw new SqliteFoundationError('unsupported-schema');
}

/** Only parse the repository's fixed, trusted migration statements. This is not a
 * general SQL parser. Unknown statement shapes fail closed, never normalize stored DDL. */
function expectedSchema(version: 2 | 3): Map<string, SchemaRow> {
  const expected = new Map<string, SchemaRow>();
  for (const migration of ACCOUNT_JOURNAL_MIGRATIONS.slice(0, version)) {
    const statements = migration.sql.trim().split(/(?=^(?:CREATE |INSERT |DROP )\b)/m).map(sql => sql.trim()).filter(Boolean);
    for (const sql of statements) {
      const create = /^CREATE (?:UNIQUE )?(TABLE|INDEX|TRIGGER) ([a-z_][a-z0-9_]*)(?:\s|\()/.exec(sql);
      const drop = /^DROP TABLE ([a-z_][a-z0-9_]*);$/.exec(sql);
      if (create) {
        requireConsistent(!expected.has(create[2]) && sql.endsWith(';'));
        expected.set(create[2], { name: create[2], type: create[1].toLowerCase(), sql: sql.slice(0, -1) });
      } else if (drop) {
        requireConsistent(expected.delete(drop[1]));
      } else {
        requireConsistent(sql === 'INSERT INTO account_v3_empty_cash_guard SELECT COUNT(*) FROM pending_cash_create;');
      }
    }
  }
  return expected;
}

async function verifySchema(session: ReadSession, version: 2 | 3): Promise<void> {
  const expected = expectedSchema(version);
  const rows = await session.all<SchemaRow>("SELECT name,type,sql FROM sqlite_schema WHERE substr(name,1,7) <> 'sqlite_'", []);
  requireConsistent(rows.length === expected.size);
  for (const row of rows) {
    const known = expected.get(row.name);
    requireConsistent(known && row.type === known.type && row.sql === known.sql);
    expected.delete(row.name);
  }
  requireConsistent(expected.size === 0);
  requireConsistent((await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version === version);
  requireConsistent(await session.first('PRAGMA foreign_key_check', []) === null);
  const integrity = await session.all<{ quick_check: string }>('PRAGMA quick_check', []);
  requireConsistent(integrity.length === 1 && integrity[0].quick_check === 'ok');
}

/** Verify immutable Cash receipt semantics independently of current renamed metadata.
 * No new-write name/amount caps and no fabrication of original opening identities. */
async function verifyCashHistory(session: ReadSession): Promise<void> {
  const history = await loadBasicHistory(session);
  const projection = projectLedgerBalances(history.accounts, history.events);
  const accounts = new Map(history.accounts.map(account => [account.id, account]));
  requireConsistent(history.accounts.every(account => account.type === 'cash'));
  for (const account of history.accounts) {
    if (account.status === 'archived') requireConsistent(projection.accounts.find(row => row.accountId === account.id)?.balance.minorUnits === 0);
  }
  const receipts = await session.all<Receipt>('SELECT operation_key,payload_version,canonical_payload,result_account_id FROM account_create_operations', []);
  requireConsistent(receipts.length === accounts.size);
  const seen = new Set<string>();
  const eventKeys = new Set(history.events.map(event => event.header.operationKey));
  for (const row of receipts) {
    const id = validateAccountId(row.result_account_id);
    const account = accounts.get(id);
    requireConsistent(account && !seen.has(id) && row.payload_version === CASH_CREATE_PAYLOAD_VERSION && typeof row.canonical_payload === 'string');
    requireConsistent(!eventKeys.has(validateOperationKey(row.operation_key)));
    const raw = requireAccountFields(JSON.parse(row.canonical_payload), ['kind', 'name', 'currency', 'openingMinorUnits', 'effectiveDate']);
    const name = normalizeAccountName(raw.name);
    const amount = createMoney(raw.currency, raw.openingMinorUnits);
    const effectiveDate = validateEffectiveDate(raw.effectiveDate);
    requireConsistent(raw.kind === 'cash' && amount.currency === account.currency && amount.minorUnits >= 0);
    requireConsistent(row.canonical_payload === JSON.stringify({ kind: 'cash', name, currency: amount.currency, openingMinorUnits: amount.minorUnits, effectiveDate }));
    const openings = history.events.filter(event => event.header.kind === 'opening' && event.entries[0].accountId === id);
    if (amount.minorUnits === 0) requireConsistent(openings.length === 0);
    else {
      requireConsistent(openings.length === 1);
      const event = openings[0];
      requireConsistent(event.header.effectiveDate === effectiveDate && event.entries[0].money.minorUnits === amount.minorUnits &&
        event.entries[0].money.currency === amount.currency);
    }
    seen.add(id);
  }
}

async function verifyV3Foundation(session: ReadSession): Promise<void> {
  await verifySchema(session, 3);
  await verifyCashHistory(session);
  // This slice deliberately admits only the Cash-only empty shared-slot foundation.
  // The next isolated recovery slice will validate occupied V3 slots; Bank remains disabled.
  for (const table of ['pending_account_create', 'bank_payment_modes', 'bank_create_evidence']) {
    requireConsistent(await session.first('SELECT 1 FROM ' + table + ' LIMIT 1', []) === null);
  }
}

/** Isolated V3 preflight candidate. Never use for the live native opener yet.
 * The caller supplies an exclusively owned synthetic fixture connection. On
 * migration-pending the manager rolls back/closes; resolve using the existing
 * explicit V2 recovery path before attempting upgrade again. No automatic recovery. */
export function createGuardedAccountUpgradeDatabase(open: () => Promise<SqliteDriver>) {
  return createSqliteDatabase(open, ACCOUNT_JOURNAL_MIGRATIONS, {
    async beforeMigrations(session, version) {
      if (version === 0) return; // Manager already rejects nonempty version-zero schema.
      if (version === 3) { await verifyV3Foundation(session); return; }
      requireConsistent(version === 2);
      await verifySchema(session, 2);
      await verifyCashHistory(session);
      const state = await inspectCashJournalInSession(session);
      if (state.status !== 'empty') throw new SqliteFoundationError('migration-pending');
    },
    async afterMigrations(session, version) {
      requireConsistent(version === 3);
      await verifyV3Foundation(session);
    },
  });
}
