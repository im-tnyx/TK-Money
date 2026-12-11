import { INITIAL_MIGRATIONS, type Migration } from './schema';

/** Opt-in synthetic candidate. Keep the default v1 plan and native smoke unchanged. */
export const CASH_JOURNAL_MIGRATIONS: readonly Migration[] = Object.freeze([
  ...INITIAL_MIGRATIONS,
  Object.freeze({ version: 2, sql: `
CREATE TABLE pending_cash_create (
  slot_id INTEGER NOT NULL PRIMARY KEY CHECK(slot_id = 1),
  journal_version INTEGER NOT NULL CHECK(journal_version = 1),
  operation_key TEXT NOT NULL UNIQUE CHECK(length(operation_key) > 0),
  command_json TEXT NOT NULL CHECK(length(command_json) > 0),
  payload_version INTEGER NOT NULL CHECK(payload_version = 1),
  canonical_payload TEXT NOT NULL CHECK(length(canonical_payload) > 0),
  phase TEXT NOT NULL CHECK(phase IN ('prepared','committed')),
  result_account_id TEXT REFERENCES accounts(id),
  CHECK((phase = 'prepared' AND result_account_id IS NULL) OR
        (phase = 'committed' AND result_account_id IS NOT NULL))
) STRICT;
` }),
]);
