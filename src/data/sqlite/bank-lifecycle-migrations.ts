import { ACCOUNT_JOURNAL_MIGRATIONS } from './account-journal-migrations';
import type { Migration } from './schema';

/** Additive V4 candidate for isolated synthetic fixtures only. V1-V3 bytes stay fixed.
 * Receipt rows are structural evidence, not authorization to mutate metadata.
 * Never use this plan with the native owner before full lifecycle replay verification. */
export const BANK_LIFECYCLE_MIGRATIONS: readonly Migration[] = Object.freeze([
  ...ACCOUNT_JOURNAL_MIGRATIONS,
  Object.freeze({ version: 4, sql: `
CREATE TABLE account_v4_empty_create_guard (n INTEGER NOT NULL CHECK(n=0)) STRICT;
INSERT INTO account_v4_empty_create_guard SELECT COUNT(*) FROM pending_account_create;
DROP TABLE account_v4_empty_create_guard;
CREATE TABLE bank_lifecycle_operations (
  operation_key TEXT NOT NULL PRIMARY KEY CHECK(length(operation_key)>0),
  account_id TEXT NOT NULL,
  owner_type TEXT NOT NULL CHECK(owner_type='bank'),
  sequence INTEGER NOT NULL CHECK(sequence BETWEEN 1 AND 9007199254740991),
  payload_version INTEGER NOT NULL CHECK(payload_version=1),
  command_kind TEXT NOT NULL CHECK(command_kind IN ('bank.rename','bank.archive','bank.mode.add','bank.mode.edit','bank.mode.delete')),
  command_json TEXT NOT NULL CHECK(length(command_json)>0),
  expected_revision INTEGER NOT NULL CHECK(expected_revision BETWEEN 0 AND 9007199254740991),
  result_revision INTEGER NOT NULL CHECK(result_revision BETWEEN 0 AND 9007199254740991),
  outcome TEXT NOT NULL CHECK(outcome IN ('updated','unchanged')),
  CHECK((outcome='updated' AND result_revision=expected_revision+1) OR
    (outcome='unchanged' AND result_revision=expected_revision AND command_kind IN ('bank.rename','bank.mode.edit'))),
  UNIQUE(account_id,sequence),
  FOREIGN KEY(account_id,owner_type) REFERENCES accounts(id,type)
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
CREATE TRIGGER bank_lifecycle_update BEFORE UPDATE ON bank_lifecycle_operations
BEGIN SELECT RAISE(ABORT,'Immutable Bank lifecycle receipt'); END;
CREATE TRIGGER bank_lifecycle_delete BEFORE DELETE ON bank_lifecycle_operations
BEGIN SELECT RAISE(ABORT,'Immutable Bank lifecycle receipt'); END;
CREATE TRIGGER create_lifecycle_key_insert BEFORE INSERT ON account_create_operations
WHEN EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
BEGIN SELECT RAISE(ABORT,'Lifecycle operation key reserved'); END;
CREATE TRIGGER create_lifecycle_key_update BEFORE UPDATE OF operation_key ON account_create_operations
WHEN EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
BEGIN SELECT RAISE(ABORT,'Lifecycle operation key reserved'); END;
CREATE TRIGGER ledger_lifecycle_key_insert BEFORE INSERT ON ledger_events
WHEN EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
BEGIN SELECT RAISE(ABORT,'Lifecycle operation key reserved'); END;
CREATE TRIGGER ledger_lifecycle_key_update BEFORE UPDATE OF operation_key ON ledger_events
WHEN EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
BEGIN SELECT RAISE(ABORT,'Lifecycle operation key reserved'); END;
CREATE TRIGGER pending_lifecycle_key_insert BEFORE INSERT ON pending_account_create
WHEN EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
BEGIN SELECT RAISE(ABORT,'Lifecycle operation key reserved'); END;
CREATE TRIGGER pending_lifecycle_key_update BEFORE UPDATE OF operation_key ON pending_account_create
WHEN EXISTS (SELECT 1 FROM bank_lifecycle_operations WHERE operation_key=NEW.operation_key)
BEGIN SELECT RAISE(ABORT,'Lifecycle operation key reserved'); END;
CREATE TABLE bank_mode_identities (
  mode_id TEXT NOT NULL PRIMARY KEY CHECK(length(mode_id)>0),
  account_id TEXT NOT NULL,
  owner_type TEXT NOT NULL CHECK(owner_type='bank'),
  FOREIGN KEY(account_id,owner_type) REFERENCES accounts(id,type)
) STRICT;
INSERT INTO bank_mode_identities SELECT mode_id,account_id,owner_type FROM bank_payment_modes;
CREATE TRIGGER bank_mode_identity_insert_guard BEFORE INSERT ON bank_mode_identities
WHEN EXISTS (SELECT 1 FROM bank_mode_identities WHERE mode_id=NEW.mode_id)
  OR NOT EXISTS (SELECT 1 FROM bank_payment_modes WHERE mode_id=NEW.mode_id AND account_id=NEW.account_id AND owner_type=NEW.owner_type)
BEGIN SELECT RAISE(ABORT,'Bank mode identity admission'); END;
CREATE TRIGGER bank_mode_identity_update BEFORE UPDATE ON bank_mode_identities
BEGIN SELECT RAISE(ABORT,'Immutable Bank mode identity'); END;
CREATE TRIGGER bank_mode_identity_delete BEFORE DELETE ON bank_mode_identities
BEGIN SELECT RAISE(ABORT,'Immutable Bank mode identity'); END;
CREATE TRIGGER bank_modes_v4_insert_guard BEFORE INSERT ON bank_payment_modes
WHEN EXISTS (SELECT 1 FROM bank_mode_identities WHERE mode_id=NEW.mode_id)
  OR EXISTS (SELECT 1 FROM bank_payment_modes WHERE account_id=NEW.account_id AND position=NEW.position)
BEGIN SELECT RAISE(ABORT,'Bank mode identity or position reserved'); END;
CREATE TRIGGER bank_modes_v4_reserve AFTER INSERT ON bank_payment_modes
BEGIN
  INSERT INTO bank_mode_identities VALUES (NEW.mode_id,NEW.account_id,NEW.owner_type);
END;
CREATE TRIGGER bank_modes_v4_position_guard BEFORE UPDATE OF position ON bank_payment_modes
WHEN EXISTS (SELECT 1 FROM bank_payment_modes WHERE account_id=NEW.account_id AND position=NEW.position AND mode_id<>OLD.mode_id)
BEGIN SELECT RAISE(ABORT,'Bank mode position reserved'); END;
` }),
]);
