import { BANK_LIFECYCLE_MIGRATIONS } from './bank-lifecycle-migrations';
import type { Migration } from './schema';

/** Isolated V5 candidate: durable, mutually exclusive lifecycle intent.
 * Earlier migration bytes remain unchanged. No native activation. */
export const BANK_LIFECYCLE_JOURNAL_MIGRATIONS: readonly Migration[] = Object.freeze([
  ...BANK_LIFECYCLE_MIGRATIONS,
  Object.freeze({ version: 5, sql: `
CREATE TABLE account_v5_empty_create_guard (n INTEGER NOT NULL CHECK(n=0)) STRICT;
INSERT INTO account_v5_empty_create_guard SELECT COUNT(*) FROM pending_account_create;
DROP TABLE account_v5_empty_create_guard;
CREATE TABLE pending_bank_lifecycle (
  slot_id INTEGER NOT NULL PRIMARY KEY CHECK(slot_id=1),
  journal_version INTEGER NOT NULL CHECK(journal_version=1),
  payload_version INTEGER NOT NULL CHECK(payload_version=1),
  operation_key TEXT NOT NULL UNIQUE CHECK(length(operation_key)>0),
  account_id TEXT NOT NULL,
  owner_type TEXT NOT NULL CHECK(owner_type='bank'),
  command_json TEXT NOT NULL CHECK(length(command_json)>0),
  phase TEXT NOT NULL CHECK(phase IN ('prepared','committed')),
  result_operation_key TEXT REFERENCES bank_lifecycle_operations(operation_key),
  FOREIGN KEY(account_id,owner_type) REFERENCES accounts(id,type),
  CHECK((phase='prepared' AND result_operation_key IS NULL) OR
    (phase='committed' AND result_operation_key IS NOT NULL AND result_operation_key=operation_key))
) STRICT;
CREATE TRIGGER bank_pending_insert_guard BEFORE INSERT ON pending_bank_lifecycle
WHEN NEW.phase<>'prepared'
  OR EXISTS (SELECT 1 FROM pending_bank_lifecycle)
  OR EXISTS (SELECT 1 FROM pending_account_create)
  OR EXISTS (SELECT 1 FROM account_create_operations WHERE operation_key=NEW.operation_key)
  OR EXISTS (SELECT 1 FROM ledger_events WHERE operation_key=NEW.operation_key)
  OR EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
  OR NOT EXISTS (SELECT 1 FROM accounts WHERE id=NEW.account_id AND type='bank' AND status='active')
BEGIN SELECT RAISE(ABORT,'Bank lifecycle intent admission'); END;
CREATE TRIGGER bank_pending_update_guard BEFORE UPDATE ON pending_bank_lifecycle
WHEN OLD.phase<>'prepared' OR NEW.phase<>'committed'
  OR NEW.slot_id<>OLD.slot_id OR NEW.journal_version<>OLD.journal_version OR NEW.payload_version<>OLD.payload_version
  OR NEW.operation_key<>OLD.operation_key OR NEW.account_id<>OLD.account_id OR NEW.owner_type<>OLD.owner_type
  OR NEW.command_json<>OLD.command_json
  OR NOT EXISTS (SELECT 1 FROM bank_lifecycle_operations r WHERE r.operation_key=NEW.operation_key
    AND r.account_id=NEW.account_id AND r.payload_version=NEW.payload_version AND r.command_json=NEW.command_json)
BEGIN SELECT RAISE(ABORT,'Bank lifecycle intent transition'); END;
CREATE TRIGGER bank_pending_delete_guard BEFORE DELETE ON pending_bank_lifecycle
WHEN (OLD.phase='prepared' AND EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=OLD.operation_key))
  OR (OLD.phase='committed' AND NOT EXISTS (SELECT 1 FROM bank_lifecycle_operations r WHERE r.operation_key=OLD.operation_key
    AND r.account_id=OLD.account_id AND r.payload_version=OLD.payload_version AND r.command_json=OLD.command_json))
BEGIN SELECT RAISE(ABORT,'Bank lifecycle intent recovery'); END;
CREATE TRIGGER bank_lifecycle_v5_insert_guard BEFORE INSERT ON bank_lifecycle_operations
WHEN NOT EXISTS (SELECT 1 FROM pending_bank_lifecycle p WHERE p.phase='prepared' AND p.operation_key=NEW.operation_key
  AND p.account_id=NEW.account_id AND p.payload_version=NEW.payload_version AND p.command_json=NEW.command_json)
BEGIN SELECT RAISE(ABORT,'Bank lifecycle intent required'); END;
CREATE TRIGGER pending_create_v5_insert_guard BEFORE INSERT ON pending_account_create
WHEN EXISTS (SELECT 1 FROM pending_bank_lifecycle)
BEGIN SELECT RAISE(ABORT,'Bank lifecycle recovery required'); END;
CREATE TRIGGER pending_create_v5_update_guard BEFORE UPDATE ON pending_account_create
WHEN EXISTS (SELECT 1 FROM pending_bank_lifecycle)
BEGIN SELECT RAISE(ABORT,'Bank lifecycle recovery required'); END;
CREATE TRIGGER create_v5_insert_guard BEFORE INSERT ON account_create_operations
WHEN EXISTS (SELECT 1 FROM pending_bank_lifecycle)
BEGIN SELECT RAISE(ABORT,'Bank lifecycle recovery required'); END;
CREATE TRIGGER ledger_v5_insert_guard BEFORE INSERT ON ledger_events
WHEN EXISTS (SELECT 1 FROM pending_bank_lifecycle)
BEGIN SELECT RAISE(ABORT,'Bank lifecycle recovery required'); END;
` }),
]);
