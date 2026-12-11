import { BANK_LIFECYCLE_JOURNAL_MIGRATIONS } from './bank-lifecycle-journal-migrations';
import type { Migration } from './schema';

/** Isolated V6 DDL fixture. Earlier migration bytes stay fixed. Both old slots
 * must be empty before the shared create slot is rebuilt. No native binding. */
export const CREDIT_CARD_MIGRATIONS: readonly Migration[] = Object.freeze([
  ...BANK_LIFECYCLE_JOURNAL_MIGRATIONS,
  Object.freeze({ version: 6, sql: `
CREATE TABLE account_v6_empty_slots_guard (n INTEGER NOT NULL CHECK(n=0)) STRICT;
INSERT INTO account_v6_empty_slots_guard SELECT COUNT(*) FROM pending_account_create;
INSERT INTO account_v6_empty_slots_guard SELECT COUNT(*) FROM pending_bank_lifecycle;
DROP TABLE account_v6_empty_slots_guard;
DROP TRIGGER bank_lifecycle_insert_guard;
DROP TRIGGER bank_pending_insert_guard;
DROP TRIGGER pending_lifecycle_key_insert;
DROP TRIGGER pending_lifecycle_key_update;
DROP TRIGGER pending_create_v5_insert_guard;
DROP TRIGGER pending_create_v5_update_guard;
DROP TABLE pending_account_create;
CREATE TABLE pending_account_create (
  slot_id INTEGER NOT NULL PRIMARY KEY CHECK(slot_id=1),
  journal_version INTEGER NOT NULL,
  account_kind TEXT NOT NULL CHECK(account_kind IN ('cash','bank','credit-card')),
  operation_key TEXT NOT NULL UNIQUE CHECK(length(operation_key)>0),
  command_json TEXT NOT NULL CHECK(length(command_json)>0),
  payload_version INTEGER NOT NULL,
  canonical_payload TEXT NOT NULL CHECK(length(canonical_payload)>0),
  phase TEXT NOT NULL CHECK(phase IN ('prepared','committed')),
  result_account_id TEXT,
  FOREIGN KEY(result_account_id,account_kind) REFERENCES accounts(id,type),
  CHECK((journal_version=2 AND account_kind='cash' AND payload_version=1)
    OR (journal_version=2 AND account_kind='bank' AND payload_version=2)
    OR (journal_version=3 AND account_kind='credit-card' AND payload_version=3)),
  CHECK((phase='prepared' AND result_account_id IS NULL) OR (phase='committed' AND result_account_id IS NOT NULL))
) STRICT;
CREATE TRIGGER bank_lifecycle_insert_guard BEFORE INSERT ON bank_lifecycle_operations
WHEN EXISTS (SELECT 1 FROM pending_account_create)
  OR NOT EXISTS (SELECT 1 FROM account_create_operations r JOIN bank_create_evidence e ON e.operation_key=r.operation_key
    WHERE r.result_account_id=NEW.account_id AND r.payload_version=2)
  OR EXISTS (SELECT 1 FROM account_create_operations WHERE operation_key=NEW.operation_key)
  OR EXISTS (SELECT 1 FROM ledger_events WHERE operation_key=NEW.operation_key)
  OR EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
  OR NEW.sequence<>COALESCE((SELECT sequence FROM bank_lifecycle_operations WHERE account_id=NEW.account_id ORDER BY sequence DESC LIMIT 1),0)+1
  OR NEW.expected_revision<>COALESCE((SELECT result_revision FROM bank_lifecycle_operations WHERE account_id=NEW.account_id ORDER BY sequence DESC LIMIT 1),0)
BEGIN SELECT RAISE(ABORT,'Bank lifecycle admission'); END;
CREATE TRIGGER bank_pending_insert_guard BEFORE INSERT ON pending_bank_lifecycle
WHEN NEW.phase<>'prepared'
  OR EXISTS (SELECT 1 FROM pending_bank_lifecycle)
  OR EXISTS (SELECT 1 FROM pending_account_create)
  OR EXISTS (SELECT 1 FROM account_create_operations WHERE operation_key=NEW.operation_key)
  OR EXISTS (SELECT 1 FROM ledger_events WHERE operation_key=NEW.operation_key)
  OR EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
  OR NOT EXISTS (SELECT 1 FROM accounts WHERE id=NEW.account_id AND type='bank' AND status='active')
BEGIN SELECT RAISE(ABORT,'Bank lifecycle intent admission'); END;
CREATE TRIGGER pending_lifecycle_key_insert BEFORE INSERT ON pending_account_create
WHEN EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
BEGIN SELECT RAISE(ABORT,'Lifecycle operation key reserved'); END;
CREATE TRIGGER pending_lifecycle_key_update BEFORE UPDATE OF operation_key ON pending_account_create
WHEN EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
BEGIN SELECT RAISE(ABORT,'Lifecycle operation key reserved'); END;
CREATE TRIGGER pending_create_v5_insert_guard BEFORE INSERT ON pending_account_create
WHEN EXISTS (SELECT 1 FROM pending_bank_lifecycle)
BEGIN SELECT RAISE(ABORT,'Bank lifecycle recovery required'); END;
CREATE TRIGGER pending_create_v5_update_guard BEFORE UPDATE ON pending_account_create
WHEN EXISTS (SELECT 1 FROM pending_bank_lifecycle)
BEGIN SELECT RAISE(ABORT,'Bank lifecycle recovery required'); END;
CREATE TABLE credit_card_metadata (
  account_id TEXT NOT NULL PRIMARY KEY,
  owner_type TEXT NOT NULL CHECK(owner_type='credit-card'),
  currency TEXT NOT NULL,
  credit_limit_minor INTEGER NOT NULL CHECK(credit_limit_minor BETWEEN 1 AND 9007199254740991),
  available_limit_minor INTEGER NOT NULL CHECK(available_limit_minor BETWEEN 0 AND credit_limit_minor),
  observed_at TEXT NOT NULL CHECK(length(observed_at)=24),
  observation_source TEXT NOT NULL CHECK(observation_source='manual-confirmed'),
  billing_day INTEGER NOT NULL CHECK(billing_day BETWEEN 1 AND 31),
  due_day INTEGER NOT NULL CHECK(due_day BETWEEN 1 AND 31),
  FOREIGN KEY(account_id,owner_type) REFERENCES accounts(id,type),
  FOREIGN KEY(account_id,currency) REFERENCES accounts(id,currency)
) STRICT;
CREATE TABLE credit_card_create_evidence (
  operation_key TEXT NOT NULL PRIMARY KEY REFERENCES account_create_operations(operation_key),
  command_json TEXT NOT NULL CHECK(length(command_json)>0)
) STRICT;
CREATE TRIGGER card_metadata_insert_guard BEFORE INSERT ON credit_card_metadata
WHEN EXISTS (SELECT 1 FROM credit_card_metadata WHERE account_id=NEW.account_id)
BEGIN SELECT RAISE(ABORT,'Immutable Card metadata'); END;
CREATE TRIGGER card_metadata_update BEFORE UPDATE ON credit_card_metadata
BEGIN SELECT RAISE(ABORT,'Immutable Card metadata'); END;
CREATE TRIGGER card_metadata_delete BEFORE DELETE ON credit_card_metadata
BEGIN SELECT RAISE(ABORT,'Immutable Card metadata'); END;
CREATE TRIGGER card_receipt_insert_guard BEFORE INSERT ON account_create_operations
WHEN EXISTS (SELECT 1 FROM account_create_operations r WHERE r.payload_version=3
  AND (r.operation_key=NEW.operation_key OR r.result_account_id=NEW.result_account_id))
  OR (NEW.payload_version=3 AND (EXISTS (SELECT 1 FROM account_create_operations r
    WHERE r.operation_key=NEW.operation_key OR r.result_account_id=NEW.result_account_id)
    OR NOT EXISTS (SELECT 1 FROM accounts a JOIN credit_card_metadata m ON m.account_id=a.id
      WHERE a.id=NEW.result_account_id AND a.type='credit-card' AND a.status='active')
    OR NOT EXISTS (SELECT 1 FROM pending_account_create p WHERE p.account_kind='credit-card'
      AND p.phase='prepared' AND p.operation_key=NEW.operation_key AND p.payload_version=3
      AND p.canonical_payload=NEW.canonical_payload)))
  OR (NEW.payload_version<>3 AND EXISTS (SELECT 1 FROM accounts a WHERE a.id=NEW.result_account_id AND a.type='credit-card'))
BEGIN SELECT RAISE(ABORT,'Card receipt admission'); END;
CREATE TRIGGER card_receipt_update BEFORE UPDATE ON account_create_operations
WHEN OLD.payload_version=3 OR NEW.payload_version=3
  OR EXISTS (SELECT 1 FROM accounts a WHERE a.id=NEW.result_account_id AND a.type='credit-card')
BEGIN SELECT RAISE(ABORT,'Immutable Card receipt'); END;
CREATE TRIGGER card_receipt_delete BEFORE DELETE ON account_create_operations
WHEN OLD.payload_version=3
BEGIN SELECT RAISE(ABORT,'Immutable Card receipt'); END;
CREATE TRIGGER card_evidence_insert_guard BEFORE INSERT ON credit_card_create_evidence
WHEN EXISTS (SELECT 1 FROM credit_card_create_evidence WHERE operation_key=NEW.operation_key)
  OR NOT EXISTS (SELECT 1 FROM account_create_operations r JOIN accounts a ON a.id=r.result_account_id
    JOIN pending_account_create p ON p.operation_key=r.operation_key
    WHERE r.operation_key=NEW.operation_key AND r.payload_version=3 AND a.type='credit-card'
      AND p.account_kind='credit-card' AND p.phase='prepared' AND p.command_json=NEW.command_json
      AND p.canonical_payload=r.canonical_payload)
BEGIN SELECT RAISE(ABORT,'Card receipt evidence'); END;
CREATE TRIGGER card_evidence_update BEFORE UPDATE ON credit_card_create_evidence
BEGIN SELECT RAISE(ABORT,'Immutable Card evidence'); END;
CREATE TRIGGER card_evidence_delete BEFORE DELETE ON credit_card_create_evidence
BEGIN SELECT RAISE(ABORT,'Immutable Card evidence'); END;
` }),
]);
