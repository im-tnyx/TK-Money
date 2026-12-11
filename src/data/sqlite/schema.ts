/** Draft common schema only. No native connection or financial posting is enabled. */
export type Migration = Readonly<{ version: number; sql: string }>;

export const INITIAL_MIGRATIONS: readonly Migration[] = Object.freeze([Object.freeze({
  version: 1,
  sql: `
CREATE TABLE accounts (
  id TEXT NOT NULL PRIMARY KEY CHECK(length(id) > 0),
  name TEXT NOT NULL CHECK(length(trim(name)) > 0),
  type TEXT NOT NULL CHECK(type IN ('cash','bank','wallet','credit-card','loan','investment')),
  currency TEXT NOT NULL CHECK(currency IN ('INR','USD','EUR','GBP')),
  status TEXT NOT NULL CHECK(status IN ('active','archived')),
  UNIQUE(id, currency)
) STRICT;
CREATE INDEX accounts_type_status ON accounts(type, status);
CREATE TABLE ledger_events (
  id TEXT NOT NULL PRIMARY KEY CHECK(length(id) > 0),
  kind TEXT NOT NULL CHECK(kind IN ('opening','income','expense','transfer','reversal')),
  effective_date TEXT NOT NULL CHECK(length(effective_date) = 10),
  recorded_at TEXT NOT NULL CHECK(length(recorded_at) = 24),
  operation_key TEXT NOT NULL UNIQUE CHECK(length(operation_key) > 0),
  original_event_id TEXT UNIQUE REFERENCES ledger_events(id) DEFERRABLE INITIALLY DEFERRED,
  replacement_event_id TEXT UNIQUE REFERENCES ledger_events(id) DEFERRABLE INITIALLY DEFERRED,
  replaces_event_id TEXT UNIQUE REFERENCES ledger_events(id) DEFERRABLE INITIALLY DEFERRED,
  CHECK((kind = 'reversal' AND original_event_id IS NOT NULL AND replaces_event_id IS NULL)
    OR (kind <> 'reversal' AND original_event_id IS NULL AND replacement_event_id IS NULL)),
  CHECK(kind <> 'opening' OR replaces_event_id IS NULL),
  CHECK(original_event_id IS NULL OR original_event_id <> id),
  CHECK(replacement_event_id IS NULL OR (replacement_event_id <> id AND replacement_event_id <> original_event_id)),
  CHECK(replaces_event_id IS NULL OR replaces_event_id <> id)
) STRICT;
CREATE TABLE ledger_entries (
  id TEXT NOT NULL PRIMARY KEY CHECK(length(id) > 0),
  event_id TEXT NOT NULL REFERENCES ledger_events(id),
  account_id TEXT NOT NULL,
  currency TEXT NOT NULL,
  minor_units INTEGER NOT NULL CHECK(minor_units BETWEEN -9007199254740991 AND 9007199254740991 AND minor_units <> 0),
  FOREIGN KEY(account_id, currency) REFERENCES accounts(id, currency)
) STRICT;
CREATE INDEX ledger_entries_account ON ledger_entries(account_id);
CREATE INDEX ledger_entries_event ON ledger_entries(event_id);
CREATE TABLE account_create_operations (
  operation_key TEXT NOT NULL PRIMARY KEY CHECK(length(operation_key) > 0),
  payload_version INTEGER NOT NULL CHECK(payload_version > 0 AND payload_version <= 9007199254740991),
  canonical_payload TEXT NOT NULL CHECK(length(canonical_payload) > 0),
  result_account_id TEXT NOT NULL UNIQUE REFERENCES accounts(id)
) STRICT;
`,
})]);
