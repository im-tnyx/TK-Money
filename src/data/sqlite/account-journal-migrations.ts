import { CASH_JOURNAL_MIGRATIONS } from './cash-journal-migrations';
import type { Migration } from './schema';

/** Isolated V3 fixture plan only. Never pass to the native opener before version-aware preflight and shared recovery exist.
 * The manager must execute the entire migration inside BEGIN IMMEDIATE. The guard never discards a live V2 slot. */
export const ACCOUNT_JOURNAL_MIGRATIONS: readonly Migration[] = Object.freeze([
  ...CASH_JOURNAL_MIGRATIONS,
  Object.freeze({ version: 3, sql: `
CREATE TABLE account_v3_empty_cash_guard (n INTEGER NOT NULL CHECK(n=0)) STRICT;
INSERT INTO account_v3_empty_cash_guard SELECT COUNT(*) FROM pending_cash_create;
DROP TABLE account_v3_empty_cash_guard;
CREATE UNIQUE INDEX accounts_id_type ON accounts(id,type);
CREATE TABLE bank_payment_modes (
  mode_id TEXT NOT NULL PRIMARY KEY CHECK(length(mode_id)>0),
  account_id TEXT NOT NULL,
  owner_type TEXT NOT NULL CHECK(owner_type='bank'),
  kind TEXT NOT NULL CHECK(kind IN ('debitCard','upi','cheque','internetBanking')),
  nickname TEXT NOT NULL CHECK(length(trim(nickname))>0 AND nickname=trim(nickname)),
  position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 7),
  UNIQUE(account_id,position),
  FOREIGN KEY(account_id,owner_type) REFERENCES accounts(id,type)
) STRICT;
CREATE TRIGGER bank_modes_insert_cap BEFORE INSERT ON bank_payment_modes
WHEN (SELECT COUNT(*) FROM bank_payment_modes WHERE account_id=NEW.account_id AND kind=NEW.kind)
  >= CASE NEW.kind WHEN 'debitCard' THEN 3 WHEN 'upi' THEN 3 ELSE 1 END
BEGIN SELECT RAISE(ABORT,'Bank mode cap'); END;
CREATE TRIGGER bank_modes_update_cap BEFORE UPDATE ON bank_payment_modes
WHEN (SELECT COUNT(*) FROM bank_payment_modes WHERE account_id=NEW.account_id AND kind=NEW.kind AND mode_id<>OLD.mode_id)
  >= CASE NEW.kind WHEN 'debitCard' THEN 3 WHEN 'upi' THEN 3 ELSE 1 END
BEGIN SELECT RAISE(ABORT,'Bank mode cap'); END;
CREATE TRIGGER bank_modes_identity BEFORE UPDATE OF mode_id,account_id,owner_type ON bank_payment_modes
WHEN NEW.mode_id<>OLD.mode_id OR NEW.account_id<>OLD.account_id OR NEW.owner_type<>OLD.owner_type
BEGIN SELECT RAISE(ABORT,'Bank mode identity'); END;
CREATE TABLE bank_create_evidence (
  operation_key TEXT NOT NULL PRIMARY KEY REFERENCES account_create_operations(operation_key),
  command_json TEXT NOT NULL CHECK(length(command_json)>0)
) STRICT;
CREATE TRIGGER bank_evidence_receipt BEFORE INSERT ON bank_create_evidence
WHEN NOT EXISTS (SELECT 1 FROM account_create_operations r JOIN accounts a ON a.id=r.result_account_id
  WHERE r.operation_key=NEW.operation_key AND r.payload_version=2 AND a.type='bank')
BEGIN SELECT RAISE(ABORT,'Bank receipt evidence'); END;
CREATE TRIGGER bank_evidence_update BEFORE UPDATE ON bank_create_evidence
BEGIN SELECT RAISE(ABORT,'Immutable Bank evidence'); END;
CREATE TRIGGER bank_evidence_delete BEFORE DELETE ON bank_create_evidence
BEGIN SELECT RAISE(ABORT,'Immutable Bank evidence'); END;
CREATE TRIGGER bank_receipt_update BEFORE UPDATE ON account_create_operations
WHEN OLD.payload_version=2 OR NEW.payload_version=2
BEGIN SELECT RAISE(ABORT,'Immutable Bank receipt'); END;
CREATE TRIGGER bank_receipt_delete BEFORE DELETE ON account_create_operations
WHEN OLD.payload_version=2
BEGIN SELECT RAISE(ABORT,'Immutable Bank receipt'); END;
CREATE TABLE pending_account_create (
  slot_id INTEGER NOT NULL PRIMARY KEY CHECK(slot_id=1),
  journal_version INTEGER NOT NULL CHECK(journal_version=2),
  account_kind TEXT NOT NULL CHECK(account_kind IN ('cash','bank')),
  operation_key TEXT NOT NULL UNIQUE CHECK(length(operation_key)>0),
  command_json TEXT NOT NULL CHECK(length(command_json)>0),
  payload_version INTEGER NOT NULL,
  canonical_payload TEXT NOT NULL CHECK(length(canonical_payload)>0),
  phase TEXT NOT NULL CHECK(phase IN ('prepared','committed')),
  result_account_id TEXT,
  FOREIGN KEY(result_account_id,account_kind) REFERENCES accounts(id,type),
  CHECK((account_kind='cash' AND payload_version=1) OR (account_kind='bank' AND payload_version=2)),
  CHECK((phase='prepared' AND result_account_id IS NULL) OR (phase='committed' AND result_account_id IS NOT NULL))
) STRICT;
DROP TABLE pending_cash_create;
` }),
]);
